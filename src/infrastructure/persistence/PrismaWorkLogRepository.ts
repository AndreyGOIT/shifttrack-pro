import { Prisma, PrismaClient } from '@prisma/client';
import { WorkLog } from '../../domain/entities/WorkLog';
import { WorkLogRepository } from '../../application/repositories/WorkLogRepository';
import { prisma } from '../../lib/prisma';

export class PrismaWorkLogRepository implements WorkLogRepository {
  constructor(
    private readonly client: Pick<PrismaClient, 'workLog'> = prisma,
  ) {}

  async save(workLog: WorkLog): Promise<void> {
    const snapshot = workLog.toSnapshot();
    const startedAt = snapshot.actualStartTime ?? snapshot.plannedStartTime;
    const endedAt = snapshot.actualEndTime ?? snapshot.plannedEndTime;
    const calculation = workLog.getCalculationResult();

    const data: Prisma.WorkLogUncheckedCreateInput = {
      id: snapshot.id,
      organizationId: snapshot.organizationId,
      userId: snapshot.employeeId,
      workDate: snapshot.shiftDate,
      startedAt,
      endedAt,
      plannedStartTime: snapshot.plannedStartTime,
      plannedEndTime: snapshot.plannedEndTime,
      actualStartTime: snapshot.actualStartTime,
      actualEndTime: snapshot.actualEndTime,
      status: snapshot.status,
    };

    const summary = calculation
      ? {
          regularMinutes: calculation.overtime.regularMinutes,
          overtimeMinutes: calculation.overtime.overtime50Minutes,
          doubleOvertimeMinutes: calculation.overtime.overtime100Minutes,
          nightMinutes: 0,
          unpaidBreakMinutes:
            calculation.totalMinutes - calculation.workedMinutes,
        }
      : undefined;

    await this.client.workLog.upsert({
      where: { id: snapshot.id },
      create: {
        ...data,
        ...(summary ? { workSummary: { create: summary } } : {}),
      },
      update: {
        ...data,
        ...(summary
          ? { workSummary: { upsert: { create: summary, update: summary } } }
          : {}),
      },
    });
  }
}
