import assert from 'node:assert/strict';
import { createHmac, timingSafeEqual } from 'node:crypto';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { after, before, beforeEach, mock, test } from 'node:test';
import worker from './index.js';

const APP_SECRET = 'test-app-secret';
const CRON_SECRET = 'test-cron-secret';
const MINUTE_5 = Date.UTC(2026, 0, 1, 10, 5);
const MINUTE_6 = Date.UTC(2026, 0, 1, 10, 6);

let crm;
let env;
let seen;
let answers;
let errors;

const sign = (bytes) =>
  'sha256=' + createHmac('sha256', APP_SECRET).update(bytes).digest('hex');

// Fake CRM: checks the signature over the bytes it really received, unless
// a test sets a fixed answer for the path.
before(async () => {
  crm = createServer(async (req, res) => {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const body = Buffer.concat(chunks);
    const url = new URL(req.url, 'http://crm');
    seen.push({ method: req.method, url: req.url, headers: req.headers, body });

    const fixed = answers[url.pathname];
    if (fixed) {
      res.writeHead(fixed.status, fixed.headers).end(fixed.body);
    } else if (url.pathname !== '/api/whatsapp/webhook') {
      const ok = req.headers['x-cron-secret'] === CRON_SECRET;
      res.writeHead(ok ? 200 : 401).end('{}');
    } else if (req.method === 'GET') {
      const ok = url.searchParams.get('hub.verify_token') === 'tök en&1';
      res
        .writeHead(ok ? 200 : 403, { 'content-type': 'text/plain' })
        .end(ok ? url.searchParams.get('hub.challenge') : 'no');
    } else {
      const given = Buffer.from(req.headers['x-hub-signature-256'] ?? '');
      const wanted = Buffer.from(sign(body));
      const ok =
        given.length === wanted.length && timingSafeEqual(given, wanted);
      res
        .writeHead(ok ? 200 : 401, { 'content-type': 'application/json' })
        .end(ok ? '{"status":"received"}' : '{"error":"Invalid signature"}');
    }
  });
  crm.listen(0, '127.0.0.1');
  await once(crm, 'listening');
});

after(() => crm.close());

beforeEach(() => {
  seen = [];
  answers = {};
  errors = [];
  env = {
    CRM_URL: `http://127.0.0.1:${crm.address().port}/`,
    AUTOMATION_CRON_SECRET: CRON_SECRET,
  };
  mock.restoreAll();
  mock.method(console, 'error', (...args) => errors.push(args.join(' ')));
});

const call = (path, init) =>
  worker.fetch(new Request(`https://worker.test${path}`, init), env);

const post = (body, headers = {}) =>
  call('/webhook', { method: 'POST', body, headers, duplex: 'half' });

const cron = (scheduledTime) => worker.scheduled({ scheduledTime }, env);

const paths = () => seen.map((r) => r.url).sort();

test('POST passes signed non-ASCII bytes through unchanged', async () => {
  // The BOM and the lone 0xFF would not survive decoding to text.
  const body = Buffer.concat([
    Buffer.from([0xef, 0xbb, 0xbf]),
    Buffer.from('{ "text":  "राजवाड़ा 👑 café" }\r\n'),
    Buffer.from([0xff]),
  ]);
  const res = await post(body, {
    'content-type': 'application/json',
    'x-hub-signature-256': sign(body),
  });

  assert.equal(res.status, 200);
  assert.equal(await res.text(), '{"status":"received"}');
  assert.equal(seen[0].method, 'POST');
  assert.equal(seen[0].url, '/api/whatsapp/webhook');
  assert.ok(seen[0].body.equals(body));
  assert.equal(seen[0].headers['content-type'], 'application/json');
  assert.equal(seen[0].headers['x-hub-signature-256'], sign(body));
});

test('a wrong signature gets the 401 of the CRM', async () => {
  const res = await post('{}', { 'x-hub-signature-256': sign('other') });
  assert.equal(res.status, 401);
  assert.equal(await res.text(), '{"error":"Invalid signature"}');
});

test('GET returns the challenge and keeps the query string', async () => {
  const query =
    '?hub.mode=subscribe&hub.verify_token=t%C3%B6k%20en%261&hub.challenge=115820';
  const res = await call('/webhook' + query);
  assert.equal(res.status, 200);
  assert.equal(await res.text(), '115820');
  assert.equal(res.headers.get('content-type'), 'text/plain');
  assert.equal(seen[0].url, '/api/whatsapp/webhook' + query);
});

test('a CRM 500 is passed on so Meta retries', async () => {
  answers['/api/whatsapp/webhook'] = { status: 500, body: 'broken' };
  const res = await post('{}');
  assert.equal(res.status, 500);
  assert.equal(await res.text(), 'broken');
});

test('an unreachable CRM gives 502 and logs no query string', async () => {
  env.CRM_URL = 'http://127.0.0.1:1';
  assert.equal((await post('{}')).status, 502);
  const res = await call('/webhook?hub.verify_token=private-token');
  assert.equal(res.status, 502);
  assert.equal(errors.length, 2);
  assert.doesNotMatch(errors.join('\n'), /private-token|hub\./);
});

test('a redirecting CRM gives 502 and is not followed', async () => {
  answers['/api/whatsapp/webhook'] = {
    status: 302,
    headers: { location: '/login' },
  };
  answers['/login'] = { status: 200, body: 'login page' };
  assert.equal((await post('{}')).status, 502);
  assert.deepEqual(paths(), ['/api/whatsapp/webhook']);
});

test('the body cap is 4 MiB, with or without a content-length', async () => {
  const limit = 4 * 1024 * 1024;
  const exact = Buffer.alloc(limit, 'a');
  const res = await post(exact, { 'x-hub-signature-256': sign(exact) });
  assert.equal(res.status, 200);
  seen = [];

  const streamed = new Blob([Buffer.alloc(limit + 1)]).stream();
  assert.equal((await post(streamed)).status, 413);
  const declared = { 'content-length': String(limit + 1) };
  assert.equal((await post('{}', declared)).status, 413);
  assert.equal(seen.length, 0);
});

test('other paths and methods never reach the CRM', async () => {
  for (const path of ['/', '/webhook/', '/api/automations/cron']) {
    assert.equal((await call(path)).status, 404);
  }
  for (const method of ['PUT', 'DELETE', 'HEAD', 'OPTIONS']) {
    const res = await call('/webhook', { method });
    assert.equal(res.status, 405);
    assert.equal(res.headers.get('allow'), 'GET, POST');
  }
  assert.equal(seen.length, 0);
});

test('cron: automations every minute, flows every fifth', async () => {
  await cron(MINUTE_6);
  assert.deepEqual(paths(), ['/api/automations/cron']);
  seen = [];
  await cron(MINUTE_5);
  assert.deepEqual(paths(), ['/api/automations/cron', '/api/flows/cron']);
  for (const request of seen) {
    assert.equal(request.method, 'GET');
    assert.equal(request.headers['x-cron-secret'], CRON_SECRET);
  }
  assert.deepEqual(errors, []);
});

test('cron: one failing job is logged and the other still runs', async () => {
  for (const [bad, good] of [
    ['/api/automations/cron', '/api/flows/cron'],
    ['/api/flows/cron', '/api/automations/cron'],
  ]) {
    seen = [];
    errors = [];
    answers = { [bad]: { status: 500, body: 'private detail' } };
    await cron(MINUTE_5);
    assert.ok(paths().includes(good));
    assert.deepEqual(errors, [`cron ${bad}: status 500`]);
  }
});

test('cron: redirect, unreachable CRM and missing secret are logged', async () => {
  answers['/api/automations/cron'] = {
    status: 307,
    headers: { location: '/elsewhere' },
  };
  await cron(MINUTE_6);
  assert.deepEqual(paths(), ['/api/automations/cron']);
  assert.match(errors[0], /status 307/);

  env.CRM_URL = 'http://127.0.0.1:1';
  await cron(MINUTE_5);
  assert.equal(errors.length, 3);
  assert.match(errors[2], /unreachable/);

  seen = [];
  delete env.AUTOMATION_CRON_SECRET;
  await cron(MINUTE_6);
  assert.equal(seen.length, 0);
  assert.match(errors[3], /not set/);
  assert.ok(!errors.join('\n').includes(CRON_SECRET));
});
