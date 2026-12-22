import 'server-only';

import { headers } from 'next/headers';

import prisma from '../prisma';
import {
  AssistantUnavailable,
  capReached,
  messageHold,
  sessionCap,
  sessionHours,
  visitorKeys,
} from './budget';

export function currentVisitor(userId: string) {
  const secret = process.env.AUTH_SECRET || process.env.NEXTAUTH_SECRET;
  if (!secret) throw new Error('AUTH_SECRET is required to count assistant usage.');
  const list = headers();
  return visitorKeys(userId, list.get('x-forwarded-for'), list.get('x-real-ip'), secret);
}

// Each statement checks and adds in one step. If either the account or the address is over the cap, both roll back.
export async function holdBudget(keys: string[]) {
  await prisma.$transaction(async (tx) => {
    for (const id of [...keys].sort()) {
      const held = await tx.$executeRaw`
        INSERT INTO "AssistantUsage" AS u ("id", "spent", "startedAt")
        VALUES (${id}, ${messageHold}::int, NOW() AT TIME ZONE 'UTC')
        ON CONFLICT ("id") DO UPDATE SET
          "spent" = CASE WHEN u."startedAt" <= EXCLUDED."startedAt" - make_interval(hours => ${sessionHours}::int)
            THEN EXCLUDED."spent" ELSE u."spent" + EXCLUDED."spent" END,
          "startedAt" = CASE WHEN u."startedAt" <= EXCLUDED."startedAt" - make_interval(hours => ${sessionHours}::int)
            THEN EXCLUDED."startedAt" ELSE u."startedAt" END
        WHERE u."startedAt" <= EXCLUDED."startedAt" - make_interval(hours => ${sessionHours}::int)
          OR u."spent" + EXCLUDED."spent" <= ${sessionCap}::int`;
      if (!held) throw new AssistantUnavailable(capReached);
    }
  });
}

// Replace the hold with the real cost. Expired rows are removed, so hashed addresses are not kept.
export async function settleBudget(keys: string[], cost: number) {
  for (const id of [...keys].sort()) {
    await prisma.$executeRaw`
      UPDATE "AssistantUsage" SET "spent" = GREATEST(0, "spent" + ${cost - messageHold}::int) WHERE "id" = ${id}`;
  }
  await prisma.$executeRaw`
    DELETE FROM "AssistantUsage"
    WHERE "startedAt" <= (NOW() AT TIME ZONE 'UTC') - make_interval(hours => ${sessionHours}::int)`;
}
