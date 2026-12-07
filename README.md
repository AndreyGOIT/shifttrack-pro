# ShiftTrack Pro

Full-stack work time, overtime and payroll tracking system built with Next.js, Node.js, PostgreSQL and Prisma.

## Overview

ShiftTrack Pro is a production-style workforce management application designed to handle:

- work shift tracking
- overtime calculation
- break management
- payroll-related calculations
- approval workflows

The project is inspired by real industrial work environments and focuses on realistic business logic rather than simplified demo functionality.

## Tech Stack

### Frontend

- Next.js
- React
- TypeScript
- Tailwind CSS

### Backend

- Node.js
- Next.js API Routes
- Prisma ORM

### Database

- PostgreSQL

### Validation & Utilities

- Zod
- React Hook Form
- date-fns

## Architecture

The project follows a layered architecture approach:

- Domain layer
- Application layer
- Infrastructure layer
- Interface/API layer

Main focus:

- clean architecture
- business logic separation
- realistic payroll calculations
- scalable project structure

## Planned Features

- Shift templates
- Manager review and approval workflows
- Night shift support
- Organization-level user management
- Extended collective-agreement payroll rules
- Reporting dashboard

## Project Status

The current local MVP supports login for an existing user, creating a work log,
and viewing that user's latest 100 work logs. Work time is calculated using the
current base rounding, break, and overtime rules. The interface defaults to
Finnish and offers Swedish, English, and Russian; each user's selection is saved
in the browser.

## Run the Local MVP

1. Install dependencies with `npm ci`.
2. Copy `.env.example` to `.env` and set a private demo password of at least 12
   characters. If `.env` already exists, preserve its `DATABASE_URL` when adding
   the demo account variables.
3. Start PostgreSQL with `docker compose up -d postgres`.
4. Apply migrations with `npx prisma migrate deploy`.
5. Create or update the demo account with `npm run db:seed-demo`.
6. Start the app with `npm run dev`, then open `http://localhost:3000`.

The demo account is configured only for local testing. Do not commit `.env` or
use the demo seed as a production account-management flow.

## Author

Andy Erokhin
