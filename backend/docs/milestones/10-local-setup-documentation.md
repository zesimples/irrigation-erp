# Milestone 10 — Local Setup Documentation

## Prerequisites
- Node.js >= 20
- npm >= 10
- PostgreSQL >= 14

## 1) Start PostgreSQL (option A: Docker)
```bash
docker compose up -d
```

## 2) Configure environment
```bash
cp .env.example .env
# edit DATABASE_URL if needed
```

## 3) Install dependencies
```bash
npm install
```

## 4) Generate Prisma client + migrate
```bash
npm run prisma:generate
npm run prisma:migrate
```

## 5) Seed realistic baseline data
```bash
npm run prisma:seed
```

## 6) Run API locally
```bash
npm run start:dev
```

## 7) Open API docs
- `http://localhost:3000/api/docs`

## Authentication Model
- Authenticate via `POST /auth/login` with seeded email + password.
- Use `Authorization: Bearer <accessToken>` for protected endpoints.
- Refresh tokens via `POST /auth/refresh`; revoke on `POST /auth/logout`.
- RBAC guard enforces permissions from the authenticated subject context.

## Test Commands
```bash
npm run test
npm run test:unit
npm run test:integration
```

## Suggested local validation sequence
1. Create quotation as Sales user
2. Convert to order
3. Reserve stock as Inventory user
4. Create + assign installation work order as Field Coordinator
5. Complete installation
6. Complete maintenance and validate history
