// Matches MAX_WEBHOOK_BODY_BYTES in src/lib/whatsapp/webhook-body.ts.
const MAX_BODY_BYTES = 4 * 1024 * 1024;
// Meta gives up after about 20 seconds; answer before that.
const WEBHOOK_TIMEOUT_MS = 15_000;

const AUTOMATIONS_CRON = '/api/automations/cron';
const FLOWS_CRON = '/api/flows/cron';

function crmUrl(env, path) {
  return env.CRM_URL.replace(/\/+$/, '') + path;
}

/** Returns the raw bytes, or null when the body is over the cap. */
async function readBody(request) {
  if (Number(request.headers.get('content-length')) > MAX_BODY_BYTES) {
    return null;
  }
  const chunks = [];
  let total = 0;
  if (request.body) {
    const reader = request.body.getReader();
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > MAX_BODY_BYTES) {
        await reader.cancel().catch(() => {});
        return null;
      }
      chunks.push(value);
    }
  }
  const body = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    body.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return body;
}

async function forwardWebhook(request, env, search) {
  const headers = new Headers();
  for (const name of ['content-type', 'x-hub-signature-256']) {
    const value = request.headers.get(name);
    if (value !== null) headers.set(name, value);
  }

  // Meta signs these exact bytes, so they are never decoded to text.
  let body;
  if (request.method === 'POST') {
    body = await readBody(request);
    if (body === null)
      return new Response('Payload too large', { status: 413 });
  }

  const upstream = await fetch(crmUrl(env, '/api/whatsapp/webhook') + search, {
    method: request.method,
    headers,
    body,
    // Following a 301/302 would turn the POST into an empty GET, whose
    // 200 would tell Meta that a lost message had been delivered.
    redirect: 'manual',
    signal: AbortSignal.timeout(WEBHOOK_TIMEOUT_MS),
  });
  if (upstream.status >= 300 && upstream.status < 400) {
    await upstream.body?.cancel();
    console.error(
      `webhook: CRM redirected (${upstream.status}), check CRM_URL`
    );
    return new Response('Bad gateway', { status: 502 });
  }

  const contentType = upstream.headers.get('content-type');
  return new Response(upstream.body, {
    status: upstream.status,
    headers: contentType ? { 'content-type': contentType } : {},
  });
}

async function runCron(env, path) {
  if (!env.AUTOMATION_CRON_SECRET) {
    console.error(`cron ${path}: AUTOMATION_CRON_SECRET is not set`);
    return;
  }
  try {
    const response = await fetch(crmUrl(env, path), {
      headers: { 'x-cron-secret': env.AUTOMATION_CRON_SECRET },
      // Never carry the secret to another address.
      redirect: 'manual',
    });
    await response.body?.cancel();
    if (!response.ok) console.error(`cron ${path}: status ${response.status}`);
  } catch {
    console.error(`cron ${path}: CRM unreachable`);
  }
}

const worker = {
  async fetch(request, env) {
    const { pathname, search } = new URL(request.url);
    if (pathname !== '/webhook') {
      return new Response('Not found', { status: 404 });
    }
    if (request.method !== 'GET' && request.method !== 'POST') {
      return new Response('Method not allowed', {
        status: 405,
        headers: { allow: 'GET, POST' },
      });
    }
    try {
      return await forwardWebhook(request, env, search);
    } catch {
      // The error text can contain the URL, and with it the verify token.
      console.error('webhook: CRM unreachable or too slow');
      return new Response('Bad gateway', { status: 502 });
    }
  },

  async scheduled(controller, env) {
    const paths = [AUTOMATIONS_CRON];
    if (new Date(controller.scheduledTime).getUTCMinutes() % 5 === 0) {
      paths.push(FLOWS_CRON);
    }
    await Promise.all(paths.map((path) => runCron(env, path)));
  },
};

export default worker;
