/**
 * Unit tests for blogStatus.
 *
 * This helper encodes the one piece of blog state that is derived rather than
 * stored: there is no `scheduled` status in the database, so "Scheduled" has to
 * be inferred from a published post whose published_at is still in the future.
 * Getting it wrong would show a post as live when the public API is hiding it.
 */
import { describe, it, expect, vi, afterEach } from 'vitest';
import { blogStatus } from './blogStatus';

const HOUR = 60 * 60 * 1000;

afterEach(() => {
  vi.useRealTimers();
});

describe('blogStatus', () => {
  it('labels a draft', () => {
    expect(blogStatus({ status: 'draft' })).toBe('draft');
  });

  it('labels an archived post', () => {
    expect(blogStatus({ status: 'archived', published_at: '2020-01-01T00:00:00Z' })).toBe('archived');
  });

  it('labels a published post with a past date as Live', () => {
    const past = new Date(Date.now() - HOUR).toISOString();
    expect(blogStatus({ status: 'published', published_at: past })).toBe('live');
  });

  it('labels a published post with a future date as Scheduled', () => {
    const future = new Date(Date.now() + HOUR).toISOString();
    expect(blogStatus({ status: 'published', published_at: future })).toBe('scheduled');
  });

  it('flips Scheduled to Live once the publish time passes', () => {
    const publishAt = '2026-08-20T12:00:00.000Z';

    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-08-20T11:59:00.000Z'));
    expect(blogStatus({ status: 'published', published_at: publishAt })).toBe('scheduled');

    vi.setSystemTime(new Date('2026-08-20T12:01:00.000Z'));
    expect(blogStatus({ status: 'published', published_at: publishAt })).toBe('live');
  });

  it('treats a published post with no date as Live', () => {
    expect(blogStatus({ status: 'published', published_at: null })).toBe('live');
  });

  it('defaults to Draft for a missing post', () => {
    expect(blogStatus(undefined)).toBe('draft');
  });
});
