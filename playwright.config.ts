import { defineConfig } from '@playwright/test';

// UI test (Playwright): the browser drives the real application (client + server + PostgreSQL).
// It needs its own database, like the integration tests. The database name must end with "_test".
//   $env:DATABASE_URL="postgresql://postgres:<password>@localhost:5432/findit_test"
//   npm run test:e2e
const databaseUrl = process.env.DATABASE_URL ?? '';
const databaseName = databaseUrl.split('/').pop()?.split('?')[0] ?? '';
if (!databaseName.endsWith('_test')) {
  throw new Error(
    `Refusing to run: DATABASE_URL must point to a database whose name ends with "_test" (got "${databaseName}").`,
  );
}

export default defineConfig({
  testDir: './e2e',
  timeout: 60_000,
  reporter: 'list',
  use: { baseURL: 'http://localhost:5173', trace: 'retain-on-failure' },
  webServer: [
    {
      // The API. It is never reused: if port 3000 is already taken (your own development server),
      // the test stops instead of writing into the wrong database.
      command: 'npm run start --prefix server',
      url: 'http://localhost:3000/api/reference-data',
      reuseExistingServer: false,
      timeout: 120_000,
      env: {
        DATABASE_URL: databaseUrl,
        JWT_SECRET: 'e2e-test-secret',
        SCHOOL_EMAIL_DOMAIN: 'school.test',
        CLIENT_URL: 'http://localhost:5173',
        PORT: '3000',
      },
    },
    {
      command: 'npm run dev --prefix client',
      url: 'http://localhost:5173',
      reuseExistingServer: true,
      timeout: 120_000,
    },
  ],
});
