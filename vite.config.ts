import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { defineConfig, loadEnv, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { loadIceServers } from './functions/iceServers.js';
import { handleVisitNotify } from './functions/visitNotify.js';

function loadLocalEnvFile(name: string) {
  try {
    const text = readFileSync(resolve(process.cwd(), name), 'utf8');
    const next: Record<string, string> = {};
    for (const line of text.split('\n')) {
      if (!line.trim() || line.trim().startsWith('#')) continue;
      const split = line.indexOf('=');
      if (split < 1) continue;
      next[line.slice(0, split).trim()] = line.slice(split + 1).trim();
    }
    return next;
  } catch {
    return {};
  }
}

async function writeNodeResponse(res: import('http').ServerResponse, response: Response) {
  res.statusCode = response.status;
  response.headers.forEach((value, key) => {
    res.setHeader(key, value);
  });
  res.end(Buffer.from(await response.arrayBuffer()));
}

function iceApiPlugin(env: Record<string, string>): Plugin {
  const handle = async (req: import('http').IncomingMessage, res: import('http').ServerResponse, next: () => void) => {
    if (!req.url?.startsWith('/api/')) {
      next();
      return;
    }
    const url = new URL(req.url, 'http://127.0.0.1');
    if (url.pathname === '/api/health') {
      await writeNodeResponse(res, new Response(JSON.stringify({ ok: true }), { headers: { 'content-type': 'application/json' } }));
      return;
    }
    if (url.pathname === '/api/ice') {
      const ice = await loadIceServers(env);
      await writeNodeResponse(
        res,
        new Response(JSON.stringify({ ok: true, iceServers: ice.iceServers, cloudflare: ice.cloudflare }), {
          headers: { 'content-type': 'application/json' },
        }),
      );
      return;
    }
    if (url.pathname === '/api/visit') {
      const chunks: Buffer[] = [];
      for await (const chunk of req) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
      const headers = new Headers();
      for (const [key, value] of Object.entries(req.headers)) {
        if (!value || key === 'host' || key === 'connection') continue;
        if (Array.isArray(value)) value.forEach((item) => headers.append(key, item));
        else headers.set(key, value);
      }
      const request = new Request(`http://127.0.0.1${req.url}`, {
        method: req.method,
        headers,
        body: req.method === 'GET' || req.method === 'HEAD' ? undefined : Buffer.concat(chunks),
      });
      await writeNodeResponse(res, await handleVisitNotify(request, env, 'calls'));
      return;
    }
    res.statusCode = 404;
    res.end('not found');
  };

  return {
    name: 'calls-api',
    configureServer(server) {
      server.middlewares.use(handle);
    },
    configurePreviewServer(server) {
      server.middlewares.use(handle);
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = { ...loadLocalEnvFile('.env.notify.local'), ...loadEnv(mode, process.cwd(), '') };
  return {
    plugins: [react(), iceApiPlugin(env)],
    envPrefix: 'VITE_',
    server: {
      port: 5175,
    },
  };
});
