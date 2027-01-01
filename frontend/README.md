# Heartland Homes — Frontend

Short-term vacation rental platform (similar to Airbnb). Built with React 19, TypeScript, Redux Toolkit, and Vite.

## Features

- **Authentication:** Email/password, JWT-based session, role-based access (Customer/Manager)
- **Accommodations:** Search with filters (city, type, price), interactive map (Leaflet), gallery
- **Bookings:** Create, view, cancel bookings with date validation and price calculation
- **Payments:** Stripe Checkout integration with payment status tracking
- **Admin Panel:** Manage accommodations, bookings, users, payments (Manager role)
- **Dark/Light Theme:** CSS custom properties with WCAG AA contrast
- **i18n:** English and Ukrainian translations

## Tech Stack

| Category | Technology |
|----------|-----------|
| Framework | React 19, TypeScript 5.9 (strict mode) |
| Build | Vite 7 |
| State | Redux Toolkit (typed hooks) |
| Forms | React Hook Form + Zod validation |
| Styling | SCSS with CSS custom properties |
| Maps | Leaflet + React Leaflet |
| Payments | Stripe |
| Auth | JWT |
| i18n | i18next (EN/UA) |
| Linter | Biome (strict: noExplicitAny, noDoubleEquals, a11y rules) |
| Tests | Vitest; the Cypress tests are out of date and do not run in CI |

## Getting Started

### Prerequisites
- Node.js 22
- npm v9+

### Setup

```bash
cd frontend
npm install
```

### API Address

The page asks for the API on its own address, `/api`; there are no environment variables. `/api` is passed to the back end without the prefix:

| Where | Settings | Back end |
|-------|----------|----------|
| Development | `vite.config.js` | `http://localhost:3000` |
| Docker Compose | `nginx.conf` | `backend:3000` |
| Production | `vercel.json` | Render |

The security headers of the site are in `vercel.json` and, the same, in `nginx.headers.conf`. After a change of the script in `index.html` the tests name its new hash.

### Development

```bash
npm run dev
```

Open http://localhost:5173

### Build

```bash
npm run build
```

Output: `dist/`

## Scripts

| Command | Description |
|---------|-------------|
| `npm run dev` | Start dev server (Vite) |
| `npm run build` | Production build |
| `npm run type-check` | TypeScript check |
| `npm run biome:check` | Lint (errors only) |
| `npm run biome:fix` | Lint + autofix |
| `npm run test` | Run tests (watch) |
| `npm run test:run` | Run tests once |
| `npm run test:coverage` | Run tests once with a coverage report |
| `npm run check` | type-check + biome:check |

## Project Structure

```
src/
├── api/            Typed API services (Promise<T>, Axios interceptors)
├── components/     Reusable UI (maps, lists, booking, listing form, skeletons)
├── hooks/          Custom hooks (useListPage, useQuestion)
├── pages/          Route pages by feature (Auth, Admin, User, Info)
├── routes/         AppRoutes (lazy-loaded with React.lazy)
├── store/          Redux Toolkit (5 slices, typed RootState/AppDispatch)
├── styles/         SCSS (CSS custom properties, z-index scale, theme)
├── types/          Centralized TypeScript types
├── utils/          Pure functions (dateCalc, decimalInput)
├── validation/     Zod schemas for forms
└── i18n/           Translations (locales/en, locales/uk)
```

## Quality Gates

| When | What runs |
|------|-----------|
| `git commit` | lint-staged (biome + stylelint fix) + type-check, in `frontend/` and `backend-nest/` |
| `git push` | type-check + biome:check + build in both, plus back end tests |
| PR and `main` (GitHub) | CI, both apps: type-check, lint, tests with coverage, build, `npm audit`; API tests on a real database; search for secrets |

The git hooks check both apps, so run `npm install` in `frontend/` and in `backend-nest/`.

## Test Credentials

| Role | Email | Password |
|------|-------|----------|
| Admin | `admin@booking.com` | `password123` |
| User | `john.doe@booking.com` | `password123` |

## License

MIT
