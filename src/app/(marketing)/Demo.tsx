'use client';

import { useRef, useState } from 'react';

import Dashboard from '@/app/components/Dashboard';
import { Guest, Pet } from '@/interfaces/Pet';

const guests: Pet[] = [
  {
    id: 'milo',
    name: 'Milo',
    ownerName: 'Jamie Green',
    age: 3,
    imageUrl: '',
    notes: 'Loves a game of fetch before lunch. Give him a quiet spot for his afternoon nap.',
  },
  {
    id: 'luna',
    name: 'Luna',
    ownerName: 'Morgan Lee',
    age: 5,
    imageUrl: '',
    notes: 'Prefers short walks and a window seat. Her favorite toy is in her bag.',
  },
];

function guest(pet: Pet, date: Date): Guest {
  return {
    ...pet,
    revision: 0,
    visits: [{ id: pet.id, petId: pet.id, checkedInAt: date, checkedOutAt: null, imported: false }],
    activity: [
      {
        id: pet.id,
        petId: pet.id,
        createdAt: date,
        description: 'Checked in',
        source: 'Demo',
        note: pet.notes,
      },
    ],
  };
}

export default function Demo() {
  const nextId = useRef(0);
  const [pets, setPets] = useState(() => guests.map((p) => guest(p, new Date())));
  return (
    <Dashboard
      pets={pets}
      demo
      save={async (data, id) => {
        const key = id ?? String(++nextId.current);
        const created = guest({ ...data, id: key }, new Date());
        setPets((current) =>
          id
            ? current.map((p) =>
                p.id === id
                  ? {
                      ...p,
                      ...data,
                      activity:
                        p.notes === data.notes
                          ? p.activity
                          : [
                              {
                                ...created.activity[0],
                                id: String(p.activity.length),
                                description: 'Updated notes',
                              },
                              ...p.activity,
                            ],
                    }
                  : p
              )
            : [created, ...current]
        );
        return { ok: true, id: key };
      }}
      visit={async (id, revision, action) => {
        const time = new Date();
        setPets((current) =>
          current.map((p) =>
            p.id !== id
              ? p
              : {
                  ...p,
                  revision: revision + 1,
                  visits:
                    action === 'checkin'
                      ? [
                          {
                            id: String(revision),
                            petId: id,
                            checkedInAt: time,
                            checkedOutAt: null,
                            imported: false,
                          },
                          ...p.visits,
                        ]
                      : p.visits.map((v) => (v.checkedOutAt ? v : { ...v, checkedOutAt: time })),
                }
          )
        );
        return { ok: true, id };
      }}
    />
  );
}
