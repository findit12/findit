import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '../auth/AuthContext';
import RequireAuth from './RequireAuth';

// The profile request made by AuthProvider is answered by a fake fetch.
beforeEach(() => {
  vi.stubGlobal(
    'fetch',
    vi.fn().mockResolvedValue({ ok: true, status: 200, json: () => Promise.resolve({ role: 'student' }) }),
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
});

function showPrivatePage() {
  render(
    <AuthProvider>
      <MemoryRouter initialEntries={['/account']}>
        <Routes>
          <Route path="/login" element={<p>Sign-in page</p>} />
          <Route
            path="/account"
            element={
              <RequireAuth>
                <p>My private account</p>
              </RequireAuth>
            }
          />
        </Routes>
      </MemoryRouter>
    </AuthProvider>,
  );
}

describe('RequireAuth', () => {
  it('sends a visitor without a token to the sign-in page', () => {
    showPrivatePage();

    expect(screen.getByText('Sign-in page')).toBeTruthy();
    expect(screen.queryByText('My private account')).toBeNull();
  });

  it('shows the page to a signed-in user', () => {
    localStorage.setItem('findit-token', 'a.b.c');

    showPrivatePage();

    expect(screen.getByText('My private account')).toBeTruthy();
    expect(screen.queryByText('Sign-in page')).toBeNull();
  });
});
