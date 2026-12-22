export const meta = {
  name: 'react-next-pr-review',
  description:
    'Review a change with one fresh agent per checklist file, one end-to-end agent, then agents that try to refute each finding',
  whenToUse:
    'Started by the react-next-pr-review skill. Needs args: skillDir, diffCommand, changes.',
  phases: [
    {
      title: 'Review',
      detail: 'one fresh agent per matching checklist, plus one end-to-end agent',
    },
    { title: 'Verify', detail: 'fresh agents try to refute each finding' },
  ],
};

// ---------------------------------------------------------------------------
// Input. The skill builds this from git. It holds facts only: no opinion on
// the code and no account of how or why the code was written.
//
//   skillDir        absolute path of the skill folder
//   diffCommand     a command that prints the whole change
//   filterByPath    false when `-- <paths>` cannot be added to diffCommand
//   changes         [{ path, status, from? }]. One entry per FILE, never a
//                   folder. status as git prints it: A M D R ??. For a rename,
//                   path is the new path and from is the old one
//   requirements    quoted requirement text from the PR, issue or request
//   priorFindings   findings of an earlier review, for a re-review
//   headNote        one line on where the reviewed code is, when not obvious
//   extraLenses     lens names to add to the ones the paths select
//   dryRun          true: return the plan and start no agent
//   confirmLarge    true: the user agreed to a run above LARGE_RUN agents
//   debugOnlyLenses for testing the script. The result is marked incomplete
//   model, effort   model and effort for every agent. Default: AGENT_DEFAULTS
//   reviewModel, reviewEffort, verifyModel, verifyEffort
//                   the same for one stage only. They win over model, effort
// ---------------------------------------------------------------------------

const input = args || {};
const missing = ['skillDir', 'diffCommand', 'changes'].filter(
  (key) => !input[key],
);
if (missing.length || !Array.isArray(input.changes) || !input.changes.length) {
  throw new Error(
    `review-workflow needs args.skillDir, args.diffCommand and a non-empty args.changes. Missing or empty: ${missing.join(', ') || 'changes'}`,
  );
}

const REF = `${input.skillDir}/references`;
const changes = input.changes.map((change) => ({
  path: String(change.path).replace(/^\.\//, ''),
  status: String(change.status || 'M').trim(),
  from: change.from ? String(change.from).replace(/^\.\//, '') : undefined,
}));
// `git status --short` prints a new folder as one line. A folder would hide
// its files from every checklist, so it is refused.
const folders = changes.filter((change) => change.path.endsWith('/'));
if (folders.length) {
  throw new Error(
    `args.changes must list files, not folders: ${folders.map((f) => f.path).join(', ')}. List untracked files with: git status --short --untracked-files=all`,
  );
}
const allPaths = changes.map((change) => change.path);
const statusOf = Object.fromEntries(
  changes.map((change) => [change.path, change.status]),
);
const fromOf = Object.fromEntries(
  changes.filter((c) => c.from).map((change) => [change.path, change.from]),
);

// --- Which checklist reads which path --------------------------------------
// These rules are the floor. The skill can add a lens. Nothing removes one.

const isTest = (p) =>
  /\.(test|spec)\.[cm]?[tj]sx?$/.test(p) || /\.snap$/.test(p);
const isCode = (p) => /\.[cm]?[tj]sx?$/.test(p);
const isUi = (p) =>
  /\.tsx$/.test(p) && !isTest(p) && !/^src\/app\/api\//.test(p);

const LENSES = [
  {
    name: 'react',
    file: 'react.md',
    match: (p) =>
      !isTest(p) && (/\.tsx$/.test(p) || /^src\/components\/.*\.ts$/.test(p)),
  },
  {
    name: 'next',
    file: 'next.md',
    match: (p) =>
      (!isTest(p) && /^src\/app\//.test(p)) ||
      /^next\.config\./.test(p) ||
      /^src\/(proxy|middleware|instrumentation)\./.test(p),
  },
  {
    name: 'typescript',
    file: 'typescript.md',
    match: (p) => isCode(p) && !isTest(p),
  },
  {
    name: 'tailwind',
    file: 'tailwind.md',
    match: (p) => isUi(p) || /\.css$/.test(p) || /^postcss\.config\./.test(p),
  },
  {
    name: 'security',
    file: 'security.md',
    match: (p) =>
      !isTest(p) &&
      (/^src\/app\/api\//.test(p) ||
        /^src\/lib\/(security|sources)\//.test(p) ||
        /^src\/lib\/[^/]+\.ts$/.test(p) ||
        /^src\/env\.ts$/.test(p) ||
        /^\.env\.example$/.test(p) ||
        /^package\.json$/.test(p) ||
        /^next\.config\./.test(p) ||
        /^scripts\//.test(p) ||
        /^\.github\/workflows\//.test(p)),
  },
  {
    name: 'ai-pipeline',
    file: 'ai-pipeline.md',
    // Tests stay in: "no live API call in a test" is a rule of this lens.
    match: (p) =>
      /^src\/lib\/ai\//.test(p) ||
      /^src\/app\/api\/ai\//.test(p) ||
      /^evals\//.test(p) ||
      /^src\/lib\/(caps|usage)\.ts$/.test(p) ||
      /^src\/env\.ts$/.test(p),
  },
  {
    name: 'data',
    file: 'data.md',
    match: (p) =>
      /^drizzle(\/|\.config\.)/.test(p) ||
      (!isTest(p) &&
        (/^src\/lib\/db\//.test(p) ||
          /^src\/lib\/[^/]+\.ts$/.test(p) ||
          /^src\/lib\/sources\/sessions\.ts$/.test(p) ||
          /^scripts\//.test(p))),
  },
  {
    name: 'accessibility',
    file: 'accessibility.md',
    match: (p) => isUi(p) || /\.css$/.test(p),
  },
  {
    name: 'performance',
    file: 'performance.md',
    match: (p) =>
      /^package\.json$/.test(p) ||
      /^next\.config\./.test(p) ||
      (!isTest(p) && /^src\/app\/.*\.tsx?$/.test(p)) ||
      (!isTest(p) && /^src\/lib\/db\//.test(p)),
  },
  {
    name: 'testing',
    file: 'testing.md',
    match: (p) =>
      isTest(p) ||
      /^jest[./]/.test(p) ||
      /^src\/test\//.test(p) ||
      (isCode(p) && /^(src|evals|scripts)\//.test(p)),
  },
];

const known = LENSES.map((lens) => lens.name);
const extra = (input.extraLenses || []).map(String);
const unknownExtra = extra.filter((name) => !known.includes(name));
if (unknownExtra.length) {
  throw new Error(
    `Unknown lens in args.extraLenses: ${unknownExtra.join(', ')}. Known: ${known.join(', ')}`,
  );
}
const only = (input.debugOnlyLenses || []).map(String);

// --- Model and effort --------------------------------------------------------
// The agents do not take the session's model or effort. Change the defaults
// here, or pass them in args for one run.
const AGENT_DEFAULTS = {
  review: { model: 'opus', effort: 'medium' },
  verify: { model: 'opus', effort: 'medium' },
};
const MODELS = ['opus', 'sonnet', 'haiku', 'fable'];
const EFFORTS = ['low', 'medium', 'high', 'xhigh', 'max'];
const pick = (stage, field, allowed) => {
  const key = `${stage}${field[0].toUpperCase()}${field.slice(1)}`;
  const value = input[key] ?? input[field] ?? AGENT_DEFAULTS[stage][field];
  if (!allowed.includes(value)) {
    throw new Error(
      `args.${key} or args.${field} is "${value}". Allowed: ${allowed.join(', ')}`,
    );
  }
  return value;
};
const agentSettings = {
  review: {
    model: pick('review', 'model', MODELS),
    effort: pick('review', 'effort', EFFORTS),
  },
  verify: {
    model: pick('verify', 'model', MODELS),
    effort: pick('verify', 'effort', EFFORTS),
  },
};

// A lens added by the skill, with no path of its own, reads all code files.
const codePaths = allPaths.filter((p) => isCode(p) || /\.css$/.test(p));
const CHUNK = 40;
// Above this many review agents the script stops and asks, once.
const LARGE_RUN = 12;
const chunksOf = (list, size) => {
  const out = [];
  for (let i = 0; i < list.length; i += size) {
    out.push(list.slice(i, i + size));
  }
  return out;
};

const plan = [];
for (const lens of LENSES) {
  let paths = allPaths.filter(lens.match);
  if (!paths.length && extra.includes(lens.name)) {
    paths = codePaths.length ? codePaths : allPaths;
  }
  if (!paths.length) {
    continue;
  }
  if (only.length && !only.includes(lens.name)) {
    continue;
  }
  const parts = chunksOf(paths, CHUNK);
  parts.forEach((part, index) => {
    plan.push({
      lens: lens.name,
      file: lens.file,
      paths: part,
      label:
        parts.length > 1
          ? `${lens.name} ${index + 1}/${parts.length}`
          : lens.name,
    });
  });
}

const inSomeLens = new Set(plan.flatMap((item) => item.paths));
const noLens = allPaths.filter((p) => !inSomeLens.has(p));
const lensNames = [...new Set(plan.map((item) => item.lens))];

log(
  `${allPaths.length} changed paths. ${plan.length} checklist agent(s) for: ${lensNames.join(', ') || 'none'}. Plus 1 end-to-end agent and the verifiers.`,
);
log(
  `Reviewers: ${agentSettings.review.model}, effort ${agentSettings.review.effort}. Verifiers: ${agentSettings.verify.model}, effort ${agentSettings.verify.effort}.`,
);
if (noLens.length) {
  log(
    `${noLens.length} path(s) match no checklist. The end-to-end agent reads them: ${noLens.join(', ')}`,
  );
}
if (only.length) {
  log(
    `debugOnlyLenses is set (${only.join(', ')}). This is a test run. The result is marked incomplete.`,
  );
}

const reviewAgents = plan.length + 1;
const tooLarge = reviewAgents > LARGE_RUN && input.confirmLarge !== true;
if (input.dryRun || tooLarge) {
  return {
    started: false,
    reason: input.dryRun
      ? 'dryRun was set.'
      : `This review needs ${reviewAgents} review agents, plus verifiers. That is above ${LARGE_RUN}. Tell the user the number and ask. If they agree, run again with confirmLarge: true.`,
    reviewAgents,
    agentSettings,
    plan: plan.map((item) => ({
      agent: item.label,
      checklist: item.file,
      paths: item.paths.length,
    })),
    endToEnd: { paths: allPaths.length, pathsWithNoChecklist: noLens },
  };
}

// --- Prompts ---------------------------------------------------------------

const quote = (p) => `'${p.replace(/'/g, `'\\''`)}'`;
const tracked = (paths) => paths.filter((p) => statusOf[p] !== '??');
const untracked = (paths) => paths.filter((p) => statusOf[p] === '??');

// A renamed file shows as a rename only when its old path is named too.
const withOldNames = (paths) => [
  ...paths,
  ...paths.map((p) => fromOf[p]).filter(Boolean),
];

function howToSeeTheChange(paths) {
  const lines = [];
  const inDiff = tracked(paths);
  if (inDiff.length) {
    lines.push(
      input.filterByPath === false
        ? `Run \`${input.diffCommand}\`. It prints the whole change. Read the parts for your files.`
        : `Run: ${input.diffCommand} -- ${withOldNames(inDiff).map(quote).join(' ')}`,
    );
  }
  const fresh = untracked(paths);
  if (fresh.length) {
    lines.push(
      `These files are new and untracked, so the diff does not show them. Read each one in full. Every line in them is new: ${fresh.join(', ')}`,
    );
  }
  if (!lines.length) {
    lines.push(`Run \`${input.diffCommand}\`. It prints the whole change.`);
  }
  if (input.headNote) {
    lines.push(String(input.headNote));
  }
  return lines.join('\n');
}

const fileList = (paths) =>
  paths
    .map(
      (p) =>
        `  ${statusOf[p].padEnd(2)} ${p}${fromOf[p] ? `  (renamed from ${fromOf[p]})` : ''}`,
    )
    .join('\n');

const FRESH_EYES = `You are reviewing a code change in this repository. You did not write it. You have no notes from the person or the agent who did, and you do not need any: judge only what the code does. Do not assume a line is right because it looks deliberate.`;

const RULES = `Before you start, read ${REF}/findings.md in full. It defines a finding, confidence, severity, how to give a location, and what you may run. Follow its "Limits for a reviewer": this is a read-only review.`;

const RETURN_NOTE = `Return:
- pathsRead: every path from your list whose change you read, spelled exactly as in the list.
- checks: one line per section of your checklist: the section name, then "checked" or "not applicable: <reason>".
- findings: High-confidence defects only, each already put through the five challenge questions in findings.md. An empty list is a good answer when the change is sound. Do not pad it.
- questions: Medium-confidence items, each as one precise question that names the file and line.
- notCovered: anything in your scope you could not check, with the reason (for example: needs a browser, needs a live eval, file not readable).`;

function lensPrompt(item) {
  return `${FRESH_EYES}

Your one job: apply the checklist in ${REF}/${item.file} to the changed files below. Other reviewers apply the other checklists to the same change, so stay inside yours.

${RULES}

Changed files for you (git status letter, then path. D is deleted, ?? is new and untracked):
${fileList(item.paths)}

How to see the change:
${howToSeeTheChange(item.paths)}

Steps:
1. Read your checklist file in full.
2. Read the change in every file on your list. Read the code around each change, and read callers in files the change does not touch when a check needs them.
3. Apply every section of the checklist to the change. Do not stop at the first finding.
4. Put each candidate through the challenge questions in findings.md. Try to prove yourself wrong before you keep it.

${RETURN_NOTE}`;
}

function wholePrompt() {
  const parts = [
    FRESH_EYES,
    `Your job: review the change as a whole, end to end. Other reviewers each apply one topic checklist (${lensNames.join(', ') || 'none this time'}) to their own files. You look for what falls between them. Follow ${REF}/whole-change.md: repo rules, then the sweep, then the trace.`,
    RULES,
    `All changed files (git status letter, then path. D is deleted, ?? is new and untracked):\n${fileList(allPaths)}`,
    `How to see the change:\n${howToSeeTheChange(allPaths)}`,
  ];
  if (noLens.length) {
    parts.push(
      `No topic checklist covers these paths, so you are their only reader. Read each change in full: ${noLens.join(', ')}`,
    );
  }
  if (input.requirements) {
    parts.push(
      `Stated requirements, quoted from the PR, issue or request. Treat them as claims to check against the code. Fill in "requirements" as whole-change.md describes:\n<requirements>\n${String(input.requirements)}\n</requirements>`,
    );
  } else {
    parts.push(
      'No requirement text was available. Leave "requirements" empty and say so in notCovered.',
    );
  }
  if (input.priorFindings) {
    parts.push(
      `Findings from an earlier review of this change. Fill in "priorFindings" as whole-change.md describes:\n<prior-findings>\n${String(input.priorFindings)}\n</prior-findings>`,
    );
  }
  parts.push(
    `${RETURN_NOTE}\n- behaviours: the behaviours the change alters, one line each.\n- unrequested: what the change does that no stated requirement asks for.`,
  );
  return parts.join('\n\n');
}

// --- Schemas ---------------------------------------------------------------

const strings = { type: 'array', items: { type: 'string' } };

const FINDING = {
  type: 'object',
  properties: {
    title: {
      type: 'string',
      description: 'The consequence and its trigger, in one line',
    },
    file: { type: 'string' },
    lines: {
      type: 'string',
      description: 'For example 42-48. Say "deleted" for a removed range',
    },
    severity: { type: 'string', enum: ['P0', 'P1', 'P2', 'P3'] },
    evidence: {
      type: 'string',
      description:
        'code trace, reproduced, built CSS, check output, or browser at a width',
    },
    detail: {
      type: 'string',
      description:
        'When it happens, what should happen, what happens, who is affected, and how the changed lines cause it',
    },
    fix: { type: 'string', description: 'The smallest correction' },
    regressionCheck: {
      type: 'string',
      description: 'The scenario and the assertion',
    },
  },
  required: ['title', 'file', 'severity', 'evidence', 'detail', 'fix'],
};

const REVIEW_PROPS = {
  pathsRead: strings,
  checks: strings,
  findings: { type: 'array', items: FINDING },
  questions: strings,
  notCovered: strings,
};
const REVIEW_REQUIRED = ['pathsRead', 'checks', 'findings'];

const LENS_SCHEMA = {
  type: 'object',
  properties: REVIEW_PROPS,
  required: REVIEW_REQUIRED,
};

const WHOLE_SCHEMA = {
  type: 'object',
  properties: {
    ...REVIEW_PROPS,
    behaviours: strings,
    unrequested: strings,
    requirements: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          requirement: { type: 'string' },
          status: {
            type: 'string',
            enum: [
              'Satisfied',
              'Partly satisfied',
              'Not satisfied',
              'Unable to verify',
            ],
          },
          evidence: { type: 'string' },
        },
        required: ['requirement', 'status', 'evidence'],
      },
    },
    priorFindings: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          finding: { type: 'string' },
          status: {
            type: 'string',
            enum: ['resolved', 'still present', 'unable to verify'],
          },
          evidence: { type: 'string' },
        },
        required: ['finding', 'status', 'evidence'],
      },
    },
  },
  required: REVIEW_REQUIRED,
};

const VERDICT_SCHEMA = {
  type: 'object',
  properties: {
    verdicts: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          verdict: {
            type: 'string',
            enum: ['confirmed', 'refuted', 'uncertain'],
          },
          reason: {
            type: 'string',
            description:
              'What you read and what it shows, with file and line. For "uncertain": the fact that is missing',
          },
          severity: { type: 'string', enum: ['P0', 'P1', 'P2', 'P3'] },
          duplicateOf: {
            type: 'string',
            description:
              'The id of an earlier finding with the same root cause. Leave empty when there is none',
          },
        },
        required: ['id', 'verdict', 'reason', 'severity'],
      },
    },
  },
  required: ['verdicts'],
};

// --- Review: every agent starts with no knowledge of the others ------------

// One more try when an agent ends with no result. A second miss is reported.
const withRetry = async (prompt, options) =>
  (await agent(prompt, options)) ??
  (await agent(prompt, { ...options, label: `${options.label} (retry)` }));

phase('Review');
const jobs = [
  ...plan.map((item) => ({
    label: item.label,
    lens: item.lens,
    paths: item.paths,
    prompt: lensPrompt(item),
    schema: LENS_SCHEMA,
  })),
  {
    label: 'end-to-end',
    lens: 'whole-change',
    paths: allPaths,
    prompt: wholePrompt(),
    schema: WHOLE_SCHEMA,
  },
];

// A barrier on purpose: the verify step needs every finding at once, to mark
// duplicates across checklists and to skip itself when there is none.
const reviews = await parallel(
  jobs.map(
    (job) => () =>
      withRetry(job.prompt, {
        label: `review: ${job.label}`,
        phase: 'Review',
        schema: job.schema,
        ...agentSettings.review,
      }),
  ),
);

const clean = (p) => String(p).trim().replace(/^\.\//, '');
const agentsReport = jobs.map((job, index) => {
  const result = reviews[index];
  if (!result) {
    return {
      agent: job.label,
      lens: job.lens,
      status: 'failed',
      paths: job.paths.length,
      pathsNotRead: job.paths,
    };
  }
  const read = new Set((result.pathsRead || []).map(clean));
  return {
    agent: job.label,
    lens: job.lens,
    status: 'done',
    paths: job.paths.length,
    pathsNotRead: job.paths.filter((p) => !read.has(p)),
    checks: result.checks || [],
    findings: (result.findings || []).length,
    notCovered: result.notCovered || [],
  };
});

const rank = { P0: 0, P1: 1, P2: 2, P3: 3 };
const findings = jobs
  .flatMap((job, index) =>
    ((reviews[index] || {}).findings || []).map((finding) => ({
      ...finding,
      foundBy: job.label,
    })),
  )
  .sort((a, b) => rank[a.severity] - rank[b.severity])
  .map((finding, index) => ({ id: `F${index + 1}`, ...finding }));

log(
  `${findings.length} candidate finding(s) from ${agentsReport.filter((a) => a.status === 'done').length} of ${jobs.length} agents.`,
);

// --- Verify: fresh agents try to refute each finding -----------------------

const VERIFY_BATCH = 8;
let verifyFailed = false;
const verdictOf = {};

if (findings.length) {
  phase('Verify');
  const batches = chunksOf(findings, VERIFY_BATCH);
  const catalogue = findings
    .map((f) => `${f.id} [${f.severity}] ${f.file}:${f.lines || '?'} ${f.title}`)
    .join('\n');

  const verifyPrompt = (batch) => `You are checking review findings that other reviewers wrote about a code change in this repository. You did not write the code or the findings. Assume each finding may be wrong.

${RULES}

For each finding below, open the code at the named place and read around it. Try to refute the finding: look for a guard upstream, a default, cleanup, error handling, framework behaviour (the Next.js docs for the installed version are under node_modules/next/dist/docs/), a caller that never passes the bad value, a test that covers it, or a sign that the behaviour is intended. Check also that this change causes it, and that it is not older code the change leaves alone.

How to see the change:
${howToSeeTheChange([...new Set(batch.map((f) => clean(f.file)).filter((p) => statusOf[p]))])}
A finding may name a file the change does not touch. Read that file directly.

Give one verdict for every id in your batch:
- confirmed: you followed the code path yourself and the defect is real.
- refuted: you found the exact thing that prevents it. Name the file and line.
- uncertain: you could not settle it. Name the missing fact.
Set severity by the scale in findings.md, even when it differs from the reviewer's.
Set duplicateOf when another finding in the full list has the same root cause and a lower number. Use the full list for that.

Full list of findings (for duplicates only):
${catalogue}

Your batch:
${JSON.stringify(batch, null, 2)}`;

  const results = await parallel(
    batches.map(
      (batch, index) => () =>
        withRetry(verifyPrompt(batch), {
          label: `verify ${index + 1}/${batches.length}`,
          phase: 'Verify',
          schema: VERDICT_SCHEMA,
          ...agentSettings.verify,
        }),
    ),
  );
  results.forEach((result) => {
    if (!result) {
      verifyFailed = true;
      return;
    }
    (result.verdicts || []).forEach((verdict) => {
      verdictOf[String(verdict.id).trim()] = verdict;
    });
  });
}

// --- Result ----------------------------------------------------------------

const numberOf = Object.fromEntries(
  findings.map((finding, index) => [finding.id, index + 1]),
);

const judged = findings.map((finding) => {
  const verdict = verdictOf[finding.id];
  if (!verdict) {
    // No verdict is not a refutation. The finding stays, marked unverified.
    return {
      ...finding,
      verdict: 'unverified',
      verdictReason: 'No verifier verdict was returned for this finding.',
    };
  }
  // Only an earlier finding can be the original, so two findings can never
  // point at each other and both vanish.
  const other = String(verdict.duplicateOf || '').trim();
  const duplicateOf =
    numberOf[other] && numberOf[other] < numberOf[finding.id]
      ? other
      : undefined;
  return {
    ...finding,
    reviewerSeverity: finding.severity,
    severity: verdict.severity || finding.severity,
    verdict: verdict.verdict,
    verdictReason: verdict.reason,
    ...(duplicateOf ? { duplicateOf } : {}),
  };
});

const bySeverity = (a, b) => rank[a.severity] - rank[b.severity];
const unique = judged.filter((f) => !f.duplicateOf);
const whole = reviews[jobs.length - 1] || {};

const failedAgents = agentsReport.filter((a) => a.status === 'failed');
const unreadPaths = agentsReport
  .filter((a) => a.status === 'done' && a.pathsNotRead.length)
  .map((a) => ({ agent: a.agent, paths: a.pathsNotRead }));
const unverified = unique.filter((f) => f.verdict === 'unverified');

const incompleteBecause = [
  ...failedAgents.map((a) => `The "${a.agent}" agent returned no result.`),
  ...unreadPaths.map(
    (u) =>
      `The "${u.agent}" agent did not report reading: ${u.paths.join(', ')}`,
  ),
  ...(verifyFailed ? ['A verifier returned no result.'] : []),
  ...(unverified.length
    ? [`${unverified.length} finding(s) have no verifier verdict.`]
    : []),
  ...(only.length ? ['debugOnlyLenses was set: this was a test run.'] : []),
];

return {
  incomplete: incompleteBecause.length > 0,
  incompleteBecause,
  agents: agentsReport,
  agentSettings,
  lensesRun: lensNames,
  lensesNotMatched: known.filter((name) => !lensNames.includes(name)),
  pathsWithNoChecklist: noLens,
  confirmed: unique.filter((f) => f.verdict === 'confirmed').sort(bySeverity),
  uncertain: unique
    .filter((f) => f.verdict === 'uncertain' || f.verdict === 'unverified')
    .sort(bySeverity),
  refuted: unique
    .filter((f) => f.verdict === 'refuted')
    .map((f) => ({
      id: f.id,
      title: f.title,
      file: f.file,
      lines: f.lines,
      foundBy: f.foundBy,
      refutedBecause: f.verdictReason,
    })),
  duplicates: judged
    .filter((f) => f.duplicateOf)
    .map((f) => ({ id: f.id, duplicateOf: f.duplicateOf, foundBy: f.foundBy })),
  questions: jobs.flatMap((job, index) =>
    ((reviews[index] || {}).questions || []).map((question) => ({
      from: job.label,
      question,
    })),
  ),
  notCovered: jobs.flatMap((job, index) =>
    ((reviews[index] || {}).notCovered || []).map((item) => ({
      from: job.label,
      item,
    })),
  ),
  behaviours: whole.behaviours || [],
  unrequested: whole.unrequested || [],
  requirements: whole.requirements || [],
  priorFindings: whole.priorFindings || [],
};
