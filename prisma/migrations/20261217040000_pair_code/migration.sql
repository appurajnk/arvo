-- AlterTable
ALTER TABLE "User" ADD COLUMN     "pairCodeHash" TEXT,
ADD COLUMN     "pairCodeExpiresAt" TIMESTAMP(3);

-- CreateIndex
CREATE UNIQUE INDEX "User_pairCodeHash_key" ON "User"("pairCodeHash");
