const plural = (count: number, unit: string) => count + ' ' + unit + (count === 1 ? '' : 's');

// Ages are stored in years. Show 2.5 as “2.5 years old”, 0.5 as “6 months old” and 1.58 as “1 year, 7 months old”.
export function ageText(age: number) {
  if (age >= 1 && Number.isInteger(Math.round(age * 1000) / 100)) return plural(age, 'year') + ' old';
  // Under about three weeks, months would overstate the age.
  if (age < 0.07) return plural(Math.max(1, Math.round(age * 52)), 'week') + ' old';
  const months = Math.max(1, Math.round(age * 12));
  const years = Math.floor(months / 12);
  const parts = [years && plural(years, 'year'), months % 12 && plural(months % 12, 'month')];
  return parts.filter(Boolean).join(', ') + ' old';
}
