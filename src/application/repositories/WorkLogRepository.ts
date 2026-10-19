import { WorkLog } from '../../domain/entities/WorkLog';

export interface WorkLogRepository {
  save(workLog: WorkLog): Promise<void>;
}
