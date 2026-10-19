import { CreateWorkLogInput } from '../dto/CreateWorkLogInput';
import { CreateWorkLogOutput } from '../dto/CreateWorkLogOutput';
import { WorkLogRepository } from '../repositories/WorkLogRepository';
import { WorkLog } from '../../domain/entities/WorkLog';
import { PayrollCalculationEngine } from '../../domain/services/PayrollCalculationEngine';

export class CreateWorkLogUseCase {
  constructor(
    private readonly workLogRepository: WorkLogRepository,
    private readonly payrollCalculationEngine: PayrollCalculationEngine,
  ) {}

  async execute(input: CreateWorkLogInput): Promise<CreateWorkLogOutput> {
    const workLog = new WorkLog(input);
    workLog.recalculate(this.payrollCalculationEngine);

    const workedMinutes = workLog.getWorkedDuration()?.toMinutes();
    if (workedMinutes === undefined) {
      throw new Error('Work log calculation did not produce a duration.');
    }

    await this.workLogRepository.save(workLog);

    return {
      id: input.id,
      employeeId: input.employeeId,
      organizationId: input.organizationId,
      shiftDate: input.shiftDate,
      status: workLog.getStatus(),
      workedMinutes,
    };
  }
}
