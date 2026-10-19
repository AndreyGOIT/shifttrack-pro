import { describe, expect, it, vi } from 'vitest';
import { CreateWorkLogUseCase } from '../CreateWorkLogUseCase';
import { WorkLog } from '../../../domain/entities/WorkLog';
import { PayrollCalculationEngine } from '../../../domain/services/PayrollCalculationEngine';
import { WorkLogRepository } from '../../repositories/WorkLogRepository';

function createInput() {
  return {
    id: 'worklog-1',
    employeeId: 'employee-1',
    organizationId: 'organization-1',
    shiftDate: new Date('2026-07-01T00:00:00.000Z'),
    plannedStartTime: new Date('2026-07-01T07:00:00.000Z'),
    plannedEndTime: new Date('2026-07-01T15:30:00.000Z'),
  };
}

function createRepository() {
  return {
    save: vi.fn<WorkLogRepository['save']>().mockResolvedValue(undefined),
  } satisfies WorkLogRepository & { save: ReturnType<typeof vi.fn> };
}

describe('CreateWorkLogUseCase', () => {
  it('calculates, saves, and returns a draft work log', async () => {
    const repository = createRepository();
    const useCase = new CreateWorkLogUseCase(
      repository,
      new PayrollCalculationEngine(),
    );
    const input = createInput();

    const result = await useCase.execute(input);

    expect(repository.save).toHaveBeenCalledOnce();
    const savedWorkLog = repository.save.mock.calls[0][0];
    expect(savedWorkLog).toBeInstanceOf(WorkLog);
    expect(savedWorkLog.getWorkedDuration()?.toMinutes()).toBe(480);
    expect(result).toEqual({
      id: input.id,
      employeeId: input.employeeId,
      organizationId: input.organizationId,
      shiftDate: input.shiftDate,
      status: 'DRAFT',
      workedMinutes: 480,
    });
  });

  it('uses actual times when provided', async () => {
    const repository = createRepository();
    const useCase = new CreateWorkLogUseCase(
      repository,
      new PayrollCalculationEngine(),
    );

    const result = await useCase.execute({
      ...createInput(),
      actualStartTime: new Date('2026-07-01T07:15:00.000Z'),
      actualEndTime: new Date('2026-07-01T16:00:00.000Z'),
    });

    expect(result.workedMinutes).toBe(495);
  });

  it('does not save the work log when recalculation fails', async () => {
    const repository = createRepository();
    const useCase = new CreateWorkLogUseCase(
      repository,
      new PayrollCalculationEngine(),
    );

    await expect(
      useCase.execute({
        ...createInput(),
        actualStartTime: new Date('2026-07-01T16:00:00.000Z'),
        actualEndTime: new Date('2026-07-01T07:00:00.000Z'),
      }),
    ).rejects.toThrow();

    expect(repository.save).not.toHaveBeenCalled();
  });

  it('propagates repository failures', async () => {
    const repository = createRepository();
    repository.save.mockRejectedValue(new Error('Storage unavailable'));
    const useCase = new CreateWorkLogUseCase(
      repository,
      new PayrollCalculationEngine(),
    );

    await expect(useCase.execute(createInput())).rejects.toThrow(
      'Storage unavailable',
    );
  });
});
