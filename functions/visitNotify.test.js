import { beforeEach, describe, expect, it, vi } from 'vitest';
import { formatVisitAlert, handleVisitNotify, resetVisitNotify, safeHref } from './visitNotify.js';

beforeEach(() => {
  resetVisitNotify();
});

describe('визит в бот', () => {
  it('в адресе не оставляет код звонка', () => {
    expect(safeHref('https://zvonki.pages.dev/?room=CallDesk-secret')).toBe('https://zvonki.pages.dev/');
  });

  it('собирает IP, браузер и страну', () => {
    const text = formatVisitAlert({
      site: 'calls',
      client: {
        returning: true,
        href: 'https://zvonki.pages.dev/?room=CallDesk-secret',
        userAgent: 'TestBrowser/1.0',
        language: 'ru-RU',
        visitorKey: 'visitor01',
      },
      place: { ip: '203.0.113.10', country: 'RU', city: 'Kazan', uaHeader: 'HeaderUA' },
    });
    expect(text).toContain('Звонки: открыли сайт');
    expect(text).toContain('Заход: повторный');
    expect(text).toContain('IP: 203.0.113.10');
    expect(text).toContain('Браузер: TestBrowser/1.0');
    expect(text).toContain('Страница: ссылка звонка');
    expect(text).not.toContain('CallDesk-secret');
  });

  it('шлёт карточку в notify-telegram', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(new Response(JSON.stringify({ ok: true }), { status: 200 }));
    const response = await handleVisitNotify(
      new Request('http://calls.local/api/visit', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'cf-connecting-ip': '203.0.113.10',
          'user-agent': 'HeaderUA',
        },
        body: JSON.stringify({ visitorKey: 'visitor01', userAgent: 'TestBrowser/1.0', href: 'https://zvonki.pages.dev/' }),
      }),
      { NOTIFY_SECRET: 'notify-secret', NOTIFY_URL: 'https://example.supabase.co/functions/v1/notify-telegram' },
      'calls',
      fetchImpl,
    );
    const body = await response.json();
    expect(body.ok).toBe(true);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    const sent = JSON.parse(String(fetchImpl.mock.calls[0]?.[1]?.body));
    expect(sent.text).toContain('Звонки: открыли сайт');
    expect(sent.text).toContain('IP: 203.0.113.10');
    expect(JSON.stringify(sent)).not.toContain('notify-secret');
  });

  it('без секрета сайт не ломает', async () => {
    const fetchImpl = vi.fn();
    const response = await handleVisitNotify(
      new Request('http://calls.local/api/visit', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ visitorKey: 'visitor01' }),
      }),
      {},
      'calls',
      fetchImpl,
    );
    const body = await response.json();
    expect(response.status).toBe(200);
    expect(body.skipped).toBe(true);
    expect(fetchImpl).not.toHaveBeenCalled();
  });
});
