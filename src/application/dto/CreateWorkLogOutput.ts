import { WorkLogStatus } from '../../domain/entities/WorkLog';

export interface CreateWorkLogOutput {
  id: string;
  employeeId: string;
  organizationId: string;
  shiftDate: Date;
  status: WorkLogStatus;
  workedMinutes: number;
}
