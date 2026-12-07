import { readFileSync } from 'node:fs';
import { PrismaClient } from '@prisma/client';
import { hash } from 'bcryptjs';

try {
  const contents = readFileSync(new URL('../.env', import.meta.url), 'utf8');
  for (const line of contents.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;

    const separator = trimmed.indexOf('=');
    if (separator < 1) continue;

    const key = trimmed.slice(0, separator).trim();
    let value = trimmed.slice(separator + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (!process.env[key]) process.env[key] = value;
  }
} catch {
  // Environment variables may be provided by the shell instead of a local .env file.
}

const prisma = new PrismaClient();

async function main() {
  if (!process.env.DATABASE_URL) {
    throw new Error(
      'DATABASE_URL is missing. Copy it from .env.example into .env before seeding.',
    );
  }

  const email = process.env.DEMO_USER_EMAIL?.trim().toLowerCase();
  const password = process.env.DEMO_USER_PASSWORD;
  const organizationId = process.env.DEMO_USER_ORGANIZATION_ID;

  if (!email || !password || !organizationId) {
    throw new Error(
      'Set DEMO_USER_EMAIL, DEMO_USER_PASSWORD, and DEMO_USER_ORGANIZATION_ID in .env.',
    );
  }
  if (password.length < 12) {
    throw new Error('DEMO_USER_PASSWORD must contain at least 12 characters.');
  }

  const firstName = process.env.DEMO_USER_FIRST_NAME ?? 'Demo';
  const lastName = process.env.DEMO_USER_LAST_NAME ?? 'Employee';
  const passwordHash = await hash(password, 12);

  await prisma.organization.upsert({
    where: { id: organizationId },
    create: {
      id: organizationId,
      name: 'ShiftTrack Demo Organization',
    },
    update: {},
  });

  await prisma.user.upsert({
    where: { email },
    create: {
      email,
      passwordHash,
      firstName,
      lastName,
      organizationId,
    },
    update: {
      passwordHash,
      firstName,
      lastName,
      organizationId,
    },
  });

  console.info(`Demo account is ready for ${email}.`);
}

main()
  .catch((error) => {
    console.error('Could not create the demo account.', error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
