import { afterEach, describe, expect, it, vi } from 'vitest';
import { apiRequest, photoUrl, type ApiError } from './api';

// The real network is replaced by a fake fetch that returns a prepared answer.
function fakeFetch(status: number, body: unknown) {
  const fetchMock = vi.fn().mockResolvedValue({
    ok: status >= 200 && status < 300,
    status,
    json: () => Promise.resolve(body),
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('apiRequest', () => {
  it('sends a GET with the JSON header and the token, and returns the answer', async () => {
    // Arrange
    const fetchMock = fakeFetch(200, { role: 'student' });

    // Act
    const answer = await apiRequest('/auth/me', { token: 'abc' });

    // Assert
    expect(answer).toEqual({ role: 'student' });
    const [url, init] = fetchMock.mock.calls[0];
    expect(String(url)).toMatch(/\/auth\/me$/);
    expect(init.method).toBe('GET');
    expect(init.headers['Content-Type']).toBe('application/json');
    expect(init.headers.Authorization).toBe('Bearer abc');
  });

  it('sends a JSON body as text', async () => {
    const fetchMock = fakeFetch(201, { id: 1 });

    await apiRequest('/auth/login', { method: 'POST', body: { email: 'a@school.test', password: 'Password123' } });

    const [, init] = fetchMock.mock.calls[0];
    expect(init.method).toBe('POST');
    expect(JSON.parse(init.body)).toEqual({ email: 'a@school.test', password: 'Password123' });
    expect(init.headers.Authorization).toBeUndefined();
  });

  it('lets the browser write the Content-Type of a form with files', async () => {
    const fetchMock = fakeFetch(201, { id: 1 });
    const form = new FormData();
    form.append('title', 'Black bag');

    await apiRequest('/announcements', { method: 'POST', body: form, token: 'abc' });

    const [, init] = fetchMock.mock.calls[0];
    expect(init.body).toBe(form);
    expect(init.headers['Content-Type']).toBeUndefined();
  });

  it('returns an empty object for a 204 answer (deletion)', async () => {
    fakeFetch(204, undefined);

    expect(await apiRequest('/announcements/1', { method: 'DELETE', token: 'abc' })).toEqual({});
  });

  it('throws an error with the server message and the HTTP status', async () => {
    fakeFetch(403, { error: 'You can only edit your own announcements.' });

    const error = (await apiRequest('/announcements/1', { method: 'PUT' }).catch((e: ApiError) => e)) as ApiError;

    expect(error.message).toBe('You can only edit your own announcements.');
    expect(error.status).toBe(403);
  });

  it('keeps the "unverified" flag of a refused sign-in', async () => {
    fakeFetch(401, { error: 'Please verify your account before signing in.', unverified: true });

    const error = (await apiRequest('/auth/login', { method: 'POST', body: {} }).catch((e: ApiError) => e)) as ApiError;

    expect(error.unverified).toBe(true);
  });
});

describe('photoUrl', () => {
  it('builds the address of a photo from the server address, without /api', () => {
    expect(photoUrl('/uploads/abc.jpg')).toMatch(/^https?:\/\/[^/]+\/uploads\/abc\.jpg$/);
  });
});
