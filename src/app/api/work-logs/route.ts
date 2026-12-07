import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { NextRequest, NextResponse } from 'next/server';
import { getAuthenticatedUser, SESSION_COOKIE_NAME } from '../../../lib/auth';
import { prisma } from '../../../lib/prisma';
import { CreateWorkLogUseCase } from '../../../application/use-cases/CreateWorkLogUseCase';
import { PayrollCalculationEngine } from '../../../domain/services/PayrollCalculationEngine';
import { PrismaWorkLogRepository } from '../../../infrastructure/persistence/PrismaWorkLogRepository';

const createWorkLogSchema = z
  .object({
    shiftDate: z.coerce.date(),
    plannedStartTime: z.coerce.date(),
    plannedEndTime: z.coerce.date(),
    actualStartTime: z.coerce.date().optional(),
    actualEndTime: z.coerce.date().optional(),
  })
  .refine(
    (input) => Boolean(input.actualStartTime) === Boolean(input.actualEndTime),
    {
      message: 'Provide both actual times or omit both.',
      path: ['actualEndTime'],
    },
  );

export async function GET(request: NextRequest) {
  const sessionToken = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  const user = sessionToken ? await getAuthenticatedUser(sessionToken) : null;
  if (!user) {
    return NextResponse.json(
      { error: 'Authentication required.' },
      { status: 401 },
    );
  }

  const workLogs = await prisma.workLog.findMany({
    where: { userId: user.id, organizationId: user.organizationId },
    orderBy: [{ workDate: 'desc' }, { createdAt: 'desc' }],
    take: 100,
    select: {
      id: true,
      workDate: true,
      plannedStartTime: true,
      plannedEndTime: true,
      actualStartTime: true,
      actualEndTime: true,
      status: true,
      workSummary: {
        select: {
          regularMinutes: true,
          overtimeMinutes: true,
          doubleOvertimeMinutes: true,
        },
      },
    },
  });

  return NextResponse.json({
    workLogs: workLogs.map(({ workSummary, ...workLog }) => ({
      ...workLog,
      workedMinutes: workSummary
        ? workSummary.regularMinutes +
          workSummary.overtimeMinutes +
          workSummary.doubleOvertimeMinutes
        : null,
    })),
  });
}

export async function POST(request: NextRequest) {
  const sessionToken = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  const user = sessionToken ? await getAuthenticatedUser(sessionToken) : null;
  if (!user) {
    return NextResponse.json(
      { error: 'Authentication required.' },
      { status: 401 },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: 'Invalid request body.' },
      { status: 400 },
    );
  }

  const parsed = createWorkLogSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid work log data.', details: parsed.error.flatten() },
      { status: 400 },
    );
  }

  const effectiveStart =
    parsed.data.actualStartTime ?? parsed.data.plannedStartTime;
  const effectiveEnd = parsed.data.actualEndTime ?? parsed.data.plannedEndTime;
  if (effectiveEnd <= effectiveStart) {
    return NextResponse.json(
      { error: 'The shift end time must be after its start time.' },
      { status: 422 },
    );
  }

  const useCase = new CreateWorkLogUseCase(
    new PrismaWorkLogRepository(),
    new PayrollCalculationEngine(),
  );

  try {
    const result = await useCase.execute({
      id: randomUUID(),
      employeeId: user.id,
      organizationId: user.organizationId,
      ...parsed.data,
    });

    return NextResponse.json(result, { status: 201 });
  } catch {
    return NextResponse.json(
      { error: 'Work log could not be saved.' },
      { status: 500 },
    );
  }
}
