import { readLocal, writeLocal } from './storage';

const VISITOR_KEY = 'calls-visitor';
const SEEN_KEY = 'calls-visit-alert';
let sent = false;

type Brand = { brand?: string; version?: string };

function randomKey() {
  const bytes = new Uint8Array(12);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

export function visitorKey() {
  const existing = readLocal(VISITOR_KEY);
  if (existing && existing.length >= 8 && existing.length <= 64) return existing;
  const next = randomKey();
  if (writeLocal(VISITOR_KEY, next)) return next;
  return `guest-${Date.now()}`;
}

function brandsOf(nav: Navigator) {
  const data = (nav as Navigator & { userAgentData?: { brands?: Brand[]; mobile?: boolean; platform?: string } }).userAgentData;
  return {
    uaBrands: Array.isArray(data?.brands) ? data.brands.map((item) => [item.brand, item.version].filter(Boolean).join(' ')) : [],
    uaMobile: typeof data?.mobile === 'boolean' ? data.mobile : undefined,
    uaPlatform: data?.platform || '',
  };
}

function connectionOf(nav: Navigator) {
  const connection = (nav as Navigator & { connection?: { effectiveType?: string; downlink?: number; rtt?: number; saveData?: boolean } }).connection;
  if (!connection) return null;
  return {
    effectiveType: connection.effectiveType || '',
    downlink: connection.downlink,
    rtt: connection.rtt,
    saveData: Boolean(connection.saveData),
  };
}

export function collectVisitInfo() {
  const returning = Boolean(readLocal(SEEN_KEY));
  const brands = brandsOf(navigator);
  return {
    visitorKey: visitorKey(),
    returning,
    href: window.location.href,
    referrer: document.referrer,
    userAgent: navigator.userAgent,
    language: navigator.language,
    languages: [...(navigator.languages || [])],
    platform: navigator.platform,
    cookieEnabled: navigator.cookieEnabled,
    doNotTrack: navigator.doNotTrack || '',
    hardwareConcurrency: navigator.hardwareConcurrency,
    deviceMemory: (navigator as Navigator & { deviceMemory?: number }).deviceMemory,
    maxTouchPoints: navigator.maxTouchPoints,
    screen: `${window.screen.width}x${window.screen.height}`,
    avail: `${window.screen.availWidth}x${window.screen.availHeight}`,
    colorDepth: window.screen.colorDepth,
    pixelRatio: window.devicePixelRatio,
    viewport: `${window.innerWidth}x${window.innerHeight}`,
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    timezoneOffset: new Date().getTimezoneOffset(),
    localTime: new Date().toString(),
    connection: connectionOf(navigator),
    ...brands,
  };
}

export function resetVisitReport() {
  sent = false;
}

export function reportVisit() {
  if (sent) return;
  sent = true;
  const payload = collectVisitInfo();
  if (!readLocal(SEEN_KEY)) writeLocal(SEEN_KEY, payload.visitorKey);
  void fetch('/api/visit', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(payload),
    keepalive: true,
  }).catch(() => undefined);
}
