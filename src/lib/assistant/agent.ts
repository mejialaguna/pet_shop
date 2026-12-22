import type { ZodIssue } from 'zod';

import { statesAge } from './ages';
import { chatFacts, Message, PastTurn, toMessages } from './history';
import { Draft, Intent, directAgeEdit, localFollowUp, localRefusal, localRequest, mentioned } from './intent';
import { newGuest, plan, Reply } from './plan';
import { createPawTools, ToolDefinition, ToolRequest } from './tools';
import type { Guest } from '../../interfaces/Pet';
import { ageText } from '../age';
import { isHere } from '../pets';

type Context = {
  pets: Guest[];
  timeZone: string;
  lastPetId?: string;
  draft?: Draft;
  history?: PastTurn[];
};

type Interpreter = (
  message: string,
  tools: ToolDefinition[],
  missing?: keyof Draft,
  history?: Message[]
) => Promise<ToolRequest>;

// Everything the model may use to word an answer: the lookup and the pets it matched.
export type Facts = {
  lookup: Intent;
  result: string;
  pets: { name: string; owner: string; age: string; status: string; careNotes: string }[];
};
type Composer = (message: string, facts: Facts, history?: Message[]) => Promise<string>;

const writes: Intent['action'][] = ['edit', 'append', 'remove', 'checkin', 'checkout', 'details'];
const exactText: Intent['action'][] = [...writes, 'cancel'];
const needsPet: Intent['action'][] = ['profile', 'history', 'edit', 'append', 'remove', 'checkout'];
const maxShared = 60;

function noChange(answer: string): Reply {
  return { answer, petIds: [], status: 'answered' };
}

// An open check-in ends only when it is saved, cancelled or cannot continue. Anything else answers and asks again.
function keepOpen(reply: Reply, draft?: Draft): Reply {
  if (!draft || reply.status !== 'answered') return reply;
  const next = newGuest(draft);
  if (next.status !== 'draft') return reply;
  const title = draft.name ? 'Check-in for ' + draft.name : 'Check-in';
  return { ...next, answer: reply.answer + '\n' + title + ' • ' + next.answer, petIds: reply.petIds };
}

// Say which detail is too long, and keep an open check-in so its details are not lost.
function invalid(issue: ZodIssue | undefined, draft?: Draft): Reply {
  const field = issue?.path[0];
  const label = field === 'notes' ? 'Care notes' : field === 'imageUrl' ? 'A photo link' : 'A name';
  const known = ['notes', 'imageUrl', 'pet', 'ownerName', 'newName', 'newOwnerName'].includes(String(field));
  const answer =
    issue?.code === 'too_big' && known
      ? label +
        ' can be up to ' +
        Number(issue.maximum).toLocaleString('en-US') +
        ' characters. No changes made.'
      : 'I couldn’t verify those details. No changes made.';
  return keepOpen(noChange(answer), draft);
}

// The interpreter supplies fields only. IDs and revisions always come from the signed-in account.
export async function runPaw<T>(
  prompt: string,
  context: Context,
  persist: (reply: Reply) => Promise<T>,
  interpret?: Interpreter,
  compose?: Composer
) {
  const { draft } = context;
  const missing = draft && (['name', 'ownerName', 'age', 'notes'] as const).find((key) => !draft[key]);
  let byModel = false;
  const messages = toMessages(context.history ?? []);
  const tools = createPawTools(async (intent) => {
    const reply = resolveIntent(prompt, context, intent, byModel);
    // Only questions get free wording. Saves, drafts, checkouts and refused edits keep exact text.
    if (compose && reply.status === 'answered' && !exactText.includes(intent.action)) {
      const matched = context.pets.filter((p) => reply.petIds.includes(p.id));
      if (matched.length <= maxShared) {
        try {
          const text = await compose(
            prompt,
            {
              lookup: intent,
              result: reply.answer.replace(/^Photo • .*$/m, '').trim(),
              pets: matched.map((p) => ({
                name: p.name,
                owner: p.ownerName,
                age: ageText(p.age),
                status: isHere(p) ? 'checked in' : 'checked out',
                careNotes: p.notes,
              })),
            },
            messages
          );
          // A list that leaves out a matched pet is wrong, so keep the standard answer instead.
          const listing = intent.action === 'query' && (intent.measure ?? 'list') === 'list';
          const complete = !listing || matched.every((p) => mentioned(text, p.name));
          if (text.trim() && complete) reply.answer = text.trim();
        } catch {
          /* The standard answer is still correct. */
        }
      }
    }
    return persist(
      writes.includes(intent.action) || intent.action === 'cancel' ? reply : keepOpen(reply, draft)
    );
  }, !!missing);
  // An exact command has one valid tool. Run it through the same validation and transaction
  // as a model-selected edit, without letting a second interpretation change the operation.
  const direct = directAgeEdit(prompt, context.pets);
  if (!direct && interpret) {
    // If the model fails, its error reaches the caller. Wording rules must not guess at a change instead.
    const request = await interpret(
      prompt,
      tools.map((t) => t.definition),
      missing,
      messages
    );
    const selected = tools.find((t) => t.definition.name === request.name);
    if (!selected)
      return persist(keepOpen(noChange('That operation is unavailable. No changes made.'), draft));
    const parsed = selected.schema.safeParse(request.args);
    if (!parsed.success) return persist(invalid(parsed.error.issues[0], draft));
    byModel = true;
    return selected.invoke(parsed.data);
  }
  const local = direct ?? localRequest(prompt, context.pets, context.draft);
  const selected = tools.find((t) => t.action === local.action);
  if (!selected) return persist(noChange('Please repeat your request.'));
  const parsed = selected.schema.safeParse(selected.localArgs(local));
  if (!parsed.success) return persist(invalid(parsed.error.issues[0], draft));
  return selected.invoke(parsed.data);
}

// The model judges what the user means. Local mode has no model, so it uses the wording rules in intent.ts.
// Both paths then check the pet and every value against the message, because edits save immediately.
function resolveIntent(prompt: string, context: Context, intent: Intent, byModel: boolean): Reply {
  const { pets, timeZone, lastPetId, draft } = context;
  const { said, knowsPet, ownsPet } = chatFacts(prompt, byModel ? (context.history ?? []) : [], pets);
  if (intent.action === 'cancel') return noChange('Cancelled. No changes made.');
  const refuse = (answer: string) => keepOpen(noChange(answer), draft);
  // Keep an open check-in when the model finds no use for the reply, and ask for the missing detail again.
  if (byModel && draft && intent.action === 'help') {
    const again = newGuest(draft);
    if (again.status === 'draft') return again;
  }
  // During a check-in, a note for no named pet belongs to the arriving pet.
  if (byModel && draft && intent.action === 'append' && !intent.pet && intent.asked === 'now')
    intent = { action: 'details', notes: intent.notes };
  // The model sometimes repeats a new owner as the current one.
  if (intent.ownerName && intent.ownerName === intent.newOwnerName)
    intent = { ...intent, ownerName: undefined };
  // A question about one pet needs its record, not an empty list when a filter excludes it.
  if (
    intent.action === 'query' &&
    intent.names?.length === 1 &&
    intent.status !== 'arrived_today' &&
    intent.status !== 'left_today' &&
    (intent.measure ?? 'list') === 'list'
  )
    intent = { action: 'profile', pet: intent.names[0], ownerName: intent.ownerName };
  const writing = writes.includes(intent.action);
  const refused = byModel
    ? writing && intent.action !== 'details' && intent.asked !== 'now'
    : writing && localRefusal(prompt, intent);
  if (refused) return refuse('No changes made. Tell me the pet’s name and what you’d like to do.');
  const continuing = intent.action === 'details';
  if (continuing) {
    if (!draft) return refuse('Which pet would you like to check in?');
    const { pet, age, ownerName, notes, imageUrl } = intent;
    intent = {
      action: 'checkin',
      pet: pet ?? draft.name,
      age: age ?? draft.age,
      ownerName: ownerName ?? draft.ownerName,
      notes: notes ?? draft.notes,
      imageUrl: imageUrl ?? draft.imageUrl,
    };
  }
  // A day is 0.003 years, and the smallest age on file is 0.01.
  if (intent.age && intent.age > 0 && intent.age < 0.01) intent = { ...intent, age: 0.01 };
  if (writing) {
    if (intent.pet && !(continuing && intent.pet === draft?.name) && !knowsPet(intent.pet))
      return refuse('Please include the pet’s full name in your request.');
    if (intent.age !== undefined && !(intent.age >= 0.01))
      return refuse('Please give an age above zero, such as 2.5 years or 6 months. No changes made.');
    // Never let model-supplied values overwrite a profile unless the user supplied them.
    const prior = continuing ? draft : undefined;
    const plain = (text: string) => text.toLowerCase().replace(/\s+/g, ' ').trim();
    const supplied = (value?: string) =>
      !value || said.some((text) => plain(text).includes(plain(value).replace(/[.!]+$/, '')));
    if (
      !supplied(intent.newOwnerName) ||
      !supplied(intent.newName) ||
      (intent.ownerName !== prior?.ownerName &&
        !supplied(intent.ownerName) &&
        !ownsPet(intent.pet, intent.ownerName!)) ||
      (intent.notes !== prior?.notes && !supplied(intent.notes)) ||
      (intent.imageUrl !== prior?.imageUrl && !supplied(intent.imageUrl)) ||
      (intent.age !== undefined &&
        intent.age !== prior?.age &&
        !said.some((text) => statesAge(text, intent.age!)))
    )
      return refuse(
        'I couldn’t match the proposed values to your message. Please include the exact changes.'
      );
    const fields = [intent.pet, intent.newName, intent.notes, intent.ownerName, intent.newOwnerName];
    const otherPet = pets.some(
      (p) => mentioned(prompt, p.name) && !fields.some((field) => field && mentioned(field, p.name))
    );
    if (otherPet) return refuse('Please request changes for one pet at a time, using their full name.');
  }
  // A question that names no pet can only mean the last one. A change needs the model to say so.
  const followUp = byModel ? intent.reference || !writing : localFollowUp(prompt, intent);
  if (
    !intent.pet &&
    !draft &&
    ((byModel && needsPet.includes(intent.action) && !followUp) ||
      (followUp && needsPet.includes(intent.action) && !lastPetId))
  )
    return refuse('Which pet do you mean? Include their full name.');
  const reply = plan(intent, pets, timeZone, followUp && !draft ? lastPetId : undefined);
  if (!continuing || !draft) return reply;
  // A corrected name can match a saved pet that cannot be checked in. Keep the details typed so far.
  if (reply.status === 'answered' && draft.name && intent.pet !== draft.name) return keepOpen(reply, draft);
  // A returning pet keeps its saved profile, so no detail changed.
  const kept = reply.status === 'draft' || (reply.status === 'save' && reply.change.kind === 'create');
  if (!kept) return reply;
  // Show each corrected detail, so that a misread message is visible before the profile is saved.
  const { pet, ownerName, age } = intent;
  const changes = [
    draft.name && pet && pet !== draft.name && 'The pet’s name is now ' + pet + '.',
    draft.ownerName && ownerName && ownerName !== draft.ownerName && 'The owner is now ' + ownerName + '.',
    draft.age && age && age !== draft.age && 'The age is now ' + ageText(age) + '.',
  ].filter(Boolean);
  return { ...reply, answer: [...changes, reply.answer].join('\n') };
}
