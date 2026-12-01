import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

// Unit tests of the client (Vitest + Testing Library). The browser is simulated by jsdom and the
// API is replaced by a fake fetch: no server and no database are needed.
export default defineConfig({
  plugins: [react()],
  test: { environment: 'jsdom', include: ['src/**/*.test.{ts,tsx}'], setupFiles: ['src/test-setup.ts'] },
});
