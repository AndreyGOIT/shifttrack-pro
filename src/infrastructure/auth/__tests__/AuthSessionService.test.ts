import { describe, expect, it, vi } from 'vitest';
import { AuthSessionService, SESSION_TTL_SECONDS } from '../AuthSessionService';

describe('AuthSessionService', () => {
  const now = new Date('2026-10-19T10:00:00.000Z');

  it('stores only a hash of the generated token and returns its expiry', async () => {
    const create = vi.fn().mockResolvedValue({});
    const service = new AuthSessionService(
      { authSession: { create } } as never,
      () => now,
      () => 'raw-session-token',
    );

    const result = await service.create('user-1');

    expect(result).toEqual({
      token: 'raw-session-token',
      expiresAt: new Date(now.getTime() + SESSION_TTL_SECONDS * 1000),
    });
    expect(create).toHaveBeenCalledWith({
      data: {
        userId: 'user-1',
        tokenHash:
          'e6c276c51996dfa4b71f39f34f5f1a5a8f116e29eb538fab6403dd689631c622',
        expiresAt: result.expiresAt,
      },
    });
  });

  it('returns the user for a valid token', async () => {
    const findUnique = vi.fn().mockResolvedValue({
      id: 'session-1',
      expiresAt: new Date(now.getTime() + 1000),
      user: { id: 'user-1', organizationId: 'organization-1' },
    });
    const service = new AuthSessionService(
      { authSession: { findUnique } } as never,
      () => now,
    );

    await expect(service.findUser('token')).resolves.toEqual({
      id: 'user-1',
      organizationId: 'organization-1',
    });
  });

  it('deletes expired sessions and returns no user', async () => {
    const deleteMany = vi.fn().mockResolvedValue({ count: 1 });
    const service = new AuthSessionService(
      {
        authSession: {
          findUnique: vi.fn().mockResolvedValue({
            id: 'session-1',
            expiresAt: now,
            user: { id: 'user-1', organizationId: 'organization-1' },
          }),
          deleteMany,
        },
      } as never,
      () => now,
    );

    await expect(service.findUser('expired-token')).resolves.toBeNull();
    expect(deleteMany).toHaveBeenCalledWith({ where: { id: 'session-1' } });
  });

  it('revokes a session using the token hash', async () => {
    const deleteMany = vi.fn().mockResolvedValue({ count: 1 });
    const service = new AuthSessionService({
      authSession: { deleteMany },
    } as never);

    await service.revoke('raw-session-token');

    expect(deleteMany).toHaveBeenCalledWith({
      where: {
        tokenHash:
          'e6c276c51996dfa4b71f39f34f5f1a5a8f116e29eb538fab6403dd689631c622',
      },
    });
  });
});
