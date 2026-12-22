import { mentioned } from './intent';
import type { Guest } from '../../interfaces/Pet';

export type PastTurn = { prompt: string; answer: string; status: string; petIds: string[] };
export type Message = { role: 'user' | 'assistant'; content: string };

export const historyTurns = 20;
const historyLength = 12000;

const outcome: Record<string, string> = {
  confirmed: ' (The user confirmed this checkout. It is done.)',
  cancelled: ' (This was cancelled. Nothing changed.)',
  saved: ' (This is saved and done.)',
};

// The open chat as messages, oldest first. The oldest turns drop out when the chat is long.
export function toMessages(turns: PastTurn[]): Message[] {
  const kept: PastTurn[] = [];
  let length = 0;
  for (const turn of turns.slice(-historyTurns).reverse()) {
    length += turn.prompt.length + turn.answer.length;
    if (length > historyLength) break;
    kept.unshift(turn);
  }
  return kept.flatMap(({ prompt, answer, status }): Message[] => [
    { role: 'user', content: prompt },
    { role: 'assistant', content: answer + (outcome[status] ?? '') },
  ]);
}

// The pet that “she” or “it” means: the one in the newest answer that showed any pet.
export function lastPet(turns: PastTurn[]) {
  const shown = turns.filter((turn) => turn.petIds.length).at(-1)?.petIds;
  return shown?.length === 1 ? shown[0] : undefined;
}

// A change may use only what the user typed in this chat, or the name of a pet this chat has shown.
export function chatFacts(prompt: string, turns: PastTurn[], pets: Guest[]) {
  const said = [prompt, ...turns.map((turn) => turn.prompt)];
  const shown = new Set(turns.flatMap((turn) => turn.petIds));
  const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
  return {
    said,
    knowsPet: (name: string) =>
      said.some((text) => mentioned(text, name)) || pets.some((p) => shown.has(p.id) && same(p.name, name)),
    ownsPet: (name: string | undefined, owner: string) =>
      !!name && pets.some((p) => shown.has(p.id) && same(p.name, name) && same(p.ownerName, owner)),
  };
}
