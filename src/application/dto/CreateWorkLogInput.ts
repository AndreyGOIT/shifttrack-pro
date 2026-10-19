export interface CreateWorkLogInput {
  id: string;
  employeeId: string;
  organizationId: string;
  shiftDate: Date;
  plannedStartTime: Date;
  plannedEndTime: Date;
  actualStartTime?: Date;
  actualEndTime?: Date;
}
