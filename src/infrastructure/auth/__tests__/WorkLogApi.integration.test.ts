import { hash } from 'bcryptjs';
import { NextRequest } from 'next/server';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { POST as login } from '../../../app/api/auth/login/route';
import { POST as logout } from '../../../app/api/auth/logout/route';
import {
  GET as getWorkLogs,
  POST as createWorkLog,
} from '../../../app/api/work-logs/route';
import { prisma } from '../../../lib/prisma';
import { SESSION_COOKIE_NAME } from '../../../lib/auth';

const databaseUrl = process.env.SHIFTTRACK_TEST_DATABASE_URL;
const describeWithDatabase = databaseUrl ? describe : describe.skip;

describeWithDatabase('authenticated WorkLog API integration', () => {
  beforeAll(() => {
    if (databaseUrl) process.env.DATABASE_URL = databaseUrl;
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('logs in, creates a work log for the session user, and logs out', async () => {
    const organizationId = `api-integration-org-${crypto.randomUUID()}`;
    const employeeId = `api-integration-user-${crypto.randomUUID()}`;
    const email = `${employeeId}@example.test`;
    const password = 'Test-password-123!';
    const passwordHash = await hash(password, 4);

    try {
      await prisma.organization.create({
        data: {
          id: organizationId,
          name: 'WorkLog API integration test',
          users: {
            create: {
              id: employeeId,
              email,
              passwordHash,
              firstName: 'API',
              lastName: 'Test',
            },
          },
        },
      });

      const unauthenticatedResponse = await createWorkLog(
        new NextRequest('http://localhost/api/work-logs', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            shiftDate: '2026-10-19T00:00:00.000Z',
            plannedStartTime: '2026-10-19T07:00:00.000Z',
            plannedEndTime: '2026-10-19T15:30:00.000Z',
          }),
        }),
      );
      expect(unauthenticatedResponse.status).toBe(401);

      const rejectedLogin = await login(
        new NextRequest('http://localhost/api/auth/login', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ email, password: 'incorrect-password' }),
        }),
      );
      expect(rejectedLogin.status).toBe(401);

      const loginResponse = await login(
        new NextRequest('http://localhost/api/auth/login', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ email, password }),
        }),
      );
      expect(loginResponse.status).toBe(200);
      const token = loginResponse.cookies.get(SESSION_COOKIE_NAME)?.value;
      expect(token).toBeTruthy();

      const createResponse = await createWorkLog(
        new NextRequest('http://localhost/api/work-logs', {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            cookie: `${SESSION_COOKIE_NAME}=${token}`,
          },
          body: JSON.stringify({
            employeeId: 'attacker-controlled-id',
            organizationId: 'attacker-controlled-organization',
            shiftDate: '2026-10-19T00:00:00.000Z',
            plannedStartTime: '2026-10-19T07:00:00.000Z',
            plannedEndTime: '2026-10-19T15:30:00.000Z',
            actualStartTime: '2026-10-19T07:15:00.000Z',
            actualEndTime: '2026-10-19T16:00:00.000Z',
          }),
        }),
      );
      expect(createResponse.status).toBe(201);
      const output = await createResponse.json();

      const saved = await prisma.workLog.findUnique({
        where: { id: output.id },
        include: { workSummary: true },
      });
      expect(saved).toMatchObject({
        userId: employeeId,
        organizationId,
        workSummary: {
          regularMinutes: 480,
          overtimeMinutes: 15,
          unpaidBreakMinutes: 30,
        },
      });

      const listResponse = await getWorkLogs(
        new NextRequest('http://localhost/api/work-logs', {
          headers: { cookie: `${SESSION_COOKIE_NAME}=${token}` },
        }),
      );
      expect(listResponse.status).toBe(200);
      const listed = await listResponse.json();
      expect(listed.workLogs).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ id: output.id, workedMinutes: 495 }),
        ]),
      );

      const logoutResponse = await logout(
        new NextRequest('http://localhost/api/auth/logout', {
          method: 'POST',
          headers: { cookie: `${SESSION_COOKIE_NAME}=${token}` },
        }),
      );
      expect(logoutResponse.status).toBe(200);

      const revokedTokenResponse = await createWorkLog(
        new NextRequest('http://localhost/api/work-logs', {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            cookie: `${SESSION_COOKIE_NAME}=${token}`,
          },
          body: JSON.stringify({
            shiftDate: '2026-10-19T00:00:00.000Z',
            plannedStartTime: '2026-10-19T07:00:00.000Z',
            plannedEndTime: '2026-10-19T15:30:00.000Z',
          }),
        }),
      );
      expect(revokedTokenResponse.status).toBe(401);

      await prisma.workLog.delete({ where: { id: output.id } });
    } finally {
      await prisma.workLog.deleteMany({ where: { userId: employeeId } });
      await prisma.authSession.deleteMany({ where: { userId: employeeId } });
      await prisma.user.deleteMany({ where: { id: employeeId } });
      await prisma.organization.deleteMany({ where: { id: organizationId } });
    }
  });
});
