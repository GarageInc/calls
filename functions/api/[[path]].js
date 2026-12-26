import { loadIceServers } from '../iceServers.js';
import { handleVisitNotify } from '../visitNotify.js';

function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8' },
  });
}

export async function onRequest(context) {
  const url = new URL(context.request.url);
  if (url.pathname === '/api/health' && context.request.method === 'GET') {
    return json({ ok: true });
  }
  if (url.pathname === '/api/ice' && context.request.method === 'GET') {
    const ice = await loadIceServers(context.env || {});
    return json({ ok: true, iceServers: ice.iceServers, cloudflare: ice.cloudflare });
  }
  if (url.pathname === '/api/visit' && context.request.method === 'POST') {
    return handleVisitNotify(context.request, context.env || {}, 'calls');
  }
  return json({ ok: false }, 404);
}
