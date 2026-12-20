import { afterEach, describe, expect, it, vi } from 'vitest';
import { reportCrash } from './reportCrash';

afterEach(() => vi.unstubAllGlobals());

describe('reportCrash', () => {
  it('sends the crash with its page and component stack', () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 204 }));
    vi.stubGlobal('fetch', fetchMock);
    reportCrash(new Error('boom'), 'at SalonsPage');
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toMatch(/\/api\/v1\/client-errors$/);
    const body = JSON.parse(init.body);
    expect(body).toMatchObject({ app: 'admin', message: 'Error: boom', path: window.location.pathname });
    expect(body.stack).toContain('at SalonsPage');
  });

  it('never throws when the report itself fails', () => {
    vi.stubGlobal('fetch', () => { throw new Error('offline'); });
    expect(() => reportCrash(undefined)).not.toThrow();
  });
});
