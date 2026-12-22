BEGIN;

-- AlterTable
ALTER TABLE "Pet" ADD COLUMN     "revision" INTEGER NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "Visit" (
    "id" TEXT NOT NULL,
    "petId" TEXT NOT NULL,
    "checkedInAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "checkedOutAt" TIMESTAMP(3),
    "imported" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "Visit_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Activity" (
    "id" TEXT NOT NULL,
    "petId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "source" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "note" TEXT,

    CONSTRAINT "Activity_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ChatTurn" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "prompt" TEXT NOT NULL,
    "answer" TEXT NOT NULL,
    "petIds" TEXT[],
    "proposal" JSONB,
    "status" TEXT NOT NULL DEFAULT 'answered',

    CONSTRAINT "ChatTurn_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Visit_petId_checkedInAt_idx" ON "Visit"("petId", "checkedInAt");

-- CreateIndex
CREATE INDEX "Activity_petId_createdAt_idx" ON "Activity"("petId", "createdAt");

-- CreateIndex
CREATE INDEX "ChatTurn_userId_createdAt_idx" ON "ChatTurn"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "Pet_userId_idx" ON "Pet"("userId");

-- AddForeignKey
ALTER TABLE "Visit" ADD CONSTRAINT "Visit_petId_fkey" FOREIGN KEY ("petId") REFERENCES "Pet"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Activity" ADD CONSTRAINT "Activity_petId_fkey" FOREIGN KEY ("petId") REFERENCES "Pet"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ChatTurn" ADD CONSTRAINT "ChatTurn_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE UNIQUE INDEX "Visit_one_open" ON "Visit" ("petId") WHERE "checkedOutAt" IS NULL;
ALTER TABLE "Visit" ADD CONSTRAINT "Visit_times" CHECK ("checkedOutAt" >= "checkedInAt");

-- The old roster only stored active guests. Preserve their original dates and notes.
INSERT INTO "Visit" ("id", "petId", "checkedInAt", "imported")
SELECT 'initial-' || "id", "id", "createdAt", true FROM "Pet";

INSERT INTO "Activity" ("id", "petId", "createdAt", "source", "description", "note")
SELECT 'initial-' || "id", "id", "updatedAt", 'Import', 'Imported active profile', "notes" FROM "Pet";
COMMIT;
