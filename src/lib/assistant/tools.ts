import { tool } from '@langchain/core/tools';
import { convertToOpenAIFunction } from '@langchain/core/utils/function_calling';
import { z } from 'zod';

import { actions, Intent, intentSchema } from './intent';

type Field = Exclude<keyof Intent, 'action'>;
const target = ['pet', 'ownerName', 'reference'] as const;
const profile = [...target, 'age', 'notes', 'imageUrl'] as const;

const catalog: Record<Intent['action'], [string, string, readonly Field[]]> = {
  roster: ['list_checked_in', 'Count and list pets currently here.', []],
  directory: ['list_all_pets', 'List every pet, including checked-out guests.', []],
  summary: ['daily_summary', 'Give an overview of the day: totals and current care notes.', []],
  search: [
    'search_pets',
    'Find matching profiles across the roster. Give a short term and up to five alternative phrases likely in notes.',
    ['term', 'alternatives'],
  ],
  query: [
    'query_pets',
    'Filter, compare, sort, count or average pets by age, owner, visit status or length of stay. ' +
      'All filters combine. For who came in or left today use status arrived_today or left_today. ' +
      'Ages can be fractions. “Older than 4” is olderThan 4, “at least 4” is minAge 4, “under 1” is youngerThan 1. ' +
      'names limits the result to those pets. To compare ages of named pets, also set sort to oldest. ownerName lists one owner’s pets. ' +
      'For “the oldest” or “the longest” set sort and limit 1. measure defaults to list.',
    [
      'names',
      'ownerName',
      'status',
      'minAge',
      'maxAge',
      'olderThan',
      'youngerThan',
      'sort',
      'limit',
      'measure',
    ],
  ],
  profile: ['get_pet', 'Read one pet’s profile, care notes, behavior and visit status.', target],
  history: ['get_pet_history', 'Look up recent visits and prior care notes.', target],
  edit: [
    'update_pet',
    'Change one or more fields. Use newName to rename, newOwnerName for a new owner and removePhoto true to clear a photo.',
    ['asked', ...profile, 'newName', 'newOwnerName', 'removePhoto'],
  ],
  append: ['add_care_note', 'Append the supplied note to existing notes.', ['asked', ...target, 'notes']],
  remove: [
    'remove_care_note',
    'Remove a single exact line from current notes, preserving history.',
    ['asked', ...target, 'notes'],
  ],
  checkin: [
    'check_in_pet',
    'Start a visit. Create the profile if new, collecting missing fields first.',
    ['asked', ...profile],
  ],
  details: ['supply_checkin_details', 'Supply additional details for the check-in in progress.', profile],
  checkout: [
    'request_checkout',
    'Request confirmation for a departure. This tool cannot end the visit.',
    ['asked', ...target],
  ],
  cancel: [
    'cancel_request',
    'The user only wants to stop or dismiss the request in progress. This cannot undo a saved change.',
    [],
  ],
  recall: [
    'recall_chat',
    'Answer a question about this chat itself, such as what was said, asked or done earlier in it.',
    [],
  ],
  help: ['show_help', 'Explain supported operations without changing data.', []],
};

export type ToolRequest = { name: string; args: unknown };
export type ToolDefinition = ReturnType<typeof convertToOpenAIFunction>;

// Bind each tool to this request's account and transaction, never to model-supplied IDs.
export function createPawTools<T>(execute: (intent: Intent) => Promise<T>, collecting: boolean) {
  return actions
    .filter((action) => action !== 'details' || collecting)
    .map((action) => {
      const [name, description, fields] = catalog[action];
      const shape: z.ZodRawShape = {};
      for (const key of fields) shape[key] = intentSchema.shape[key].unwrap().nullable();
      const schema = z.object(shape).strict();
      const operation = tool(
        async (values) => {
          const data = Object.fromEntries(
            Object.entries(values).filter(([, value]) => value !== null && value !== '')
          );
          return execute(intentSchema.strict().parse({ ...data, action }));
        },
        { name, description, schema, returnDirect: true }
      );
      return {
        action,
        schema,
        definition: convertToOpenAIFunction(operation, { strict: true }),
        invoke: (args: Record<string, unknown>) => operation.invoke(args),
        localArgs: (intent: Intent) => Object.fromEntries(fields.map((key) => [key, intent[key] ?? null])),
      };
    });
}
