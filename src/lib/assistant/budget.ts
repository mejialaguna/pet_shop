import { createHmac } from 'node:crypto';

// Spend is counted in billionths of a dollar, so a $1 per million token price is 1,000 per token.
const dollar = 1_000_000_000;
export const sessionCap = 0.5 * dollar;
export const sessionHours = 24;
// Held while a message runs, so parallel messages cannot pass the cap together.
export const messageHold = 0.01 * dollar;
export const maxOutputTokens = 2000;

export const unavailable = 'Paw Assistant is not available at the moment. Please contact the administrator.';
export const capReached =
  'You have reached the demo limit for Paw Assistant. Please contact the administrator.';

export class AssistantUnavailable extends Error {}

export type Prices = { input: number; output: number };

// US dollars per million tokens. Input uses the cache-write rate, the highest one, so spend is never undercounted.
export function modelPrices(model: string, env: Record<string, string | undefined>): Prices | undefined {
  const input = Number(env.OPENAI_INPUT_PRICE);
  const output = Number(env.OPENAI_OUTPUT_PRICE);
  if (input > 0 && output > 0) return { input, output };
  return model === 'gpt-6-luna' ? { input: 0.125, output: 0.5 } : undefined;
}

export function tokenCost(prices: Prices, inputTokens: number, outputTokens: number) {
  return Math.ceil((inputTokens * prices.input + outputTokens * prices.output) * 1000);
}

// One home or office usually holds a whole IPv6 /64, so count that block as one visitor.
export function network(address: string) {
  const ip = address
    .trim()
    .toLowerCase()
    .replace(/^::ffff:(?=\d+\.)/, '');
  if (!ip.includes(':')) return ip;
  const [head, tail] = ip.split('::');
  const left = head ? head.split(':') : [];
  const right = tail ? tail.split(':') : [];
  const gap = tail === undefined ? 0 : Math.max(0, 8 - left.length - right.length);
  return [...left, ...Array(gap).fill('0'), ...right]
    .slice(0, 4)
    .map((part) => part.replace(/^0+(?=.)/, ''))
    .join(':');
}

// The last forwarded address comes from the nearest proxy. A visitor can invent the earlier ones.
export function visitorKeys(userId: string, forwarded: string | null, realIp: string | null, secret: string) {
  const address = forwarded?.split(',').pop()?.trim() || realIp || 'unknown';
  const hash = createHmac('sha256', secret).update(network(address)).digest('hex');
  return ['ip:' + hash, 'user:' + userId];
}

// Goes to the server log only, so the administrator can see why visitors get the short message.
export function report(reason: string) {
  // eslint-disable-next-line no-console
  console.error('Paw Assistant: ' + reason);
}
