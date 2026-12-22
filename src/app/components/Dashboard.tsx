'use client';

import { useRef, useState } from 'react';
import { FiChevronRight, FiClock, FiFileText, FiSearch, FiUser } from 'react-icons/fi';
import { PiPawPrintFill } from 'react-icons/pi';

import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Toaster } from '@/components/ui/toaster';
import { Guest, PetActions, PetHistory } from '@/interfaces/Pet';
import { isHere, recentHistory } from '@/lib/pets';

import Avatar from './Avatar';
import PawAssistant from './PawAssistant';
import PetDialog from './PetDialog';

function Stamp({ date }: { date: Date }) {
  return (
    <time dateTime={date.toISOString()} suppressHydrationWarning>
      {date.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}
    </time>
  );
}

function ActivityLog({ pets }: { pets: Guest[] }) {
  const items = pets
    .flatMap((p) => p.activity.map((item) => ({ ...item, name: p.name, owner: p.ownerName })))
    .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
    // Each pet has at most this many rows loaded, so a longer list could skip some.
    .slice(0, recentHistory);
  return (
    <Dialog>
      <DialogTrigger className="btn bordered" aria-label="Activity log">
        <FiClock />
        <span>Activity</span>
      </DialogTrigger>
      <DialogContent className="pet-dialog">
        <DialogTitle>Activity log</DialogTitle>
        <DialogDescription>
          The {recentHistory} latest profile changes and visits for this account.
        </DialogDescription>
        <ol className="history-list">
          {items.map((item) => (
            <li key={item.id}>
              <strong>
                {item.name} · {item.owner}
              </strong>
              <p>{item.description}</p>
              <small>
                {item.source} · <Stamp date={item.createdAt} />
              </small>
            </li>
          ))}
        </ol>
        {!items.length && <p>Check in a pet to start the log.</p>}
      </DialogContent>
    </Dialog>
  );
}

type LoadHistory = (id: string) => Promise<PetHistory | null>;

function History({ pet, notes, load }: { pet: Guest; notes: boolean; load?: LoadHistory }) {
  const [all, setAll] = useState<PetHistory>();
  const [state, setState] = useState<'' | 'loading' | 'failed'>('');
  const list = useRef<HTMLOListElement>(null);
  const { visits, activity } = all ?? pet;
  const partial = !all && (notes ? pet.activity : pet.visits).length >= recentHistory;

  async function loadAll() {
    if (!load || state === 'loading') return;
    setState('loading');
    try {
      const result = await load(pet.id);
      if (result) {
        setAll(result);
        // The button goes away now, so move focus to the list.
        list.current?.focus();
      }
      setState(result ? '' : 'failed');
    } catch {
      setState('failed');
    }
  }

  return (
    <>
      <ol className="history-list" ref={list} tabIndex={-1}>
        {notes
          ? activity
              .filter((a) => a.note)
              .map((a) => (
                <li key={a.id}>
                  <small>
                    <Stamp date={a.createdAt} /> · {a.source}
                  </small>
                  <p className="whitespace-pre-wrap">{a.note}</p>
                </li>
              ))
          : visits.map((v) => (
              <li key={v.id}>
                <strong>{v.checkedOutAt ? 'Completed visit' : 'Checked in'}</strong>
                <p>
                  <Stamp date={v.checkedInAt} /> →{' '}
                  {v.checkedOutAt ? <Stamp date={v.checkedOutAt} /> : 'Still here'}
                </p>
                {v.imported && <small>Imported using the profile creation date</small>}
              </li>
            ))}
      </ol>
      {load && partial && (
        <button className="btn bordered" aria-disabled={state === 'loading'} onClick={loadAll}>
          {state === 'loading' ? 'Loading…' : 'Show all history'}
        </button>
      )}
      {state === 'failed' && <p role="alert">Could not load the history. Please try again.</p>}
    </>
  );
}

export default function Dashboard({
  pets,
  demo,
  loadHistory,
  ...actions
}: PetActions & { pets: Guest[]; demo?: boolean; loadHistory?: LoadHistory }) {
  const [selectedId, select] = useState('');
  const [query, search] = useState('');
  const [showAll, setAll] = useState(false);
  const [tab, setTab] = useState('Overview');
  const here = pets.filter(isHere);
  const filtered = (showAll ? pets : here).filter((pet) =>
    [pet.name, pet.ownerName].some((value) => value.toLowerCase().includes(query.trim().toLowerCase()))
  );
  const active = filtered.find((pet) => pet.id === selectedId) ?? filtered[0];
  const Heading = demo ? 'h3' : 'h1';

  function focus(id: string, all = showAll) {
    select(id);
    setAll(all);
    setTab('Overview');
    search('');
  }

  return (
    <div className="dashboard">
      <div className="roster-heading">
        <div>
          <Heading>Daycare dashboard</Heading>
          <p aria-live="polite">
            {here.length} {here.length === 1 ? 'pet' : 'pets'} checked in
          </p>
        </div>
        <div className="roster-controls">
          {!demo && <ActivityLog pets={pets} />}
          <PetDialog mode="add" {...actions} onSuccess={(id) => focus(id, false)} />
        </div>
      </div>
      <div className="roster">
        <section className="guest-list" aria-label="Pet directory">
          <div className="pet-filters">
            <button aria-pressed={!showAll} onClick={() => focus('', false)}>
              Checked in ({here.length})
            </button>
            <button aria-pressed={showAll} onClick={() => focus('', true)}>
              All pets ({pets.length})
            </button>
          </div>
          <label className="search">
            <FiSearch />
            <input
              type="search"
              aria-label="Search pets or owners"
              placeholder="Search pets or owners"
              value={query}
              onChange={(e) => search(e.target.value)}
            />
          </label>
          <ul>
            {filtered.map((pet) => (
              <li key={pet.id}>
                <button
                  aria-pressed={pet.id === active?.id}
                  onClick={() => {
                    select(pet.id);
                    setTab('Overview');
                  }}
                >
                  <Avatar pet={pet} />
                  <span className="min-w-0">
                    <strong>{pet.name}</strong>
                    <small>{pet.ownerName}</small>
                  </span>
                  {showAll && isHere(pet) && <span aria-label="Checked in" className="here-dot" />}
                  <FiChevronRight />
                </button>
              </li>
            ))}
          </ul>
        </section>
        {active ? (
          <section className="profile" aria-label="Pet profile">
            <div className="profile-head">
              <Avatar pet={active} />
              <div>
                <h2>{active.name}</h2>
                <p>
                  {active.age} {active.age === 1 ? 'year' : 'years'} old ·{' '}
                  {isHere(active) ? 'Checked in' : 'Checked out'}
                </p>
              </div>
              <PetDialog mode="edit" pet={active} {...actions} onSuccess={focus} />
            </div>
            <div className="profile-tabs">
              {['Overview', 'Visit history', 'Care history'].map((label) => (
                <button key={label} aria-pressed={tab === label} onClick={() => setTab(label)}>
                  {label}
                </button>
              ))}
            </div>
            {tab === 'Overview' ? (
              <>
                <h3>
                  <FiUser />
                  Owner
                </h3>
                <p>{active.ownerName}</p>
                <h3>
                  <FiFileText />
                  Care notes
                </h3>
                <p className="whitespace-pre-wrap">{active.notes}</p>
              </>
            ) : (
              <History
                key={active.id + active.revision}
                pet={active}
                notes={tab === 'Care history'}
                load={loadHistory}
              />
            )}
            <PetDialog
              mode={isHere(active) ? 'checkout' : 'checkin'}
              pet={active}
              {...actions}
              onSuccess={(id) => (isHere(active) ? focus('', showAll) : focus(id, false))}
            />
          </section>
        ) : (
          <section className="empty">
            <PiPawPrintFill />
            <h2>{query ? 'No matches' : 'No pets checked in'}</h2>
            {query ? (
              <button onClick={() => search('')}>Clear search</button>
            ) : pets.length ? (
              <button onClick={() => focus('', true)}>Find a returning pet</button>
            ) : (
              <p>Use “Check in” to add your first guest.</p>
            )}
          </section>
        )}
      </div>
      {!demo && <PawAssistant pets={pets} onSelect={(id) => focus(id, true)} />}
      <Toaster />
    </div>
  );
}
