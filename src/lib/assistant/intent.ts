import { z } from 'zod';

import type { Guest, PetEssentials } from '@/interfaces/Pet';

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
      'Years exactly as said, with any fraction: three and a half is 3.5 18 months is 1.5 and 10 weeks is 0.19. Never round to whole years'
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
export function mentioned(text: string, name: string) {
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp('(?:^|[^\\p{L}\\d])' + escaped + '(?=$|[^\\p{L}\\d])', 'iu').test(text);
}

const commandText = (message: string) =>
  clean(message).replace(/^(?:(?:can|could|would)\s+you\s+)?(?:please\s+)?/i, '');

// Normalize a copy for age matching only. Keep the original prompt, names, URLs and notes intact.
export function normalizeAgeUnits(text: string) {
  return text
    .replace(/\bage(?=\d)/gi, 'age ')
    .replace(/\b(\d+)[ -]*(?:y\/?o|(?:yrs?|years?)(?:[ -]*old)?)\b/gi, '$1 years old');
}

// Only recover a missed command when the entire message specifies a named pet and an age in years.
export function directAgeEdit(message: string, pets: Guest[]): Intent | undefined {
  const match = normalizeAgeUnits(commandText(message)).match(
    /^(?:update|change|set|edit)\s+(.+?)(?:['’]s)?\s+age\b\s*,?\s*(?:to\s+|[:=]\s*)?(\d+(?:\.\d+)?)(?: years old)?$/i
  );
  if (!match) return;
  const pet = pets.find((p) => p.name.toLowerCase() === match[1].toLowerCase());
  if (pet) return { action: 'edit', pet: pet.name, age: Number(match[2]) };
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
  const ageText = normalizeAgeUnits(text);
  const age =
    ageText.match(/\b(?:age(?:d)?|turns?)\s*(?:is|to|:|=)?\s*(\d+(?:\.\d+)?)\b(?!\.\d| months?)/i)?.[1] ??
    ageText.match(/(?:^|[ ,])(\d+(?:\.\d+)?) years old\b/i)?.[1];
  const notes = message.match(/(?:^|[,; ]+)(?:care )?notes?\s*(?:is|are|:|=|to)\s*(.+)$/i)?.[1]?.trim();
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
        const years = value ? normalizeAgeUnits(value).match(/^(\d+(?:\.\d+)?)(?: years old)?$/i)?.[1] : age;
        if (years) change.age = Number(years);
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
      age: age ? Number(age) : undefined,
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

export function fillDraft(draft: Draft, message: string): Draft {
  const next = { ...draft };
  if (!draft.name) return { ...draft, name: clean(message) };
  if (draft.ownerName && draft.age && !draft.notes)
    return { ...draft, notes: message.replace(/^(care )?notes?:\s*/i, '') };
  const info = localIntent('Check in Guest, ' + message, []);
  if (info.ownerName) next.ownerName = info.ownerName;
  if (info.age) next.age = info.age;
  if (info.notes) next.notes = info.notes;
  if (!info.ownerName && !info.age && !info.notes) {
    if (!draft.ownerName) next.ownerName = clean(message);
    else if (!draft.age) next.age = Number(message.match(/^\d+(?:\.\d+)?$/)?.[0]) || undefined;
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
  const newRequest =
    /^(?:(?:can you|please) )?(?:check|checkin|checkout|update|rename|edit|change|show|set|list|tell me|add a note)\b/i;
  if (draft && !question.test(prompt) && !prompt.endsWith('?') && !newRequest.test(prompt)) {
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
