import { beforeEach, describe, expect, it, vi } from 'vitest';
import { collectVisitInfo, reportVisit, resetVisitReport } from './visitReport';

const fetchMock = vi.fn();

beforeEach(() => {
  resetVisitReport();
  fetchMock.mockReset();
  fetchMock.mockResolvedValue(new Response(JSON.stringify({ ok: true }), { status: 200 }));
  vi.stubGlobal('fetch', fetchMock);
});

describe('отчёт о заходе', () => {
  it('собирает браузер, экран и язык', () => {
    const info = collectVisitInfo();
    expect(info.userAgent).toBeTruthy();
    expect(info.language).toBeTruthy();
    expect(info.screen).toMatch(/x/);
    expect(info.visitorKey.length).toBeGreaterThan(7);
  });

  it('один заход шлёт одну карточку', async () => {
    reportVisit();
    reportVisit();
    await Promise.resolve();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0]?.[0]).toBe('/api/visit');
    const payload = JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body));
    expect(payload.userAgent).toBeTruthy();
    expect(payload.returning).toBe(false);
  });
});
