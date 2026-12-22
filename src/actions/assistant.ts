'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';

import { PetResult } from '@/interfaces/Pet';
import { currentOwner } from '@/lib/actionsUtils';
import { runPaw } from '@/lib/assistant/agent';
import { AssistantUnavailable, report, unavailable } from '@/lib/assistant/budget';
import { Draft } from '@/lib/assistant/intent';
import { modelLabel, openAI, useOpenAI } from '@/lib/assistant/openai';
import type { Reply } from '@/lib/assistant/plan';
import { currentVisitor, holdBudget, settleBudget } from '@/lib/assistant/usage';
import { changeSchema } from '@/lib/pets';
import prisma from '@/lib/prisma';
import { applyChange, changeFailure, loadGuests, transactionOptions } from '@/lib/roster';
import { petIdSchema } from '@/lib/validations';

const selection = {
  id: true,
  prompt: true,
  answer: true,
  petIds: true,
  status: true,
  createdAt: true,
} as const;

export async function conversation(before?: string) {
  const userId = await currentOwner();
  if (before && !petIdSchema.safeParse(before).success) throw new Error('Invalid message');
  const entries = await prisma.chatTurn.findMany({
    where: { userId },
    select: { ...selection, proposal: true },
    take: 30,
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    ...(before ? { cursor: { id: before, userId }, skip: 1 } : {}),
  });
  return {
    entries: entries.reverse().map(({ proposal, ...entry }) => {
      // Old versions also stored unconfirmed edits. Never offer those as a checkout.
      if (entry.status === 'pending' && changeSchema.safeParse(proposal).data?.kind !== 'checkout')
        return { ...entry, status: 'cancelled' };
      return entry;
    }),
    model: useOpenAI ? modelLabel : null,
  };
}

export async function askPaw(input: string, zone: string, previousId?: string) {
  const userId = await currentOwner();
  const prompt = z.string().trim().min(1).max(1200).parse(input);
  let timeZone = 'UTC';
  try {
    timeZone = new Intl.DateTimeFormat('en', { timeZone: z.string().max(80).parse(zone) }).resolvedOptions()
      .timeZone;
  } catch {
    /* Use UTC for unsupported time zones. */
  }
  const [last, pets] = await Promise.all([
    prisma.chatTurn.findFirst({ where: { userId }, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }] }),
    loadGuests(userId),
  ]);
  const stale = 'The conversation changed. Reopen Paw Assistant and try again.';
  if (last?.id !== previousId) return { error: stale };
  const persist = (reply: Reply) =>
    prisma.$transaction(async (tx) => {
      const latest = await tx.chatTurn.findFirst({
        where: { userId },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        select: { id: true, status: true },
      });
      if (latest?.id !== last?.id || latest?.status !== last?.status) return { error: stale };
      if (last && (last.status === 'draft' || last.status === 'pending')) {
        await tx.chatTurn.update({
          where: { id: last.id, userId },
          data: { status: last.status === 'draft' ? 'answered' : 'cancelled' },
        });
      }
      if (reply.status === 'save') {
        const change = changeSchema.parse(reply.change);
        if (change.kind === 'checkout') throw new Error('Checkout requires confirmation.');
        const { id } = await applyChange(tx, userId, change, 'Assistant');
        return tx.chatTurn.create({
          data: { userId, prompt, answer: reply.answer, status: 'saved', petIds: [id] },
          select: selection,
        });
      }
      return tx.chatTurn.create({ data: { userId, prompt, ...reply }, select: selection });
    }, transactionOptions);
  let cost = 0;
  let held: string[] | undefined;
  const model = useOpenAI ? openAI((amount) => (cost += amount)) : undefined;
  try {
    if (model) {
      try {
        const visitor = currentVisitor(userId);
        await holdBudget(visitor);
        held = visitor;
      } catch (error) {
        if (error instanceof AssistantUnavailable) throw error;
        // Never call OpenAI when the spend cannot be counted.
        report('usage could not be counted, ' + (error instanceof Error ? error.message : 'unknown error'));
        throw new AssistantUnavailable(unavailable);
      }
    }
    const result = await runPaw(
      prompt,
      {
        pets,
        timeZone,
        lastPetId: last?.petIds.length === 1 ? last.petIds[0] : undefined,
        draft: last?.status === 'draft' ? (last.proposal as Draft) : undefined,
      },
      persist,
      model?.interpret,
      model?.compose
    );
    if ('status' in result && result.status === 'saved') revalidatePath('/app/dashboard');
    return result;
  } catch (error) {
    // Nothing is stored, so an open check-in or checkout stays as it was.
    if (error instanceof AssistantUnavailable) return { error: error.message };
    return { error: changeFailure(error) };
  } finally {
    // If this fails the hold stays, which can only count too much.
    if (held) await settleBudget(held, cost).catch(() => report('usage was not settled'));
  }
}

export async function resolvePaw(id: string, confirmed: boolean): Promise<PetResult> {
  const userId = await currentOwner();
  if (!petIdSchema.safeParse(id).success || typeof confirmed !== 'boolean')
    return { ok: false, message: 'Invalid request.' };
  try {
    const result = await prisma.$transaction(async (tx) => {
      const turn = await tx.chatTurn.findFirst({
        where: { userId },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      });
      if (!turn || turn.id !== id || !(turn.status === 'pending' || (!confirmed && turn.status === 'draft')))
        return { ok: false, message: 'This request is no longer pending.' } as const;
      if (!confirmed) {
        await tx.chatTurn.update({ where: { id, userId }, data: { status: 'cancelled' } });
        return { ok: true, id: '' } as const;
      }
      const change = changeSchema.parse(turn.proposal);
      if (change.kind !== 'checkout') return { ok: false, message: 'Please send a new request.' } as const;
      const updated = await applyChange(tx, userId, change, 'Assistant');
      await tx.chatTurn.update({
        where: { id, userId },
        data: { status: 'confirmed', petIds: [updated.id] },
      });
      return { ok: true, id: updated.id } as const;
    }, transactionOptions);
    if (result.ok && confirmed) revalidatePath('/app/dashboard');
    return result;
  } catch (error) {
    return { ok: false, message: changeFailure(error) };
  }
}
