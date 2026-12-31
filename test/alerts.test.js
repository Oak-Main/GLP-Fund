/**
 * Alert list: signup and unsubscribe.
 *
 * The unsubscribe path is legally load-bearing -- /alerts/ promises one-click
 * removal and CAN-SPAM requires it -- so it is tested against a fake KV rather
 * than trusted. Legacy index fixtures also exercise signed removal of old data.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { onRequest, onRequestPost, signUnsubscribe, removeSubscriber } from '../functions/api/alerts.js';
import { DATA_RETENTION_DAYS, FLAGS } from '../public/engine/config.js';

const SECRET = 'test-signing-secret';

/** Minimal in-memory stand-in for a KV namespace. */
function fakeKV(initial = {}) {
  const store = new Map(Object.entries(initial));
  const deadlines = new Map();
  return {
    store, deadlines,
    async get(key, opts) {
      if (Date.now() >= deadlines.get(key) * 1000) await this.delete(key);
      const raw = store.get(key);
      if (raw === undefined) return null;
      return opts?.type === 'json' ? JSON.parse(raw) : raw;
    },
    async put(key, value, options) {
      if (options?.expiration === undefined) deadlines.delete(key);
      else deadlines.set(key, options.expiration);
      store.set(key, value);
    },
    async delete(key) {
      deadlines.delete(key);
      store.delete(key);
    },
  };
}

const DAY = 86400000;
const START = Date.parse('2027-01-01T00:00:00Z');
const reader = 'reader@example.com';
const subscriberKey = `subscriber:${reader}`;

function signup(ALERTS, body) {
  return {
    env: { ALERTS },
    request: new Request('https://glp1-fund.com/api/alerts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'cf-ipcountry': 'US' },
      body: JSON.stringify(body),
    }),
  };
}

// Exercise the existing test seam directly. The public router stays paused.
const submit = (kv, body) => onRequestPost(signup(kv, body), { captureEnabled: true });

test('the paused public router never reads or writes KV, even with client overrides', async () => {
  assert.equal(FLAGS.ALERT_CAPTURE_ENABLED, false);
  const calls = [];
  const kv = new Proxy({}, { get(_, name) { calls.push(name); } });
  const res = await onRequest(signup(kv, { email: reader, captureEnabled: true, expiration: 0 }));
  assert.equal(res.status, 503);
  assert.equal(res.headers.get('cache-control'), 'no-store');
  assert.deepEqual(calls, []);
});

test('one five-field record expires at 730 days with no shared address or index left behind', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: START });
  const kv = fakeKV();
  const res = await submit(kv, {
    email: ' Reader@Example.com ', drug: 'ozempic', createdAt: '2099', expiration: 9999999999,
  });
  assert.deepEqual(await res.json(), { ok: true, updated: false });
  assert.equal(DATA_RETENTION_DAYS, 730);
  assert.deepEqual([...kv.store.keys()], [subscriberKey]);
  assert.equal(kv.deadlines.get(subscriberKey), START / 1000 + 63072000);
  t.mock.timers.setTime(START + 729 * DAY);
  assert.deepEqual(await kv.get(subscriberKey, { type: 'json' }), {
    email: reader, drug: 'ozempic', createdAt: new Date(START).toISOString(), source: 'web', country: 'US',
  });
  t.mock.timers.setTime(START + 730 * DAY - 1);
  assert.ok(await kv.get(subscriberKey));
  t.mock.timers.setTime(START + 730 * DAY);
  assert.equal(await kv.get(subscriberKey), null);
  assert.equal(kv.store.size, 0);
  assert.equal(kv.deadlines.size, 0);
});

test('resubmission renews only its own deadline and moves the preference without duplicates', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: START });
  const kv = fakeKV();
  const other = 'other@example.com';
  for (const email of [reader, other]) {
    assert.equal((await submit(kv, { email, drug: 'ozempic' })).status, 200);
  }
  t.mock.timers.setTime(START + 729 * DAY + 999);
  const res = await submit(kv, { email: reader, drug: 'all' });
  assert.deepEqual(await res.json(), { ok: true, updated: true });
  assert.equal(kv.store.size, 2);
  const renewed = (START + (729 + 730) * DAY) / 1000;
  assert.equal(kv.deadlines.get(subscriberKey), renewed);
  t.mock.timers.setTime(START + 730 * DAY);
  assert.equal(await kv.get(`subscriber:${other}`), null);
  assert.deepEqual(await kv.get(subscriberKey, { type: 'json' }), {
    email: reader, drug: 'all', createdAt: new Date(START).toISOString(), source: 'web', country: 'US',
  });
  t.mock.timers.setTime(renewed * 1000);
  assert.equal(await kv.get(subscriberKey), null);
  assert.equal(kv.store.size, 0);
});

test('paused, invalid and failed submissions cannot extend retention or fall back to a permanent write', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: START });
  const kv = fakeKV();
  await submit(kv, { email: reader });
  const deadline = kv.deadlines.get(subscriberKey);
  t.mock.timers.setTime(START + DAY);
  assert.equal((await onRequest(signup(kv, { email: reader }))).status, 503);
  assert.equal((await submit(kv, { email: 'invalid' })).status, 400);
  let attempts = 0;
  kv.put = async () => { attempts++; throw new Error('storage unavailable'); };
  assert.equal((await submit(kv, { email: reader })).status, 500);
  assert.equal(attempts, 1);
  assert.equal(kv.deadlines.get(subscriberKey), deadline);
  assert.deepEqual([...kv.store.keys()], [subscriberKey]);
});

test('signed removal clears an expiring record before its cutoff', async () => {
  const kv = fakeKV();
  await submit(kv, { email: reader });
  assert.ok(kv.deadlines.has(subscriberKey));
  const token = await signUnsubscribe(reader, SECRET);
  const res = await onRequest({
    request: unsubRequest(reader, token, 'POST'), env: { ALERTS: kv, ALERTS_SECRET: SECRET },
  });
  assert.equal(res.status, 200);
  assert.equal(kv.store.size, 0);
  assert.equal(kv.deadlines.size, 0);
});

function subscribedEnv(email = 'reader@example.com', drug = 'zepbound') {
  return {
    ALERTS: fakeKV({
      [`subscriber:${email}`]: JSON.stringify({ email, drug, createdAt: '2026-01-01T00:00:00.000Z' }),
      [`index:${drug}`]: JSON.stringify([email, 'someone-else@example.com']),
      'index:all': JSON.stringify(['unrelated@example.com']),
    }),
    ALERTS_SECRET: SECRET,
  };
}

function unsubRequest(email, token, method = 'GET') {
  const url = new URL('https://glp1-fund.com/api/alerts');
  if (email !== null) url.searchParams.set('unsubscribe', email);
  if (token !== null) url.searchParams.set('t', token);
  return new Request(url, { method });
}

test('a signed unsubscribe link removes the address from both storage locations', async () => {
  const email = 'reader@example.com';
  const env = subscribedEnv(email);
  const token = await signUnsubscribe(email, SECRET);

  const res = await onRequest({ request: unsubRequest(email, token), env });

  assert.equal(res.status, 200);
  assert.match(await res.text(), /You are unsubscribed/);
  assert.equal(env.ALERTS.store.get(`subscriber:${email}`), undefined);
  assert.deepEqual(JSON.parse(env.ALERTS.store.get('index:zepbound')), ['someone-else@example.com']);
});

test('unsubscribing twice succeeds, because a person may click twice', async () => {
  const email = 'reader@example.com';
  const env = subscribedEnv(email);
  const token = await signUnsubscribe(email, SECRET);

  await onRequest({ request: unsubRequest(email, token), env });
  const second = await onRequest({ request: unsubRequest(email, token), env });

  assert.equal(second.status, 200);
});

test('an unsigned or forged token cannot remove an address', async () => {
  const email = 'reader@example.com';

  for (const token of ['', 'deadbeef', 'f'.repeat(64)]) {
    const env = subscribedEnv(email);
    const res = await onRequest({ request: unsubRequest(email, token), env });
    assert.ok(res.status === 400 || res.status === 403, `token ${token || '(empty)'} must be rejected`);
    assert.ok(env.ALERTS.store.has(`subscriber:${email}`), 'record must survive a bad token');
  }
});

test('one address cannot be signed and used to remove a different one', async () => {
  const env = subscribedEnv('reader@example.com');
  const attackerToken = await signUnsubscribe('attacker@example.com', SECRET);

  const res = await onRequest({ request: unsubRequest('reader@example.com', attackerToken), env });

  assert.equal(res.status, 403);
  assert.ok(env.ALERTS.store.has('subscriber:reader@example.com'));
});

test('unsubscribe fails closed when the signing secret is unset', async () => {
  const env = subscribedEnv('reader@example.com');
  delete env.ALERTS_SECRET;
  const token = await signUnsubscribe('reader@example.com', SECRET);

  const res = await onRequest({ request: unsubRequest('reader@example.com', token), env });

  assert.equal(res.status, 500);
  assert.ok(env.ALERTS.store.has('subscriber:reader@example.com'), 'must not delete without verification');
});

test('an RFC 8058 one-click POST unsubscribes and answers JSON', async () => {
  const email = 'reader@example.com';
  const env = subscribedEnv(email);
  const token = await signUnsubscribe(email, SECRET);

  const res = await onRequest({ request: unsubRequest(email, token, 'POST'), env });

  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { ok: true });
  assert.equal(env.ALERTS.store.get(`subscriber:${email}`), undefined);
});

test('removeSubscriber sweeps every per-drug index, not just the recorded one', async () => {
  const email = 'reader@example.com';
  const env = {
    ALERTS: fakeKV({
      [`subscriber:${email}`]: JSON.stringify({ email, drug: 'wegovy_injection' }),
      'index:wegovy_injection': JSON.stringify([email]),
      // A stale entry left behind by an earlier preference change.
      'index:ozempic': JSON.stringify([email, 'other@example.com']),
    }),
  };

  await removeSubscriber(email, env);

  assert.deepEqual(JSON.parse(env.ALERTS.store.get('index:wegovy_injection')), []);
  assert.deepEqual(JSON.parse(env.ALERTS.store.get('index:ozempic')), ['other@example.com']);
});

test('sign-ups are paused: the endpoint refuses and stores nothing', async () => {
  const env = { ALERTS: fakeKV() };
  const res = await onRequest({
    request: new Request('https://glp1-fund.com/api/alerts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'reader@example.com', drug: 'zepbound' }),
    }),
    env,
  });

  assert.equal(res.status, 503);
  assert.match((await res.json()).error, /paused/);
  assert.equal(env.ALERTS.store.size, 0);
});

test('a request with no unsubscribe parameter and no body is still method-checked', async () => {
  const res = await onRequest({
    request: new Request('https://glp1-fund.com/api/alerts', { method: 'GET' }),
    env: { ALERTS: fakeKV() },
  });

  assert.equal(res.status, 405);
});
