import { z } from 'zod';

import type { Guest, PetEssentials } from '@/interfaces/Pet';

import { findAge, parseAge } from './ages';

export const actions = [
  'roster',
  'directory',
  'summary',
  'search',
  'query',
  'profile',
  'history',
  'edit',
  'append',
  'remove',
  'checkin',
  'details',
  'checkout',
  'cancel',
  'recall',
  'help',
] as const;
export const intentSchema = z.object({
  action: z.enum(actions),
  asked: z.enum(['now', 'question', 'condition', 'negated', 'unclear']).optional(),
  pet: z
    .string()
    .max(100)
    .describe('The pet’s name whenever the message contains it or the chat makes clear which pet is meant')
    .optional(),
  ownerName: z
    .string()
    .max(100)
    .describe('Only a person the message calls the owner, not someone who is just picking up or dropping off')
    .optional(),
  newOwnerName: z.string().max(100).optional(),
  reference: z
    .boolean()
    .describe('true when no pet is named and a word such as she, him, it or that pet points to the last pet')
    .optional(),
  age: z
    .number()
    .describe(
      'Years exactly as said, with any fraction: three and a half is 3.5, 18 months is 1.5, 10 weeks is 0.19. Never round to whole years'
    )
    .optional(),
  newName: z.string().max(100).optional(),
  notes: z.string().max(1000).optional(),
  imageUrl: z.string().max(1500).optional(),
  removePhoto: z.boolean().optional(),
  term: z.string().max(100).optional(),
  alternatives: z.array(z.string().trim().min(1).max(100)).max(5).optional(),
  names: z.array(z.string().trim().min(1).max(100)).max(20).optional(),
  status: z.enum(['here', 'away', 'arrived_today', 'left_today']).optional(),
  minAge: z.number().optional(),
  maxAge: z.number().optional(),
  olderThan: z.number().optional(),
  youngerThan: z.number().optional(),
  sort: z.enum(['oldest', 'youngest', 'longest_stay', 'newest_arrival', 'name']).optional(),
  limit: z.number().int().optional(),
  measure: z.enum(['list', 'count', 'average_age', 'count_owners']).optional(),
});
export type Intent = z.infer<typeof intentSchema>;
export type Draft = Partial<PetEssentials>;

const clean = (text: string) =>
  text
    .trim()
    .replace(/[.?!]+$/, '')
    .trim();
const escaped = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
export function mentioned(text: string, name: string) {
  return new RegExp('(?:^|[^\\p{L}\\d])' + escaped(name) + '(?=$|[^\\p{L}\\d])', 'iu').test(text);
}

const commandText = (message: string) =>
  clean(message).replace(/^(?:(?:can|could|would)\s+you\s+)?(?:please\s+)?/i, '');

// Only recover a missed command when the entire message specifies a named pet and an age.
export function directAgeEdit(message: string, pets: Guest[]): Intent | undefined {
  const match = commandText(message).match(
    /^(?:update|change|set|edit)\s+(.+?)(?:['’]s)?\s+age(?![a-z])\s*,?\s*(?:to\s+|[:=]\s*)?(.+)$/i
  );
  if (!match) return;
  const age = parseAge(match[2]);
  if (age === undefined) return;
  const pet = pets.find((p) => p.name.toLowerCase() === match[1].toLowerCase());
  if (pet) return { action: 'edit', pet: pet.name, age };
}

export function localIntent(message: string, pets: Guest[]): Intent {
  const text = commandText(message);
  if (/^check[ -]?in(?: (?:a |an |new )*(?:pet|guest))?$/i.test(text)) return { action: 'checkin' };
  const command =
    /^(?:change|update|set|edit|rename|replace|add|append|log|record|remove|delete|clear)\b/i.test(text);
  const subject = command ? text.split(/\s+to\s+|[:=]/i)[0] : text;
  const name = pets
    .filter((p) => mentioned(subject, p.name))
    .sort((a, b) => b.name.length - a.name.length)[0]?.name;
  // eslint-disable-next-line max-len
  const ownerName = text.match(
    /(?:owned by|owner(?: name)?|belongs to)(?: is)?\s*[:=]?\s+(.+?)(?=,|;|\s+(?:age|notes?|care notes?|and notes?)\b|$)/i
  )?.[1];
  const noted = /(?:^|[,; ]+)(?:care )?notes?\s*(?:is|are|:|=|to)\s*(.+)$/i;
  const notes = message.match(noted)?.[1]?.trim();
  const target = { pet: name, ownerName };
  if (command) {
    const selector = text.match(/owned by (.+?)(?=,|;|\s+(?:age|notes?|care notes?)\b|$)/i)?.[1];
    if (/^(?:remove|delete)\b/i.test(text) && /\bnotes?\b/i.test(subject)) {
      return { action: 'remove', pet: name, ownerName: selector, notes: message.match(/[:=]\s*(.+)$/)?.[1] };
    }
    if (/^(?:add|record|append|log)\b/i.test(text)) {
      const note = message.match(/(?:note|observation).*?[:=]\s*([\s\S]+)$/i)?.[1] ?? notes;
      return { action: 'append', pet: name, ownerName: selector, notes: note };
    }
    const change: Intent = { action: 'edit', pet: name, ownerName: selector };
    const parts = text.split(
      /(?:,\s*(?:and )?|\s+and\s+)(?=(?:(?:its|his|her|their) )?(?:age|name|owner|photo|image|notes?|care notes?)\b)/i
    );
    for (const part of parts) {
      const value = part.match(/(?:\s+to\s+|:\s*|=\s*)([\s\S]+)$/i)?.[1]?.trim();
      const field = part.split(/\s+to\s+|[:=]/i)[0];
      if (/\b(?:notes?|instructions)\b/i.test(field))
        change.notes = parts.length === 1 ? (notes ?? value) : value;
      else if (/\b(?:photo|image)\b/i.test(field)) {
        if (/^(?:remove|delete|clear)\b/i.test(text)) change.removePhoto = true;
        else change.imageUrl = value;
      } else if (/\bowner\b/i.test(field)) change.newOwnerName = value;
      else if (/\b(?:name|rename)\b/i.test(field)) change.newName = value;
      else if (/\bage\b/i.test(field)) {
        const age = value ? parseAge(value) : findAge(part);
        if (age !== undefined) change.age = age;
      }
    }
    return change;
  }
  if (/\ball (?:the )?pets\b/i.test(text) && !/with|diet|notes|who/i.test(text))
    return { action: 'directory' };
  if (
    /\b(?:how many|who(?:’s|'s| is) here|list|show (?:me )?all|current guests|who is checked in)\b/i.test(
      text
    ) &&
    !/diet|allerg|restrict|food|notes/i.test(text)
  ) {
    return { action: 'roster' };
  }
  if (/summary|summari[zs]e|overview|report|today.s guests/i.test(text)) return { action: 'summary' };
  if (/^(?:check[ -]?out|check .+ out|pick up|pick .+ up)\b/i.test(text)) {
    return { action: 'checkout', ...target };
  }
  // eslint-disable-next-line max-len
  const arrival = text.match(
    /\b(?:check[ -]?in|drop off)\s+(.+?)(?=,|;|\s+(?:aged?|owned by|owner|belongs to|notes?|care notes?|who is|\d+)\b|$)/i
  );
  if (/^(?:check[ -]?in|check .+ in|drop off)\b/i.test(text)) {
    return {
      action: 'checkin',
      pet: /^(?:him|her|them|it)$/i.test(arrival?.[1] ?? '') ? undefined : arrival?.[1] || name,
      ownerName,
      // “Notes: naps, age 3” still gives the age, but “notes: tablets, 10 days” does not.
      age:
        findAge(text.replace(noted, '')) ??
        parseAge(notes?.match(/[,;.]\s*age\b\s*(?:is\b|:|=)?\s*([^,;]+)/i)?.[1] ?? ''),
      notes,
    };
  }
  if (/when|history|past visit|last visit|how often|previous notes/i.test(text))
    return { action: 'history', ...target };
  if (!name && /\b(he|she|his|her|this pet)\b/i.test(text)) return { action: 'profile', reference: true };
  if (
    !name &&
    /diet|food|allerg|restrict|medication|feeding|which pets|what pets|any pets|find|search/i.test(text)
  ) {
    return {
      action: 'search',
      term: /diet|allerg|food|restrict|feeding/i.test(text)
        ? 'diet'
        : text.replace(
            /^.*?(?:mention(?:ing)?|contain(?:ing)?|with|for|find|search|have|need|love|like)\s+/i,
            ''
          ),
    };
  }
  if (name || /owner|who owns|how old|tell me|their|his|her|notes|profile/i.test(text))
    return { action: 'profile', ...target };
  return { action: 'help' };
}

const particle = /^(?:de|del|la|van|von|der|den|di|da|bin|al)$/;
// “The owner is on holiday” says what the owner does. “Will” can be a name, as in “the owner is Will Smith”.
const status =
  /^(?:a|the|my|not|no|on|at|in|out|off|here|there|away|late|busy|sick|ill|unavailable|coming|going|running|picking)\b/i;
const capital = (word: string) => word[0] !== word[0].toLowerCase();

// Read a reply that only corrects details, such as “sorry, she is 4” or “the owner is Sam Fox”.
// Accept clear wording only. Anything else, such as “the owner is away”, stays a care note.
function correction(message: string, draft: Draft): Draft | undefined {
  const text = clean(message);
  const opener = /^(?:(?:sorry|actually|oops|wait|no|correction|i mean|i meant)\b[\s,.:;-]*)+/i;
  const opened = opener.test(text);
  const body = commandText(text.replace(opener, ''));
  const who = escaped(draft.name ?? '');
  const whose = `(?:the|her|his|its|their|${who}(?:[’']s)?)`;
  const being = `(?:(?:he|she|it|they|${who})(?:[’'](?:s|re)|\\s+is|\\s+are)|its)`;
  const parts = body.split(
    new RegExp(
      `(?:\\s*,\\s*(?:and\\s+)?|\\s+and\\s+)(?=(?:${whose}\\s+)?(?:age|owner|name)\\b|${being}\\s)`,
      'i'
    )
  );
  const linked = '([’\\x27]s\\b\\s*|\\s*(?:is\\b|to\\b|should be\\b|:|=)\\s*|\\s+|(?=\\d))';
  const given = new RegExp(
    `^(change\\s+|update\\s+|set\\s+|make\\s+|correct\\s+)?(?:${whose}\\s+)?(age|owner(?:[’']s)?(?:\\s+name)?|name)${linked}(.+)$`,
    'i'
  );
  const spoken = new RegExp(`^${being}\\s+(?:actually\\s+)?(.+)$`, 'i');
  const fixes: Draft = {};
  for (const part of parts) {
    const [, verb, field, link, value = ''] = part.match(given) ?? [];
    if (field && !/^age$/i.test(field)) {
      const isOwner = /^owner/i.test(field);
      const isLinked = !!link.trim();
      if (!isOwner && !isLinked) return;
      // “Her name is Kim Ray” answers “Who is the owner?”, unless the message corrects or names the pet.
      const answers =
        !isOwner && !draft.ownerName && !opened && !verb && !new RegExp(`^${who}`, 'i').test(part);
      // Another detail in the value means that this is not only a name.
      const mixed = /[,;:\d]|\b(?:age|notes?)\b|^(?:of|for)\b|\.\s/i;
      if (status.test(value) || (!isLinked && /^(?:will|can|has|is|was|to)\b/i.test(value))) return;
      const names = value.split(/\s+/);
      if (names.length > 4 || mixed.test(value.replace(/^(?:dr|mrs?|ms)\.\s/i, ''))) return;
      // In a message that is all capitals, a capital says nothing.
      const written =
        text !== text.toUpperCase() &&
        names.some(capital) &&
        names.every((word) => capital(word) || particle.test(word));
      if (!written && !(isLinked && (verb || answers || (isOwner && !draft.ownerName)))) return;
      fixes[isOwner || answers ? 'ownerName' : 'name'] = value;
      continue;
    }
    // A bare “4 weeks” can be a note about the stay, so it needs “old” or a word such as “sorry”.
    const said = field ? value : part.match(spoken)?.[1];
    const age = said || opened || /old$/i.test(part) ? parseAge(said ?? part) : 0;
    if (!age) return;
    fixes.age = age;
  }
  return fixes;
}

export function fillDraft(draft: Draft, message: string): Draft {
  const next = { ...draft };
  if (!draft.name) return { ...draft, name: clean(message) };
  const fixes = correction(message, draft);
  if (fixes) return { ...draft, ...fixes };
  if (draft.ownerName && draft.age && !draft.notes)
    return { ...draft, notes: message.replace(/^(care )?notes?:\s*/i, '') };
  const info = localIntent('Check in Guest, ' + message, []);
  if (info.ownerName) next.ownerName = info.ownerName;
  if (info.age) next.age = info.age;
  if (info.notes) next.notes = info.notes;
  if (!info.ownerName && !info.age && !info.notes) {
    if (!draft.ownerName) next.ownerName = clean(message);
    else if (!draft.age) next.age = parseAge(clean(message)) || undefined;
    else next.notes = message.trim();
  }
  return next;
}

// The rules below serve local mode only, where no model can judge the wording.
const cancel = /^(?:please\s+)?(?:stop|cancel|no thanks|never\s?mind)\b/i;
const question =
  /^(?:what|when|where|why|which|who|how|did|does|is|was|are|has|have|should|would it|can i|if)\b/i;

export function localRequest(prompt: string, pets: Guest[], draft?: Draft): Intent {
  if (cancel.test(prompt)) return { action: 'cancel' };
  const request = commandText(prompt);
  const newRequest =
    /^(?:check|checkin|checkout|update|rename|edit|change|show|set|list|tell me|add a note)\b/i;
  const asks = prompt.endsWith('?');
  // “Can you change the age to 4?” corrects the open check-in, even though it reads like a new request.
  const corrects = draft?.name && (!asks || request !== clean(prompt)) && correction(prompt, draft);
  if (draft && !question.test(prompt) && (corrects || (!asks && !newRequest.test(request)))) {
    const { name, ...fields } = fillDraft(draft, prompt);
    return { action: 'details', pet: name, ...fields };
  }
  return localIntent(prompt, pets);
}

export function localRefusal(prompt: string, intent: Intent) {
  return (
    question.test(prompt) ||
    /\b(?:don['’]t|do not|never) (?:check|change|edit|update|rename|set|add|delete|remove|create)\b/i.test(
      prompt
    ) ||
    (intent.action === 'edit' && intent.age !== undefined && /\b(?:if|unless|another|or)\b/i.test(prompt))
  );
}

export function localFollowUp(prompt: string, intent: Intent) {
  const subject = prompt.split(/\s+to\s+|[:=]/i)[0];
  return intent.reference || /\b(he|she|it|its|his|him|her|their|them|this pet)\b/i.test(subject);
}
