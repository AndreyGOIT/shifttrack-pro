import { createHash, randomBytes } from 'node:crypto';
import { PrismaClient } from '@prisma/client';
import { prisma } from '../../lib/prisma';

export const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7;

export interface AuthenticatedUser {
  id: string;
  organizationId: string;
}

export interface CreatedSession {
  token: string;
  expiresAt: Date;
}

function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

export class AuthSessionService {
  constructor(
    private readonly client: Pick<PrismaClient, 'authSession'> = prisma,
    private readonly now: () => Date = () => new Date(),
    private readonly generateToken: () => string = () =>
      randomBytes(32).toString('base64url'),
  ) {}

  async create(userId: string): Promise<CreatedSession> {
    const token = this.generateToken();
    const expiresAt = new Date(
      this.now().getTime() + SESSION_TTL_SECONDS * 1000,
    );

    await this.client.authSession.create({
      data: {
        userId,
        tokenHash: hashToken(token),
        expiresAt,
      },
    });

    return { token, expiresAt };
  }

  async findUser(token: string): Promise<AuthenticatedUser | null> {
    const session = await this.client.authSession.findUnique({
      where: { tokenHash: hashToken(token) },
      include: { user: { select: { id: true, organizationId: true } } },
    });

    if (!session) return null;

    if (session.expiresAt <= this.now()) {
      await this.client.authSession.deleteMany({
        where: { id: session.id },
      });
      return null;
    }

    return session.user;
  }

  async revoke(token: string): Promise<void> {
    await this.client.authSession.deleteMany({
      where: { tokenHash: hashToken(token) },
    });
  }
}
