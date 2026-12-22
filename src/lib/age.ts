const plural = (count: number, unit: string) => count + ' ' + unit + (count === 1 ? '' : 's');

// Ages are stored in years. Show 2.5 as “2.5 years old”, 0.5 as “6 months old” and 1.58 as “1 year, 7 months old”.
export function ageText(age: number) {
  if (age >= 1 && Number.isInteger(Math.round(age * 1000) / 100)) return plural(age, 'year') + ' old';
  const months = Math.max(1, Math.round(age * 12));
  const years = Math.floor(months / 12);
  const parts = [years && plural(years, 'year'), months % 12 && plural(months % 12, 'month')];
  return parts.filter(Boolean).join(', ') + ' old';
}

const words =
  'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen ' +
  'sixteen seventeen eighteen nineteen twenty';
const units: [RegExp, number][] = [
  [/^(?:m|mos?|mths?|months?|mes|meses)$/, 12],
  [/^(?:w|wks?|weeks?|semanas?)$/, 52],
  [/^(?:days?|d[ií]as?)$/, 365],
];

// A number, an optional fraction such as 1/2, and the word after it.
const stated = /(\d+(?:[.,]\d+)?)(?:\s+(\d)\/(\d))?[\s-]*(?:and a half\s*)?([a-zí]*)/g;

// Every age in years that a message could state. This only checks a value the model reported, so it can be generous.
function statedAges(message: string) {
  const text = words
    .split(' ')
    .reduce(
      (all, word, n) => all.replace(new RegExp('\\b' + word + '\\b', 'g'), String(n)),
      message.toLowerCase()
    );
  const years: number[] = [];
  const parts: number[] = [];
  for (const [, amount, top, bottom, unit] of Array.from(text.matchAll(stated))) {
    const value = Number(amount.replace(',', '.')) + (Number(bottom) ? Number(top) / Number(bottom) : 0);
    const divisor = units.find(([name]) => name.test(unit))?.[1];
    if (divisor) parts.push(value / divisor);
    else years.push(value);
  }
  if (/\bhalf\b/.test(text)) {
    years.push(...years.map((value) => value + 0.5), 0.5, 1.5);
    parts.push(...parts.map((value) => value + 1 / 24));
  }
  return [...years, ...parts, ...years.flatMap((year) => parts.map((part) => year + part))];
}

export const statesAge = (message: string, age: number) =>
  statedAges(message).some((value) => Math.abs(value - age) < 0.05);
