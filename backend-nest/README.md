# Heartland Homes — Backend API

REST API for the Heartland Homes vacation rental platform. Built with NestJS, TypeScript, Prisma, and PostgreSQL.

## Tech Stack

| Category | Technology |
|----------|-----------|
| Framework | NestJS 11, TypeScript (strict mode) |
| Database | PostgreSQL + Prisma ORM |
| Auth | JWT access token + session in an `HttpOnly` cookie |
| Payments | Stripe Checkout |
| Validation | class-validator + class-transformer |
| Docs | Swagger (auto-generated) |
| Security | Helmet, CORS, ThrottlerGuard, bcrypt |
| Linter | Biome (strict config) |
| Tests | Jest (unit tests, and API tests on a real PostgreSQL database) |

## Getting Started

### Prerequisites
- Node.js 22
- PostgreSQL 15+
- npm v9+

### Setup

```bash
cd backend-nest
npm install
cp .env.example .env   # edit with your credentials
npx prisma migrate dev
npm run dev
```

API: http://localhost:3000
Swagger: http://localhost:3000/api/docs

## Scripts

| Command | Description |
|---------|-------------|
| `npm run dev` | Start dev server (watch mode) |
| `npm run build` | Production build |
| `npm run start:prod` | Start production server |
| `npm run type-check` | TypeScript check |
| `npm run biome:check` | Lint check |
| `npm run check` | type-check + biome:check |
| `npm run test` | Run unit tests |
| `npm run test:e2e` | Run API tests; first start their database: `docker compose up -d --wait db-test` |
| `npm run test:cov` | Test coverage |

## Project Structure

```
src/
├── auth/           Login, register, sessions, guards
├── users/          User CRUD, roles management
├── accommodations/ CRUD, search, filters, pagination
├── bookings/       CRUD, price calculation
├── payments/       Stripe integration, webhooks
├── limits/         Limits of requests per visitor
├── prisma/         Prisma service
├── common/         Shared DTOs, filters, interceptors, decorators
├── config/         Environment validation
├── app.module.ts   Root module
└── main.ts         Bootstrap + global setup
```

## Environment Variables

See `.env.example` for required variables. The API does not start with a wrong one and names it in the log: `JWT_SECRET` needs at least 32 characters, `JWT_EXPIRATION` a unit (`1h`), the two Stripe keys go together or not at all, `FRONTEND_URL` is a list of addresses without a slash at the end.

`DATABASE_URL_UNPOOLED` is optional: the direct database address, needed when `DATABASE_URL` goes through a connection pooler. When it is set, every Prisma command (migrate, reset, studio) uses it. The app and the seed always use `DATABASE_URL`.

`VISITOR_PROXY_SECRET` is optional and only for the hosting: one value for this API and for the site (`frontend/middleware.ts`). With it the API knows the address of each visitor of the site; without it visitors behind one address of the hosting share their limits.

## License

MIT
