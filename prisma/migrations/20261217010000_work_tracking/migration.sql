-- AlterTable
ALTER TABLE "Task" ADD COLUMN     "activeSince" TIMESTAMP(3),
ADD COLUMN     "pauseCount" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "pausedAt" TIMESTAMP(3),
ADD COLUMN     "startedAt" TIMESTAMP(3),
ADD COLUMN     "workSeconds" INTEGER NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "TaskTimeEntry" (
    "id" TEXT NOT NULL,
    "taskId" TEXT NOT NULL,
    "userId" TEXT,
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "endedAt" TIMESTAMP(3),
    "seconds" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "TaskTimeEntry_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "TaskTimeEntry_taskId_idx" ON "TaskTimeEntry"("taskId");

-- CreateIndex
CREATE INDEX "TaskTimeEntry_userId_startedAt_idx" ON "TaskTimeEntry"("userId", "startedAt");

-- AddForeignKey
ALTER TABLE "TaskTimeEntry" ADD CONSTRAINT "TaskTimeEntry_taskId_fkey" FOREIGN KEY ("taskId") REFERENCES "Task"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TaskTimeEntry" ADD CONSTRAINT "TaskTimeEntry_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- Tasks already in progress when this ships start their timer now.
UPDATE "Task" SET "startedAt" = CURRENT_TIMESTAMP, "activeSince" = CURRENT_TIMESTAMP
WHERE "statusCategory" = 'IN_PROGRESS' AND "type" <> 'EPIC';

INSERT INTO "TaskTimeEntry" ("id", "taskId", "userId", "startedAt")
SELECT 'bf' || md5(random()::text || "id"), "id", "assigneeId", CURRENT_TIMESTAMP
FROM "Task" WHERE "activeSince" IS NOT NULL;
