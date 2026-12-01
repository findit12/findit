import { cleanup } from '@testing-library/react';
import { afterEach } from 'vitest';

// Testing Library only cleans the page after each test by itself when Vitest globals are on.
// They are off here, so the cleaning is requested explicitly.
afterEach(() => {
  cleanup();
});
