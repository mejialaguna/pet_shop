'use server';

import { revalidatePath } from 'next/cache';

import { PetEssentials, PetResult, VisitAction } from '@/interfaces/Pet';
import { currentOwner } from '@/lib/actionsUtils';
import { changeSchema } from '@/lib/pets';
import prisma from '@/lib/prisma';
import { applyChange, changeFailure, loadGuests, loadHistory, transactionOptions } from '@/lib/roster';
import { petIdSchema } from '@/lib/validations';

export async function getPets() {
  return loadGuests(await currentOwner());
}

export async function petHistory(id: string) {
  const userId = await currentOwner();
  return petIdSchema.safeParse(id).success ? loadHistory(userId, id) : null;
}

async function commit(input: unknown): Promise<PetResult> {
  const userId = await currentOwner();
  const parsed = changeSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: 'Check the pet details and try again.' };
  try {
    const result = await prisma.$transaction(
      (tx) => applyChange(tx, userId, parsed.data, 'Manual'),
      transactionOptions
    );
    revalidatePath('/app/dashboard');
    return { ok: true, id: result.id };
  } catch (error) {
    return { ok: false, message: changeFailure(error) };
  }
}

export async function savePet(data: PetEssentials, id?: string, revision?: number) {
  return commit(id === undefined ? { kind: 'create', data } : { kind: 'edit', id, revision, data });
}

export async function changeVisit(id: string, revision: number, kind: VisitAction) {
  return commit({ id, revision, kind });
}
