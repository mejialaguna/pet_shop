'use server';

import type { Prisma } from '@prisma/client';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';

import { PetResult } from '@/interfaces/Pet';
import { currentOwner } from '@/lib/actionsUtils';
import { runPaw } from '@/lib/assistant/agent';
import { AssistantUnavailable, report, unavailable } from '@/lib/assistant/budget';
import { historyTurns, lastPet } from '@/lib/assistant/history';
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

const newestFirst = [
  { createdAt: 'desc' },
  { id: 'desc' },
] satisfies Prisma.ChatTurnOrderByWithRelationInput[];
const pageSize = 30;
// A checkout waits this long for an answer. A chat opened later must ask again.
const checkoutExpires = 15 * 60 * 1000;
const expired = (turn: { status: string; createdAt: Date }) =>
  turn.status === 'pending' && Date.now() - turn.createdAt.getTime() > checkoutExpires;

const validId = (id?: string) => id === undefined || petIdSchema.safeParse(id).success;

// Messages from before chats existed have no session. Collect them in one chat, so they stay in the archive.
async function adoptOldMessages(userId: string) {
  const where = { userId, sessionId: null };
  const newest = await prisma.chatTurn.findFirst({ where, orderBy: newestFirst });
  if (!newest) return;
  await prisma.$transaction(async (tx) => {
    const { id } = await tx.chatSession.create({
      data: { userId, title: 'Earlier messages', updatedAt: newest.createdAt },
    });
    const { count } = await tx.chatTurn.updateMany({ where, data: { sessionId: id } });
    if (!count) await tx.chatSession.delete({ where: { id } });
  });
}

// The archive, newest first. petIds and the draft name let the list show which pet a chat was about.
export async function chats(before?: Date) {
  const userId = await currentOwner();
  await adoptOldMessages(userId);
  const found = await prisma.chatSession.findMany({
    where: { userId, ...(before ? { updatedAt: { lt: z.date().parse(before) } } : {}) },
    orderBy: { updatedAt: 'desc' },
    take: pageSize,
    select: {
      id: true,
      title: true,
      updatedAt: true,
      turns: {
        orderBy: newestFirst,
        take: 5,
        select: { petIds: true, status: true, proposal: true, createdAt: true },
      },
    },
  });
  return {
    chats: found.map(({ turns, ...chat }) => {
      const [last] = turns;
      const draft = last?.status === 'draft' ? (last.proposal as Draft) : undefined;
      return {
        ...chat,
        petId: turns.find((turn) => turn.petIds.length === 1)?.petIds[0],
        petName: draft?.name,
        unfinished: !!draft,
      };
    }),
    more: found.length === pageSize,
  };
}

// Without a session this opens the newest chat.
export async function conversation(sessionId?: string, before?: string) {
  const userId = await currentOwner();
  if (!validId(sessionId) || !validId(before)) throw new Error('Invalid chat');
  const model = useOpenAI ? modelLabel : null;
  if (!sessionId) await adoptOldMessages(userId);
  const session = await prisma.chatSession.findFirst({
    where: { userId, id: sessionId },
    orderBy: { updatedAt: 'desc' },
    select: { id: true },
  });
  if (!session) {
    if (sessionId) throw new Error('Chat not found');
    return { sessionId: null, entries: [], more: false, model };
  }
  const entries = await prisma.chatTurn.findMany({
    where: { userId, sessionId: session.id },
    select: { ...selection, proposal: true },
    take: pageSize,
    orderBy: newestFirst,
    ...(before ? { cursor: { id: before, userId }, skip: 1 } : {}),
  });
  return {
    sessionId: session.id,
    entries: entries.reverse().map(({ proposal, ...entry }) => {
      // Old versions also stored unconfirmed edits. Never offer those as a checkout.
      const checkout = changeSchema.safeParse(proposal).data?.kind === 'checkout';
      return entry.status === 'pending' && (!checkout || expired(entry))
        ? { ...entry, status: 'cancelled' }
        : entry;
    }),
    more: entries.length === pageSize,
    model,
  };
}

// Without a session the message starts a new chat.
export async function askPaw(input: string, zone: string, sessionId?: string, previousId?: string) {
  const userId = await currentOwner();
  if (!validId(sessionId)) return { error: 'Invalid chat.' };
  const prompt = z.string().trim().min(1).max(1200).parse(input);
  let timeZone = 'UTC';
  try {
    timeZone = new Intl.DateTimeFormat('en', { timeZone: z.string().max(80).parse(zone) }).resolvedOptions()
      .timeZone;
  } catch {
    /* Use UTC for unsupported time zones. */
  }
  const [turns, pets] = await Promise.all([
    sessionId
      ? prisma.chatTurn.findMany({ where: { userId, sessionId }, orderBy: newestFirst, take: historyTurns })
      : [],
    loadGuests(userId),
  ]);
  const last = turns.at(0);
  const history = turns.reverse().map((turn) => (expired(turn) ? { ...turn, status: 'cancelled' } : turn));
  const stale = 'This chat changed. Reopen Paw Assistant and try again.';
  if (last?.id !== previousId || (sessionId && !last)) return { error: stale };
  const persist = (reply: Reply) =>
    prisma.$transaction(async (tx) => {
      if (sessionId) {
        const latest = await tx.chatTurn.findFirst({
          where: { userId, sessionId },
          orderBy: newestFirst,
          select: { id: true, status: true },
        });
        if (latest?.id !== last?.id || latest?.status !== last?.status) return { error: stale };
      }
      if (last && (last.status === 'draft' || last.status === 'pending')) {
        await tx.chatTurn.update({
          where: { id: last.id, userId },
          data: { status: last.status === 'draft' ? 'answered' : 'cancelled' },
        });
      }
      const now = new Date();
      const chat = sessionId
        ? await tx.chatSession.update({ where: { id: sessionId, userId }, data: { updatedAt: now } })
        : await tx.chatSession.create({ data: { userId, title: prompt.slice(0, 80) } });
      const saved = { ...selection, sessionId: true } as const;
      const base = { userId, prompt, sessionId: chat.id };
      if (reply.status === 'save') {
        const change = changeSchema.parse(reply.change);
        if (change.kind === 'checkout') throw new Error('Checkout requires confirmation.');
        const { id } = await applyChange(tx, userId, change, 'Assistant');
        return tx.chatTurn.create({
          data: { ...base, answer: reply.answer, status: 'saved', petIds: [id] },
          select: saved,
        });
      }
      return tx.chatTurn.create({ data: { ...base, ...reply }, select: saved });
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
        lastPetId: lastPet(history),
        history,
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
      const asked = await tx.chatTurn.findFirst({ where: { id, userId }, select: { sessionId: true } });
      const turn = asked?.sessionId
        ? await tx.chatTurn.findFirst({ where: { userId, sessionId: asked.sessionId }, orderBy: newestFirst })
        : null;
      if (!turn || turn.id !== id || !(turn.status === 'pending' || (!confirmed && turn.status === 'draft')))
        return { ok: false, message: 'This request is no longer pending.' } as const;
      if (confirmed && expired(turn))
        return { ok: false, message: 'This checkout request is too old. Please ask again.' } as const;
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
