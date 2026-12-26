const recent = new Map();

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8' },
  });
}

function clip(value, max = 180) {
  return String(value ?? '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max);
}

function line(label, value) {
  const text = clip(value, 300);
  return text ? `${label}: ${text}` : '';
}

export function clientIp(request) {
  return (
    request.headers.get('cf-connecting-ip') ||
    request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    'local'
  );
}

export function pageKind(site, href) {
  let url;
  try {
    url = new URL(href, 'https://example.invalid');
  } catch {
    return 'неизвестная страница';
  }
  const path = url.pathname.replace(/\/+$/, '') || '/';
  if (site === 'cabinet') {
    if (path === '/admin' || path.startsWith('/admin/') || url.searchParams.get('admin') === '1') return 'админка';
    if (url.searchParams.get('room')) return 'ссылка занятия';
    if (url.searchParams.get('chat')) return 'ссылка чата';
    return 'главная';
  }
  if (url.searchParams.get('room')) return 'ссылка звонка';
  return 'главная';
}

export function safeHref(href) {
  try {
    const url = new URL(href, 'https://example.invalid');
    const keep = new URLSearchParams();
    if (url.searchParams.get('admin') === '1') keep.set('admin', '1');
    const query = keep.toString();
    return `${url.origin}${url.pathname}${query ? `?${query}` : ''}`;
  } catch {
    return '';
  }
}

function requestPlace(request) {
  const cf = request.cf && typeof request.cf === 'object' ? request.cf : {};
  return {
    ip: clientIp(request),
    country: clip(cf.country || request.headers.get('cf-ipcountry')),
    region: clip(cf.region || cf.regionCode),
    city: clip(cf.city),
    timezone: clip(cf.timezone),
    colo: clip(cf.colo),
    asn: clip(cf.asn),
    asOrg: clip(cf.asOrganization),
    ray: clip(request.headers.get('cf-ray')),
    uaHeader: clip(request.headers.get('user-agent'), 400),
    langHeader: clip(request.headers.get('accept-language'), 200),
    refererHeader: clip(request.headers.get('referer'), 300),
  };
}

function asList(value) {
  return Array.isArray(value) ? value.map((item) => clip(item, 40)).filter(Boolean).join(', ') : clip(value);
}

export function formatVisitAlert(input) {
  const siteTitle = input.site === 'calls' ? 'Звонки' : 'Мамин кабинет';
  const client = input.client && typeof input.client === 'object' ? input.client : {};
  const place = input.place || {};
  const connection = client.connection && typeof client.connection === 'object' ? client.connection : {};
  const lines = [
    `${siteTitle}: открыли сайт`,
    line('Заход', client.returning ? 'повторный' : 'первый'),
    line('Страница', pageKind(input.site, client.href || '')),
    line('Адрес', safeHref(client.href || '')),
    line('IP', place.ip),
    line('Страна', place.country),
    line('Регион', place.region),
    line('Город', place.city),
    line('Сеть', [place.asOrg, place.asn ? `AS${place.asn}` : ''].filter(Boolean).join(', ')),
    line('Точка Cloudflare', place.colo),
    line('Часовой пояс Cloudflare', place.timezone),
    line('CF-Ray', place.ray),
    line('Браузер', client.userAgent || place.uaHeader),
    line('Бренды', asList(client.uaBrands)),
    line('Мобильный', client.uaMobile === true ? 'да' : client.uaMobile === false ? 'нет' : ''),
    line('Платформа', client.uaPlatform || client.platform),
    line('Язык', client.language),
    line('Языки', asList(client.languages) || place.langHeader),
    line('Accept-Language', place.langHeader),
    line('Экран', client.screen),
    line('Доступный экран', client.avail),
    line('Окно', client.viewport),
    line('Плотность', client.pixelRatio),
    line('Цвет', client.colorDepth),
    line('Часовой пояс браузера', client.timezone),
    line('Смещение пояса', client.timezoneOffset),
    line('Местное время', client.localTime),
    line('Ядра', client.hardwareConcurrency),
    line('Память', client.deviceMemory ? `${client.deviceMemory} ГБ` : ''),
    line('Касания', client.maxTouchPoints),
    line('Cookie', client.cookieEnabled === true ? 'включены' : client.cookieEnabled === false ? 'выключены' : ''),
    line('Do Not Track', client.doNotTrack),
    line('Сеть браузера', [connection.effectiveType, connection.downlink ? `${connection.downlink} Мбит` : '', connection.rtt ? `${connection.rtt} мс` : '', connection.saveData ? 'экономия трафика' : ''].filter(Boolean).join(', ')),
    line('Откуда', client.referrer || place.refererHeader || 'прямой заход'),
    line('Метка браузера', client.visitorKey),
  ];
  return lines.filter(Boolean).join('\n').slice(0, 3500);
}

function notifyUrl(env) {
  const direct = String(env.NOTIFY_URL || '').trim();
  if (direct) return direct;
  const base = String(env.SUPABASE_URL || '').trim().replace(/\/+$/, '');
  return base ? `${base}/functions/v1/notify-telegram` : '';
}

function seenRecently(key, now = Date.now()) {
  const prev = recent.get(key);
  if (prev && now - prev < 15000) return true;
  recent.set(key, now);
  if (recent.size > 500) {
    for (const [item, at] of recent) {
      if (now - at > 60000) recent.delete(item);
    }
  }
  return false;
}

export function resetVisitNotify() {
  recent.clear();
}

export async function handleVisitNotify(request, env = {}, site = 'cabinet', fetchImpl = fetch) {
  if (request.method !== 'POST') return json({ ok: false }, 405);
  let body = {};
  try {
    body = await request.json();
  } catch {
    return json({ ok: false }, 400);
  }
  const client = body && typeof body === 'object' ? body : {};
  const place = requestPlace(request);
  const stamp = `${site}:${place.ip}:${clip(client.visitorKey, 64)}`;
  if (seenRecently(stamp)) return json({ ok: true, skipped: true });

  const secret = String(env.NOTIFY_SECRET || '').trim();
  const url = notifyUrl(env);
  if (!secret || !url) return json({ ok: true, skipped: true, reason: 'not-configured' });

  const text = formatVisitAlert({ site, client, place });
  try {
    const response = await fetchImpl(url, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-notify-secret': secret,
      },
      body: JSON.stringify({ text }),
    });
    return json({ ok: response.ok });
  } catch {
    return json({ ok: false }, 502);
  }
}
