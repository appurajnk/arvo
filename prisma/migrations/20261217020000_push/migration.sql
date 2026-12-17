-- AlterTable
ALTER TABLE "User" ADD COLUMN     "ntfyTopic" TEXT,
ADD COLUMN     "pushEnabled" BOOLEAN NOT NULL DEFAULT true;

-- CreateIndex
CREATE UNIQUE INDEX "User_ntfyTopic_key" ON "User"("ntfyTopic");

