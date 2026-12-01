import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import type { Announcement } from '../types/announcement';
import AnnouncementCard from './AnnouncementCard';

// A complete announcement; each test changes only what it checks.
const base = {
  id: 7,
  type: 'found',
  status: 'Available',
  title: 'Black backpack',
  category: { id: 1, name: 'Bags and cases' },
  objectType: { id: 2, name: 'Backpack' },
  description: 'A black backpack.',
  brand: null,
  color: null,
  photos: ['/uploads/bag.jpg'],
  eventDate: '2026-10-10',
  place: { id: 3, name: 'Library' },
  placeDetails: null,
  currentLocation: null,
  authorId: 1,
  createdAt: '2026-10-10T10:00:00.000Z',
  expiresAt: '2027-01-08T10:00:00.000Z',
} as unknown as Announcement;

function show(announcement: Announcement) {
  render(
    <MemoryRouter>
      <ul>
        <AnnouncementCard announcement={announcement} />
      </ul>
    </MemoryRouter>,
  );
}

describe('AnnouncementCard', () => {
  it('shows the title, the category, the place and the date as day/month/year', () => {
    show(base);

    expect(screen.getByRole('heading', { name: 'Black backpack' })).toBeTruthy();
    expect(screen.getByText('Bags and cases · Backpack')).toBeTruthy();
    expect(screen.getByText('Library')).toBeTruthy();
    expect(screen.getByText('10/10/2026')).toBeTruthy();
  });

  it('links to the detail page of the announcement', () => {
    show(base);

    expect(screen.getByRole('link').getAttribute('href')).toBe('/announcements/7');
  });

  it('shows the first photo with the title as its text', () => {
    show(base);

    const photo = screen.getByRole('img', { name: 'Black backpack' });
    expect(photo.getAttribute('src')).toMatch(/\/uploads\/bag\.jpg$/);
  });

  it('shows "No photo" when the announcement has no photo', () => {
    show({ ...base, photos: [] });

    expect(screen.getByText('No photo')).toBeTruthy();
    expect(screen.queryByRole('img')).toBeNull();
  });

  it('shows the badge "Found" or "Lost" according to the type', () => {
    show(base);
    expect(screen.getByText('Found')).toBeTruthy();
  });

  it('shows the badge "Lost" for a lost object', () => {
    show({ ...base, type: 'lost' });
    expect(screen.getByText('Lost')).toBeTruthy();
  });
});
