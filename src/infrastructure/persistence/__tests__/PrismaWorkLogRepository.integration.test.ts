import { PrismaClient } from '@prisma/client';
import { afterAll, describe, expect, it } from 'vitest';
import { WorkLog } from '../../../domain/entities/WorkLog';
import { PayrollCalculationEngine } from '../../../domain/services/PayrollCalculationEngine';
import { PrismaWorkLogRepository } from '../PrismaWorkLogRepository';

const databaseUrl = process.env.SHIFTTRACK_TEST_DATABASE_URL;
const describeWithDatabase = databaseUrl ? describe : describe.skip;
const client = databaseUrl
  ? new PrismaClient({ datasources: { db: { url: databaseUrl } } })
  : undefined;

describeWithDatabase('PrismaWorkLogRepository integration', () => {
  afterAll(async () => {
    await client?.$disconnect();
  });

  it('persists a work log and its calculated summary in PostgreSQL', async () => {
    const organizationId = `integration-org-${crypto.randomUUID()}`;
    const employeeId = `integration-user-${crypto.randomUUID()}`;
    const workLogId = `integration-log-${crypto.randomUUID()}`;
    const email = `${employeeId}@example.test`;
    const db = client!;

    try {
      await db.organization.create({
        data: {
          id: organizationId,
          name: 'ShiftTrack integration test',
          users: {
            create: {
              id: employeeId,
              email,
              passwordHash: 'integration-test-only',
              firstName: 'Integration',
              lastName: 'Test',
            },
          },
        },
      });

      const workLog = new WorkLog({
        id: workLogId,
        employeeId,
        organizationId,
        shiftDate: new Date('2026-07-01T00:00:00.000Z'),
        plannedStartTime: new Date('2026-07-01T07:00:00.000Z'),
        plannedEndTime: new Date('2026-07-01T15:30:00.000Z'),
        actualStartTime: new Date('2026-07-01T07:15:00.000Z'),
        actualEndTime: new Date('2026-07-01T16:00:00.000Z'),
      });
      workLog.recalculate(new PayrollCalculationEngine());

      await new PrismaWorkLogRepository(db).save(workLog);

      const saved = await db.workLog.findUnique({
        where: { id: workLogId },
        include: { workSummary: true },
      });

      expect(saved).toMatchObject({
        id: workLogId,
        organizationId,
        userId: employeeId,
        plannedStartTime: new Date('2026-07-01T07:00:00.000Z'),
        plannedEndTime: new Date('2026-07-01T15:30:00.000Z'),
        actualStartTime: new Date('2026-07-01T07:15:00.000Z'),
        actualEndTime: new Date('2026-07-01T16:00:00.000Z'),
        workSummary: {
          regularMinutes: 480,
          overtimeMinutes: 15,
          doubleOvertimeMinutes: 0,
          unpaidBreakMinutes: 30,
        },
      });
    } finally {
      await db.workLog.deleteMany({ where: { id: workLogId } });
      await db.user.deleteMany({ where: { id: employeeId } });
      await db.organization.deleteMany({ where: { id: organizationId } });
    }
  });
});
