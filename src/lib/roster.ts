import 'server-only';

import { Prisma } from '@prisma/client';

import { Change, changedFields, labels, recentHistory } from './pets';
import prisma from './prisma';

export function loadGuests(userId: string) {
  return prisma.pet.findMany({
    where: { userId },
    select: {
      id: true,
      revision: true,
      name: true,
      age: true,
      ownerName: true,
      imageUrl: true,
      notes: true,
      // The open visit is always the newest, so isHere stays correct.
      visits: { orderBy: { checkedInAt: 'desc' }, take: recentHistory },
      activity: { orderBy: { createdAt: 'desc' }, take: recentHistory },
    },
    orderBy: { updatedAt: 'desc' },
  });
}

export function loadHistory(userId: string, id: string) {
  return prisma.pet.findFirst({
    where: { id, userId },
    select: {
      visits: { orderBy: { checkedInAt: 'desc' } },
      activity: { orderBy: { createdAt: 'desc' } },
    },
  });
}

export class ChangeConflict extends Error {}

// A single transaction owns the profile version, visit transition, and audit entry.
export async function applyChange(
  tx: Prisma.TransactionClient,
  userId: string,
  change: Change,
  source: 'Manual' | 'Assistant'
) {
  if (change.kind === 'create') {
    const { data } = change;
    const existing = await tx.pet.findFirst({
      where: {
        userId,
        name: { equals: data.name, mode: 'insensitive' },
        ownerName: { equals: data.ownerName, mode: 'insensitive' },
      },
      select: { id: true },
    });
    if (existing)
      throw new ChangeConflict('This pet and owner already have a profile. Find them in All pets.');
    return tx.pet.create({
      data: {
        userId,
        ...data,
        visits: { create: {} },
        activity: { create: { source, description: 'Created profile and checked in', note: data.notes } },
      },
      select: { id: true },
    });
  }

  const { id, revision } = change;
  const pet = await tx.pet.findFirst({
    where: { id, userId, revision },
    include: { visits: { where: { checkedOutAt: null } } },
  });
  const stale = 'This profile changed. Review the latest details and try again.';
  if (!pet) throw new ChangeConflict(stale);
  const changes = change.kind === 'edit' ? changedFields(pet, change.data) : [];
  if (change.kind === 'edit' && changes.length === 0) throw new ChangeConflict('No fields changed.');
  const lock = await tx.pet.updateMany({
    where: { id, userId, revision },
    data: { ...(change.kind === 'edit' ? change.data : {}), revision: { increment: 1 } },
  });
  if (!lock.count) throw new ChangeConflict(stale);

  if (change.kind === 'checkin') {
    if (pet.visits.length) throw new ChangeConflict('Already checked in.');
    await tx.visit.create({ data: { petId: id } });
  }
  if (change.kind === 'checkout') {
    const open = pet.visits[0];
    if (!open) throw new ChangeConflict('Already checked out.');
    await tx.visit.update({ where: { id: open.id }, data: { checkedOutAt: new Date() } });
  }
  const description =
    change.kind === 'edit'
      ? 'Updated ' + changes.map((k) => labels[k].toLowerCase()).join(', ')
      : change.kind === 'checkin'
        ? 'Checked in'
        : 'Checked out';
  await tx.activity.create({
    data: {
      petId: id,
      source,
      description,
      note: change.kind === 'edit' && changes.includes('notes') ? change.data.notes : null,
    },
  });
  return { id };
}

export const transactionOptions = { isolationLevel: Prisma.TransactionIsolationLevel.Serializable };

export function changeFailure(error: unknown) {
  if (error instanceof ChangeConflict) return error.message;
  if (error instanceof Prisma.PrismaClientKnownRequestError && ['P2034', 'P2002'].includes(error.code)) {
    return 'The roster changed. Refresh and try again.';
  }
  return 'Unable to save changes. Please try again.';
}
