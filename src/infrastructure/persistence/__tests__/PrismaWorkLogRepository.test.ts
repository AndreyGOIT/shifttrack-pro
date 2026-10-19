import { describe, expect, it, vi } from 'vitest';
import { PrismaWorkLogRepository } from '../PrismaWorkLogRepository';
import { WorkLog } from '../../../domain/entities/WorkLog';
import { PayrollCalculationEngine } from '../../../domain/services/PayrollCalculationEngine';

describe('PrismaWorkLogRepository', () => {
  it('persists planned and actual shift times and status', async () => {
    const upsert = vi.fn().mockResolvedValue({});
    const repository = new PrismaWorkLogRepository({
      workLog: { upsert },
    } as never);
    const workLog = new WorkLog({
      id: 'worklog-1',
      employeeId: 'employee-1',
      organizationId: 'organization-1',
      shiftDate: new Date('2026-07-01T00:00:00.000Z'),
      plannedStartTime: new Date('2026-07-01T07:00:00.000Z'),
      plannedEndTime: new Date('2026-07-01T15:30:00.000Z'),
      actualStartTime: new Date('2026-07-01T07:15:00.000Z'),
      actualEndTime: new Date('2026-07-01T16:00:00.000Z'),
    });
    workLog.recalculate(new PayrollCalculationEngine());

    await repository.save(workLog);

    expect(upsert).toHaveBeenCalledWith({
      where: { id: 'worklog-1' },
      create: {
        id: 'worklog-1',
        organizationId: 'organization-1',
        userId: 'employee-1',
        workDate: new Date('2026-07-01T00:00:00.000Z'),
        startedAt: new Date('2026-07-01T07:15:00.000Z'),
        endedAt: new Date('2026-07-01T16:00:00.000Z'),
        plannedStartTime: new Date('2026-07-01T07:00:00.000Z'),
        plannedEndTime: new Date('2026-07-01T15:30:00.000Z'),
        actualStartTime: new Date('2026-07-01T07:15:00.000Z'),
        actualEndTime: new Date('2026-07-01T16:00:00.000Z'),
        status: 'DRAFT',
        workSummary: {
          create: {
            regularMinutes: 480,
            overtimeMinutes: 15,
            doubleOvertimeMinutes: 0,
            nightMinutes: 0,
            unpaidBreakMinutes: 30,
          },
        },
      },
      update: {
        id: 'worklog-1',
        organizationId: 'organization-1',
        userId: 'employee-1',
        workDate: new Date('2026-07-01T00:00:00.000Z'),
        startedAt: new Date('2026-07-01T07:15:00.000Z'),
        endedAt: new Date('2026-07-01T16:00:00.000Z'),
        plannedStartTime: new Date('2026-07-01T07:00:00.000Z'),
        plannedEndTime: new Date('2026-07-01T15:30:00.000Z'),
        actualStartTime: new Date('2026-07-01T07:15:00.000Z'),
        actualEndTime: new Date('2026-07-01T16:00:00.000Z'),
        status: 'DRAFT',
        workSummary: {
          upsert: {
            create: {
              regularMinutes: 480,
              overtimeMinutes: 15,
              doubleOvertimeMinutes: 0,
              nightMinutes: 0,
              unpaidBreakMinutes: 30,
            },
            update: {
              regularMinutes: 480,
              overtimeMinutes: 15,
              doubleOvertimeMinutes: 0,
              nightMinutes: 0,
              unpaidBreakMinutes: 30,
            },
          },
        },
      },
    });
  });

  it('uses planned times for legacy effective-time columns when actual times are absent', async () => {
    const upsert = vi.fn().mockResolvedValue({});
    const repository = new PrismaWorkLogRepository({
      workLog: { upsert },
    } as never);
    const plannedStartTime = new Date('2026-07-01T07:00:00.000Z');
    const plannedEndTime = new Date('2026-07-01T15:30:00.000Z');
    const workLog = new WorkLog({
      id: 'worklog-2',
      employeeId: 'employee-1',
      organizationId: 'organization-1',
      shiftDate: new Date('2026-07-01T00:00:00.000Z'),
      plannedStartTime,
      plannedEndTime,
    });

    await repository.save(workLog);

    const args = upsert.mock.calls[0][0];
    expect(args.create.startedAt).toEqual(plannedStartTime);
    expect(args.create.endedAt).toEqual(plannedEndTime);
    expect(args.create.actualStartTime).toBeUndefined();
    expect(args.create.actualEndTime).toBeUndefined();
  });
});
