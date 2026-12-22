import type { Guest, PetEssentials } from '../../interfaces/Pet';
import { ageText } from '../age';
import { changedFields, changeSchema, Change, isHere, labels, petData } from '../pets';
import { Draft, Intent, mentioned } from './intent';

type Checkout = Extract<Change, { kind: 'checkout' }>;
export type Reply = { answer: string; petIds: string[] } & (
  | { status: 'answered' }
  | { status: 'draft'; proposal: Draft }
  | { status: 'pending'; proposal: Checkout }
  | { status: 'save'; change: Exclude<Change, Checkout> }
);

function answer(text: string, pets: Guest[] = []) {
  return { answer: text, petIds: pets.map((p) => p.id), status: 'answered' as const };
}

function prepare(text: string, change: Change, pet?: Guest): Reply {
  const parsed = changeSchema.safeParse(change);
  if (!parsed.success) return answer(parsed.error.issues[0].message);
  const response = answer(text, pet ? [pet] : []);
  if (parsed.data.kind === 'checkout') return { ...response, status: 'pending', proposal: parsed.data };
  return { ...response, status: 'save', change: parsed.data };
}

export function newGuest(data: Draft): Reply {
  const missing = !data.name
    ? 'What is the pet’s name?'
    : !data.ownerName
      ? 'Who is the owner?'
      : !data.age
        ? 'How old is the pet? For example, 2 years or 6 months.'
        : !data.notes
          ? 'What care notes should I add?'
          : null;
  if (missing) return { ...answer(missing), status: 'draft', proposal: data };
  const parsed = changeSchema.safeParse({ kind: 'create', data: { imageUrl: '', ...data } });
  if (!parsed.success || parsed.data.kind !== 'create')
    return answer('Check the name, owner, age and care notes and start again.');
  const { name, ownerName } = parsed.data.data;
  return {
    ...answer('Created a profile for ' + name + ' (' + ownerName + ') and checked them in.'),
    status: 'save',
    change: parsed.data,
  };
}

// The model chooses the filters. The records and the arithmetic stay on the server.
function queryPets(intent: Intent, pets: Guest[], timeZone: string, now: Date): Reply {
  const { status, sort, limit, measure = 'list' } = intent;
  // Saved ages have two decimals, so 7 months is 0.58. Compare with the same precision.
  const [minAge, maxAge, olderThan, youngerThan] = [
    intent.minAge,
    intent.maxAge,
    intent.olderThan,
    intent.youngerThan,
  ].map((age) => (age === undefined ? undefined : Math.round(age * 100) / 100));
  const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
  const day = new Intl.DateTimeFormat('en-CA', { dateStyle: 'short', timeZone });
  const stamp = new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeStyle: 'short', timeZone });
  const today = (date: Date | null) => !!date && day.format(date) === day.format(now);
  const arrival = (p: Guest) => p.visits.find((v) => !v.checkedOutAt)?.checkedInAt;
  const names = intent.names ?? [];
  const unknown = names.filter((name) => !pets.some((p) => same(p.name, name)));
  if (unknown.length) return answer('I couldn’t find ' + unknown.join(', ') + ' in All pets.');

  const owner = intent.ownerName?.trim();
  const fullOwner = owner && pets.some((p) => same(p.ownerName, owner));
  const byStay = sort === 'longest_stay' || sort === 'newest_arrival';
  const found = pets.filter(
    (p) =>
      (!names.length || names.some((name) => same(p.name, name))) &&
      (!owner || (fullOwner ? same(p.ownerName, owner) : mentioned(p.ownerName, owner))) &&
      (minAge === undefined || p.age >= minAge) &&
      (maxAge === undefined || p.age <= maxAge) &&
      (olderThan === undefined || p.age > olderThan) &&
      (youngerThan === undefined || p.age < youngerThan) &&
      (status !== 'here' || isHere(p)) &&
      (status !== 'away' || !isHere(p)) &&
      (status !== 'arrived_today' || p.visits.some((v) => today(v.checkedInAt))) &&
      (status !== 'left_today' || p.visits.some((v) => today(v.checkedOutAt))) &&
      (!byStay || isHere(p))
  );
  if (measure === 'count_owners') {
    const owners = new Set(found.map((p) => p.ownerName.trim().toLowerCase())).size;
    return answer(owners + (owners === 1 ? ' owner.' : ' owners.'), found);
  }
  if (!found.length) return answer('No pets match.');
  if (measure === 'average_age') {
    const average = found.reduce((sum, p) => sum + p.age, 0) / found.length;
    const scope = found.length + (found.length === 1 ? ' pet.' : ' pets.');
    // Under a year the answer is in months, and a tenth of a year is more than a month.
    const shown = average < 1 ? average : Math.round(average * 10) / 10;
    return answer('The average age is ' + ageText(shown) + ', from ' + scope, found);
  }

  const rank = (p: Guest) => {
    const since = arrival(p)?.getTime() ?? 0;
    if (sort === 'oldest') return -p.age;
    if (sort === 'youngest') return p.age;
    return sort === 'longest_stay' ? since : -since;
  };
  if (sort === 'name') found.sort((a, b) => a.name.localeCompare(b.name));
  else if (sort) found.sort((a, b) => rank(a) - rank(b));
  let shown = found;
  if (measure === 'list' && limit && limit > 0 && limit < found.length) {
    // Keep ties, so two pets of the same age are both “the oldest”.
    const last = found[limit - 1];
    shown = found.filter((p, i) => i < limit || (sort && sort !== 'name' && rank(p) === rank(last)));
  }
  const titles = {
    oldest: 'Oldest',
    youngest: 'Youngest',
    longest_stay: 'Here the longest',
    newest_arrival: 'Latest arrival',
    name: '',
  };
  const count = shown.length + (shown.length === 1 ? ' pet matches.' : ' pets match.');
  const title = sort && titles[sort];
  const heading = !title || measure === 'count' ? count : title + (limit === 1 ? '' : ' first');
  const lines = shown.map((p) => {
    const since = arrival(p);
    const visit = since ? 'Here since ' + stamp.format(since) : 'Checked out';
    return p.name + ' (' + p.ownerName + ') • ' + ageText(p.age) + ' • ' + visit;
  });
  return answer([heading, ...lines].join('\n'), shown);
}

export function plan(
  intent: Intent,
  pets: Guest[],
  timeZone: string,
  contextId?: string,
  now = new Date()
): Reply {
  const { action, pet: name, ownerName, age, notes, imageUrl, newName } = intent;
  const active = pets.filter(isHere);
  const day = new Intl.DateTimeFormat('en-CA', { dateStyle: 'short', timeZone });
  const stamp = new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeStyle: 'short', timeZone });
  if (action === 'help')
    return answer(
      'Try “Who’s here?”, “Who is the oldest pet?”, ' +
        (pets[0] ? '“Who owns ' + pets[0].name + '?”, ' : '') +
        'or “Check in a pet”.'
    );
  if (action === 'recall') return answer('Scroll up to read this chat.');
  if (action === 'query') return queryPets(intent, pets, timeZone, now);
  if (action === 'directory')
    return answer(pets.length + (pets.length === 1 ? ' pet on file.' : ' pets on file.'), pets);
  if (action === 'summary' || action === 'roster') {
    const count = active.length + ' ' + (active.length === 1 ? 'pet is' : 'pets are') + ' checked in.';
    if (action === 'roster') return answer(count, active);
    const today = (date: Date) => day.format(date) === day.format(now);
    const visits = pets.flatMap((p) => p.visits);
    const arrived = visits.filter((v) => today(v.checkedInAt)).length;
    const left = visits.filter((v) => v.checkedOutAt && today(v.checkedOutAt)).length;
    return answer(
      count +
        '\nToday • ' +
        arrived +
        (arrived === 1 ? ' arrival, ' : ' arrivals, ') +
        left +
        (left === 1 ? ' departure.' : ' departures.') +
        active.map((p) => '\n' + p.name + ' • ' + p.notes).join(''),
      active
    );
  }
  if (action === 'search') {
    const term = intent.term?.toLowerCase().trim();
    if (!term) return answer('What should I search for in the notes?');
    const terms = [term, ...(intent.alternatives ?? [])].map((s) => s.trim().toLowerCase()).filter(Boolean);
    const found = pets.filter((p) => {
      if (term === 'diet')
        return /allerg|diet|food|feed|chicken|peanut|grain|dairy|gluten|kibble|treat|lactose|sensitive stomach/i.test(
          p.notes
        );
      const notes = p.notes.toLowerCase();
      return (
        terms.some((phrase) => notes.includes(phrase)) ||
        [p.name, p.ownerName].some((value) => value.toLowerCase().includes(term))
      );
    });
    if (!found.length)
      return answer(
        term === 'diet'
          ? 'I found no matching dietary notes. This does not rule out restrictions.'
          : 'I found no profiles or care notes matching “' + term + '”.'
      );
    return answer(
      'Possible matches in current profiles\n' + found.map((p) => p.name + ' • ' + p.notes).join('\n'),
      found
    );
  }
  const matches = pets.filter((p) =>
    name ? p.name.toLowerCase() === name.trim().toLowerCase() : p.id === contextId
  );
  const exactOwner = matches.filter((p) => p.ownerName.toLowerCase() === ownerName?.toLowerCase());
  const targets = !ownerName
    ? matches
    : exactOwner.length
      ? exactOwner
      : matches.filter((p) => mentioned(p.ownerName, ownerName));
  if (targets.length > 1)
    return answer(
      'Several pets share this name. Repeat the request with the owner’s name, for example “' +
        targets[0].name +
        ' owned by ' +
        targets[0].ownerName +
        '”.',
      targets
    );
  const pet = targets[0];
  if (action === 'checkin' && !matches.length) {
    return newGuest({ name, ownerName, age, notes, imageUrl: imageUrl ?? '' });
  }
  if (!pet && matches.length) return answer('The owner does not match. Please check the name and try again.');
  if (!pet) return answer('I couldn’t match that pet. Use the full pet name from All pets.');
  const who = pet.name + ' (' + pet.ownerName + ')';
  const target = { id: pet.id, revision: pet.revision };
  if (action === 'profile')
    return answer(
      who +
        ' • ' +
        ageText(pet.age) +
        '\n' +
        (isHere(pet) ? 'Checked in' : 'Checked out') +
        '\nCare notes • ' +
        pet.notes +
        (pet.imageUrl ? '\nPhoto • ' + pet.imageUrl : ''),
      [pet]
    );
  if (action === 'history') {
    const visits = pet.visits
      .slice(0, 5)
      .map(
        (v) =>
          stamp.format(v.checkedInAt) +
          (v.imported ? ' (imported)' : '') +
          ' → ' +
          (v.checkedOutAt ? stamp.format(v.checkedOutAt) : 'Still here')
      );
    const entries = pet.activity
      .filter((a) => a.note)
      .slice(0, 3)
      .map((a) => stamp.format(a.createdAt) + ' • ' + a.note);
    return answer(
      who +
        ' • Recent visits\n' +
        (visits.join('\n') || 'No visits yet.') +
        (entries.length ? '\nRecent notes\n' + entries.join('\n') : ''),
      [pet]
    );
  }
  if (action === 'checkin' || action === 'checkout') {
    const entering = action === 'checkin';
    if (isHere(pet) === entering)
      return answer(who + ' is already checked ' + (entering ? 'in.' : 'out.'), [pet]);
    return prepare(
      entering
        ? 'Checked in ' + who + ' using the saved profile.'
        : 'Check out ' + who + '? End this visit and keep the profile, care notes, and history in All pets.',
      { kind: action, ...target },
      pet
    );
  }
  const data = petData(pet);
  if (action === 'append' && notes) data.notes += '\n' + notes;
  if (action === 'remove') {
    const lines = data.notes.split('\n');
    const matches = lines.filter((line) => line.trim() === notes?.trim());
    if (matches.length !== 1 || lines.length === 1)
      return answer('Specify one exact note to remove. A profile needs at least one care note.', [pet]);
    data.notes = lines.filter((line) => line !== matches[0]).join('\n');
  }
  if (action === 'edit') {
    data.name = newName ?? data.name;
    data.age = age ?? data.age;
    data.ownerName = intent.newOwnerName ?? data.ownerName;
    data.notes = notes ?? data.notes;
    data.imageUrl = intent.removePhoto ? '' : (imageUrl ?? data.imageUrl);
  }
  const edit = changeSchema.safeParse({ kind: 'edit', ...target, data });
  if (!edit.success) return answer(edit.error.issues[0].message, [pet]);
  if (edit.data.kind !== 'edit') return answer('Invalid edit.');
  const updated = edit.data.data;
  const diff = changedFields(pet, updated);
  const show = (data: PetEssentials, key: keyof PetEssentials) =>
    key === 'age' ? ageText(data.age) : data[key] || 'None';
  if (!diff.length && age !== undefined && action === 'edit')
    return answer(who + ' is already listed as ' + ageText(pet.age) + '.', [pet]);
  if (!diff.length)
    return answer(
      'Nothing changed. Try “Set ' +
        pet.name +
        '’s age to 4” or “Add a note for ' +
        pet.name +
        ': Loves fetch”.',
      [pet]
    );
  return {
    ...answer(
      'Updated ' +
        who +
        '.\n' +
        diff.map((k) => labels[k] + ' • ' + show(pet, k) + ' → ' + show(updated, k)).join('\n'),
      [pet]
    ),
    status: 'save',
    change: edit.data,
  };
}
