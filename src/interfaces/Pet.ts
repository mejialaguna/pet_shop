import type { Activity, Visit } from '@prisma/client';

export interface Pet {
  id: string;
  name: string;
  ownerName: string;
  imageUrl: string;
  age: number;
  notes: string;
}

export interface Guest extends Pet {
  revision: number;
  visits: Visit[];
  activity: Activity[];
}

export type PetEssentials = Omit<Pet, 'id'>;
export type PetResult = { ok: true; id: string } | { ok: false; message: string };
export type VisitAction = 'checkin' | 'checkout';
export type PetHistory = Pick<Guest, 'visits' | 'activity'>;
export interface PetActions {
  save: (data: PetEssentials, id?: string, revision?: number) => Promise<PetResult>;
  visit: (id: string, revision: number, action: VisitAction) => Promise<PetResult>;
}
