import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { NextRequest, NextResponse } from 'next/server';
import { getAuthenticatedUser, SESSION_COOKIE_NAME } from '../../../lib/auth';
import { CreateWorkLogUseCase } from '../../../application/use-cases/CreateWorkLogUseCase';
import { PayrollCalculationEngine } from '../../../domain/services/PayrollCalculationEngine';
import { PrismaWorkLogRepository } from '../../../infrastructure/persistence/PrismaWorkLogRepository';

const createWorkLogSchema = z.object({
  shiftDate: z.coerce.date(),
  plannedStartTime: z.coerce.date(),
  plannedEndTime: z.coerce.date(),
  actualStartTime: z.coerce.date().optional(),
  actualEndTime: z.coerce.date().optional(),
});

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
