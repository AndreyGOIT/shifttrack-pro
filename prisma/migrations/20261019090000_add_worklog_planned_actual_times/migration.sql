ALTER TABLE "WorkLog"
ADD COLUMN "organizationId" TEXT,
ADD COLUMN "plannedStartTime" TIMESTAMP(3),
ADD COLUMN "plannedEndTime" TIMESTAMP(3),
ADD COLUMN "actualStartTime" TIMESTAMP(3),
ADD COLUMN "actualEndTime" TIMESTAMP(3);

UPDATE "WorkLog" AS work_log
SET
  "organizationId" = app_user."organizationId",
  "plannedStartTime" = work_log."startedAt",
  "plannedEndTime" = work_log."endedAt"
FROM "User" AS app_user
WHERE app_user."id" = work_log."userId";

ALTER TABLE "WorkLog"
ALTER COLUMN "organizationId" SET NOT NULL,
ALTER COLUMN "plannedStartTime" SET NOT NULL,
ALTER COLUMN "plannedEndTime" SET NOT NULL;

ALTER TABLE "WorkLog"
ADD CONSTRAINT "WorkLog_organizationId_fkey"
FOREIGN KEY ("organizationId") REFERENCES "Organization"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE INDEX "WorkLog_organizationId_idx" ON "WorkLog"("organizationId");
