# Heartland Homes

Short-term accommodation booking platform (Airbnb-like). Search, book, and pay for apartments, hotels, and vacation homes across Ukraine.

## Demo

[Live Demo](https://heartland-homes.vercel.app) | [NestJS API](https://heartland-homes-api.onrender.com) | [Spring Boot API](https://accommodation-booking-service.azurewebsites.net)

> **Note:** NestJS backend is hosted on Render free tier — first request may take up to 5 minutes to wake up.
> Spring Boot backend was hosted on Azure (free tier expired) — currently inactive.

### Test Credentials

| Role | Email | Password |
|------|-------|----------|
| Customer | john.doe@booking.com | password123 |
| Admin | admin@booking.com | password123 |

The sign-in page also has the buttons “Try as guest” and “Try as manager”: they open these accounts with one click. The demo manager can approve practice listings and change practice bookings, which come back with the first one-click sign-in of each day. The same sign-in deletes the listings that visitors added in the demo accounts, unless they are approved or have bookings. Everything else in the demo is protected.

Stripe test card: `4242 4242 4242 4242`, any future expiry, any CVC.

## Screenshots

![Home page — light theme](docs/screenshots/home-light.png)

<details>
<summary>More screenshots (20+)</summary>

### Customer Pages

| Page | Screenshot |
|------|-----------|
| Home (logged in) | ![Home logged](docs/screenshots/home-logged.png) |
| Accommodations + Map (dark) | ![Accommodations dark](docs/screenshots/accommodations-dark.png) |
| Accommodation Details | ![Details](docs/screenshots/details.png) |
| Details (dark) | ![Details dark](docs/screenshots/details-dark.png) |
| Booking Form | ![Booking](docs/screenshots/booking-form.png) |
| My Bookings | ![Bookings](docs/screenshots/my-bookings.png) |

### Payments (Stripe Integration)

| Page | Screenshot |
|------|-----------|
| My Payments | ![Payments](docs/screenshots/my-payments.png) |
| Payment Checkout | ![Payment](docs/screenshots/payment.png) |
| Stripe Checkout | ![Stripe](docs/screenshots/stripe-checkout.png) |
| Payment Issue | ![Cancel](docs/screenshots/payment-cancel.png) |

### Auth & Profile

| Page | Screenshot |
|------|-----------|
| Login | ![Login](docs/screenshots/login.png) |
| Register | ![Register](docs/screenshots/register.png) |
| Profile | ![Profile](docs/screenshots/profile.png) |

### Other Pages

| Page | Screenshot |
|------|-----------|
| Contact Us (light) | ![Support](docs/screenshots/support.png) |
| Contact Us (dark) | ![Support dark](docs/screenshots/support-dark.png) |
| Create Accommodation | ![Create](docs/screenshots/create-accommodation.png) |

### Admin Panel

| Page | Screenshot |
|------|-----------|
| Listings to review | ![Admin](docs/screenshots/admin-dashboard.png) |
| Bookings Management | ![Admin bookings](docs/screenshots/admin-bookings.png) |
| Users Management | ![Admin users](docs/screenshots/admin-users.png) |

</details>

## Tech Stack

**Frontend:** React 19, TypeScript (strict), Vite, Redux Toolkit, React Hook Form + Zod, SCSS, i18next (EN/UA), Leaflet maps

**Backend (NestJS):** NestJS 11, TypeScript, Prisma v7, PostgreSQL, JWT + RBAC, Stripe Checkout + Webhooks, Helmet, ThrottlerGuard

**Backend (Spring Boot):** Java 17, Spring Boot 3, Spring Security + JWT, Stripe API, PostgreSQL, Docker

**Testing:** Vitest (frontend), Jest (NestJS backend: unit tests, and API tests on a real PostgreSQL database)

**CI/CD:** GitHub Actions checks every pull request to `main` and every push to `main`:
- both apps: types, lint, tests with coverage, build, `npm audit`
- NestJS backend: migrations and API tests on an empty PostgreSQL database
- the whole git history: search for secrets (Gitleaks)

After green checks on `main`, CI asks Render to deploy the NestJS API. Vercel deploys the frontend.

> **Team project** (2 developers): Frontend + NestJS backend — [Oksana Pokhvalenko](https://github.com/Opokhvalenko), Spring Boot backend — [Yaroslav Pryshchepa](https://github.com/yaroslav-pryshchepa). The project started with Spring Boot on Azure, later NestJS was added as an alternative backend with Prisma, Swagger, sessions in a cookie and Stripe webhooks.

## Features

### For Customers
- Search accommodations by city, type, and price range
- Interactive map with markers (Leaflet + OpenStreetMap)
- Booking with automatic price calculation (nights x daily rate)
- Stripe Checkout payments
- Booking management (view, cancel)
- Payment history

### For Managers (Admin)
- Admin panel with CRUD for accommodations, bookings, users, payments
- Status management (booking confirmation, accommodation approval)
- Role-based access control (Customer / Manager)

### UX / Technical
- Full i18n support (English / Ukrainian) — 8 namespace files
- Dark / Light theme with CSS custom properties
- Responsive design (desktop + mobile)
- Lazy loading for all pages
- Form validation (React Hook Form + Zod)
- TypeScript strict mode — zero `any`, zero implicit any
- Biome + Stylelint in CI

## Architecture

```
heartland-homes/
├── frontend/              # React 19 + Vite + TypeScript
│   ├── src/
│   │   ├── components/        # Reusable UI components
│   │   ├── pages/             # Route-level pages
│   │   ├── store/             # Redux Toolkit slices
│   │   ├── styles/            # SCSS modules (BEM-like)
│   │   ├── i18n/              # EN/UA translations
│   │   ├── validation/        # Zod schemas
│   │   └── utils/             # Helpers
│   └── ...
├── backend-nest/          # NestJS 11 + Prisma + PostgreSQL
│   ├── src/
│   │   ├── auth/              # Sign-in, sessions, guards
│   │   ├── users/             # User CRUD + roles
│   │   ├── accommodations/    # CRUD + search + status
│   │   ├── bookings/          # CRUD + overlap check
│   │   └── payments/          # Stripe Checkout + Webhooks
│   └── ...
├── backend/               # Spring Boot 3 + Java 17 (Yaroslav Pryshchepa)
│   └── ...
└── docker-compose.yml     # Full stack setup
```

## Getting Started

### Prerequisites
- Node.js 22, PostgreSQL 15+, Stripe account (test mode)
- Java 17+ (for Spring Boot backend)

### Quick Start (NestJS)

```bash
# Clone
git clone https://github.com/teamprojectmate/heartland-homes.git
cd heartland-homes

# Frontend
cd frontend
npm install
npm run dev                # http://localhost:5173

# NestJS Backend (in another terminal)
cd backend-nest
cp .env.example .env       # fill in DB + Stripe keys
npm install
npx prisma generate
npx prisma migrate dev
npx nest start             # http://localhost:3000
```

### Quick Start (Spring Boot)

```bash
# Spring Boot Backend
cd backend
./mvnw spring-boot:run     # http://localhost:8080
```

### Docker Compose (full stack)
```bash
docker compose up --build
# Frontend: http://localhost:5173
# Backend:  http://localhost:3000
```

This starts PostgreSQL, the NestJS API and the frontend. The API creates the tables itself, and the database starts empty. Stripe keys are not set here.

## Environment Variables

### Frontend

None. The page asks for the API on its own address, `/api`, and Vite (development), nginx (Docker) or Vercel passes the request on to the NestJS API.

### NestJS Backend (`backend-nest/.env`)
```env
DATABASE_URL="postgresql://user:password@localhost:5432/heartland_homes"
JWT_SECRET="your-jwt-secret-key-min-32-chars"
JWT_EXPIRATION="1h"
STRIPE_SECRET_KEY="sk_test_..."
STRIPE_WEBHOOK_SECRET="whsec_..."
PORT=3000
FRONTEND_URL="http://localhost:5173"
```

`DATABASE_URL_UNPOOLED` is optional: the direct database address, needed only when `DATABASE_URL` goes through a connection pooler, as on Render with Neon. When it is set, every Prisma command uses it instead of `DATABASE_URL`, so do not set it locally.

### Spring Boot Backend (`backend/.env`)
```env
SPRING_DATASOURCE_URL=jdbc:postgresql://localhost:5432/booking
SPRING_DATASOURCE_USERNAME=postgres
SPRING_DATASOURCE_PASSWORD=postgres
STRIPE_SECRET_KEY=stripe_secret_key_placeholder
CORS_ALLOWED_ORIGINS=http://localhost:5173
JWT_SECRET=your-secret
```

## API Endpoints (30 total — NestJS)

| Module | Endpoints |
|--------|-----------|
| Auth | `POST /auth/registration`, `POST /auth/login`, `POST /auth/demo`, `POST /auth/refresh`, `POST /auth/logout` |
| Users | `GET/PUT /users/me`, `GET /users`, `PUT /users/:id/role`, `DELETE /users/:id` |
| Accommodations | `GET/POST /accommodations`, `GET/PUT/DELETE /accommodations/:id`, `GET /accommodations/search`, `GET /accommodations/me`, `GET /accommodations/:id/booked-dates`, `PATCH /accommodations/:id/status` |
| Bookings | `GET/POST /bookings`, `GET/PUT/DELETE /bookings/:id`, `GET /bookings/my` |
| Payments | `POST /payments`, `GET /payments`, `POST /payments/check`, `POST /payments/webhook` |
| Health | `GET /health` |

## Testing

```bash
# Frontend
cd frontend && npm run test:run

# NestJS Backend, unit tests
cd backend-nest && npm test

# NestJS Backend, API tests on a real database (needs Docker)
docker compose up -d --wait db-test
cd backend-nest && npm run test:e2e

# Spring Boot Backend
cd backend && ./mvnw test
```

Run each command from the root of the repository. The API tests use their own database on port 5434 and refuse to start on a database that is not local or whose name does not end in `_test`. To stop it: `docker compose rm -sf db-test`.

## Troubleshooting

- **Every request fails:** the NestJS API has to run on port 3000, the site passes `/api` to it
- **CORS (Spring Boot):** check `CORS_ALLOWED_ORIGINS`
- **Stripe:** verify API keys and webhook secret
- **JWT expired:** token lifetime is 1h by default; `POST /auth/refresh` gives a new one while the session cookie is alive, 7 days (NestJS)
- **DB:** check PostgreSQL connection string
- **Render cold start:** first request may take up to 5 minutes on free tier — please wait

## License

MIT
