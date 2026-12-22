// Reads the ages in a message. Local mode takes its values from here, and the server uses it to check the model.
const words =
  'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen ' +
  'sixteen seventeen eighteen nineteen twenty';
const units: [RegExp, number][] = [
  [/^y|^a/, 1],
  [/^m/, 12],
  [/^[ws]/, 52],
  [/^d/, 365],
];
// A unit ends at a non-letter or at a joined “old”, as in 4yearsold.
const unit =
  '(y(?:\\/?o|rs?|ears?)?|años?|m(?:\\/?o|os|ths?|onths?)?|mes(?:es)?|w(?:ks?|eeks?)?|semanas?|days?|d[ií]as?)' +
  '(?=old|[^a-zñí]|$)';
const amount = new RegExp('(\\d+(?:\\.\\d+)?|\\ban?(?=[\\s-]))(?:[\\s-]*' + unit + ')?', 'g');
// “4 years old and half a cup of kibble” is 4. A half of something else is not part of the age.
const notFood =
  '(?![\\s-]*(?:an?|of|the|her|his|its|their|cups?|scoops?|bowls?|cans?|pouch(?:es)?|packets?|portions?|servings?|' +
  'tablets?|pills?|capsules?|chews?|treats?|doses?|tbsps?|tsps?|tablespoons?|teaspoons?|tazas?|oz|ounces?|lbs?|' +
  'pounds?|kgs?|g|grams?|mls?|mg|hours?|hrs?|minutes?|mins?|miles?)\\b)';
const mixed = new RegExp('(\\d+)[\\s-]+(?:(?:and|&)[\\s-]+)?(\\d)\\/([1-9])(?![\\d/])' + notFood, 'g');
const andHalf = new RegExp(
  '(?:(\\d+(?:\\.\\d+)?)[\\s-]*|\\b)(?:' +
    unit +
    ')?[\\s-]*(?:\\bold\\s+)?(?:\\b(?:and|plus|y)|&)[\\s-]+(?:(?:an?|1)[\\s-]+)?(?:half|medi[oa])\\b' +
    notFood,
  'g'
);
const halfOf = new RegExp('\\bhalf[\\s-]+(?:of[\\s-]+)?(?:an?[\\s-]+)?(?=' + unit + ')', 'g');

type Age = {
  years: number;
  start: number;
  end: number;
  units: number[];
  article: boolean;
};

// Write number words, fractions and halves as decimals, so “two and a half” is one number.
function decimals(message: string) {
  return words
    .split(' ')
    .reduce(
      (all, word, n) => all.replace(new RegExp('\\b' + word + '\\b', 'g'), String(n)),
      message.toLowerCase()
    )
    .replace(/½/g, ' 1/2')
    .replace(/(\band|&)\s+1\/2(?=\s*(?:$|[^\s\w/]|old))/g, '$1 half')
    .replace(/(\d),(\d)/g, '$1.$2')
    .replace(/(^|[^\d.])\.(?=\d)/g, (_, before) => before + '0.')
    .replace(mixed, (_, n, top, bottom) => String(+n + top / bottom))
    .replace(/(^|[^\d/.])(\d)\/([1-9])(?![\d/])/g, (_, before, top, bottom) => before + top / bottom)
    .replace(andHalf, (all, n?: string, name?: string) =>
      n || name ? Number(n ?? 1) + 0.5 + ' ' + (name ?? '') : all
    )
    .replace(halfOf, '0.5 ');
}

function read(message: string) {
  const text = decimals(message);
  const ages: Age[] = [];
  for (const match of Array.from(text.matchAll(amount))) {
    const [all, value, name] = match;
    const article = value.startsWith('a');
    if (article && !name) continue;
    const per = name && units.find(([start]) => start.test(name))?.[1];
    const years = (article ? 1 : Number(value)) / (per || 1);
    const start = match.index ?? 0;
    const end = start + all.length;
    const last = ages[ages.length - 1];
    // “1 year and 7 months” is one age, so its first part never counts alone.
    // “3 years old and 6 months on a diet” is 3, so after “old” the next part must end the age.
    // A stop between the parts needs an “and” or a short form, such as “1 yr. 6 mos.”.
    const gap =
      last && text.slice(last.end, start).match(/^(\.?[\s-]*(?:old\b)?)[\s,]*(and|&|\+|plus|y)?\s*$/);
    const short = last && /(?:yrs?|mos?|mths?|wks?)$/.test(text.slice(last.start, last.end));
    const between = gap?.[1].trim();
    const ends = /^\s*(?:[,;.]|(?:old|owned|owner|belongs|(?:care )?notes?)\b|$)/.test(text.slice(end));
    const joint = gap && (between?.endsWith('old') ? ends : gap[2] || !between || (between === '.' && short));
    if (joint && per && !last.units.includes(per) && (last.units.length || (gap[2] && per > 1))) {
      last.years += years;
      last.end = end;
      last.units.push(per);
    } else ages.push({ years, start, end, units: per ? [per] : [], article });
  }
  return { text, ages };
}

// Ages are saved with two decimals. Keep a newborn above zero.
const saved = (years: number) => (years > 0 ? Math.max(0.01, Math.round(years * 100) / 100) : 0);

// The age when the whole text is one age, such as “4”, “6 months” or “a year old”.
export function parseAge(message: string) {
  const { text, ages } = read(message);
  const [age] = ages;
  if (ages.length !== 1 || !/^\s*(?:an?\s+)?$/.test(text.slice(0, age.start))) return;
  if (/^\.?[\s-]*(?:old)?\s*$/.test(text.slice(age.end))) return saved(age.years);
}

// The age that a longer request gives for its pet. Other lengths of time, such as “for 2 weeks”, do not count.
export function findAge(message: string) {
  for (const match of Array.from(message.matchAll(/\b(?:aged?|turns?)(?![a-z])\s*(?:is|to|of|:|=)?\s*/gi))) {
    const { text, ages } = read(message.slice((match.index ?? 0) + match[0].length));
    const [age] = ages;
    if (age && !text.slice(0, age.start).trim() && !/^(?!old)(?:[a-zñ\d]|\.\d)/.test(text.slice(age.end)))
      return saved(age.years);
  }
  const { text, ages } = read(message);
  const withUnit = ages.filter((age) => age.units.length);
  const age =
    withUnit.find(({ start, end, units }) => {
      const after = text.slice(end);
      return (
        /^[\s-]*old\b/.test(after) ||
        // “Max, 2 weeks, …” can be the length of the stay, so weeks and days need “old”.
        (units.some((per) => per <= 12) &&
          /(?:^|[,;.])\s*$/.test(text.slice(0, start)) &&
          /^\s*(?:[,;.]|$)/.test(after))
      );
    }) ??
    (/\d[ -]*y/i.test(message) ? withUnit.find((one) => one.units.includes(1) && !one.article) : undefined);
  return age && saved(age.years);
}

// Every age in the message counts, because this only checks a value the model reported.
export const statesAge = (message: string, age: number) =>
  read(message).ages.some(({ years }) => Math.abs(years - age) < 0.05);
