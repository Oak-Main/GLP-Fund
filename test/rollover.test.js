/**
 * Open-tab offer expiry, calendar-year rollover, background/foreground return,
 * fallback invalidation, NovoCare home-delivery fulfillment distinction, and
 * separate Medicare Part D 2027 statutory verification.
 *
 * All tests run strictly offline with synthetic clocks and frozen pricing.json.
 * Zero provider calls, zero client-side persistence, zero alert writes.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { rankPathways, suppressedPathways, validateDataset } from '../public/engine/pricing.js';

process.env.TZ = 'America/Los_Angeles';

const PRICING_RAW = readFileSync(new URL('../public/data/pricing.json', import.meta.url), 'utf8');
const DATA = JSON.parse(PRICING_RAW);
const readPublic = (rel) => readFileSync(new URL(`../public/${rel}`, import.meta.url), 'utf8');

let importSeq = 0;

/**
 * Mount a fresh isolated instance of public/assets/js/app.js against an
 * in-memory DOM and synthetic clock. Tracks exact fetch counts so every test
 * proves zero extra provider/network calls on rollover or tab resume.
 */
async function mountApp(t, { now, fetchImpl } = {}) {
  const prevDoc = globalThis.document;
  const prevWin = globalThis.window;
  const prevFetch = globalThis.fetch;

  let fetchCalls = 0;
  const makeEl = () => ({
    value: '',
    innerHTML: '',
    disabled: false,
    events: {},
    addEventListener(type, fn) {
      if (!this.events[type]) this.events[type] = [];
      this.events[type].push(fn);
    },
    dispatch(type, event = {}) {
      for (const fn of this.events[type] ?? []) fn(event);
    },
    set(val) {
      this.value = val;
      this.dispatch('change', { target: this });
    },
  });

  const doc = new EventTarget();
  const win = new EventTarget();
  const els = new Map();
  doc.readyState = 'complete';
  doc.hidden = false;
  doc.querySelector = (sel) => {
    if (!els.has(sel)) els.set(sel, makeEl());
    return els.get(sel);
  };

  globalThis.document = doc;
  globalThis.window = win;
  globalThis.fetch = async (url, opts) => {
    fetchCalls += 1;
    if (fetchImpl) return fetchImpl(url, opts, fetchCalls);
    return new Response(PRICING_RAW, { headers: { 'content-type': 'application/json' } });
  };

  t.mock.timers.enable({ apis: ['Date', 'setTimeout', 'setInterval'], now });
  const mod = await import(`../public/assets/js/app.js?rollover=${++importSeq}`);
  await new Promise((resolve) => setImmediate(resolve));

  const select = (field, value) => doc.querySelector(`[data-input="${field}"]`).set(value);
  const resultsHtml = () => doc.querySelector('[data-results]').innerHTML;
  const cards = () => {
    const html = resultsHtml();
    const out = [];
    for (const chunk of html.split('<li class="card').slice(1)) {
      const name = chunk.match(/class="card__name">([^<]*)</)?.[1] ?? '';
      const cost = chunk.match(/class="card__cost[^"]*">([^<]*)</)?.[1] ?? '';
      const annual = chunk.match(/class="card__annual">([^<]*)</)?.[1] ?? '';
      out.push({ name, cost, annual, raw: chunk });
    }
    return out;
  };
  const cardCost = (nameRe) => cards().find((c) => nameRe.test(c.name))?.cost ?? null;

  return {
    mod,
    doc,
    win,
    els,
    select,
    resultsHtml,
    cards,
    cardCost,
    getFetchCalls: () => fetchCalls,
    cleanup() {
      t.mock.timers.reset();
      globalThis.document = prevDoc;
      globalThis.window = prevWin;
      globalThis.fetch = prevFetch;
    },
  };
}

test('exact before / at / after open-tab rollover across Dec 31 -> Jan 1 updates stale $199 without restart or refetch', async (t) => {
  const before = Date.parse('2026-12-31T23:59:58.000-08:00');
  const app = await mountApp(t, { now: before });
  try {
    for (const [drug, dose] of [
      ['ozempic', '0.25mg'],
      ['ozempic', '0.5mg'],
      ['wegovy_injection', '0.25mg'],
      ['wegovy_injection', '0.5mg'],
    ]) {
      t.mock.timers.setTime(before);
      app.select('drug', drug);
      app.select('insurance', 'none');
      app.select('dose', dose);

      // 1 ms BEFORE midnight: introductory price still applies.
      t.mock.timers.tick(1999);
      assert.equal(app.cardCost(/NovoCare/), '$199', `${drug} ${dose} 1ms before midnight`);
      assert.equal(app.cardCost(/TrumpRx/), '$199', `${drug} ${dose} TrumpRx 1ms before midnight`);

      // AT exact midnight (2027-01-01T00:00:00.000-08:00): recalculates immediately.
      t.mock.timers.tick(1);
      assert.equal(app.cardCost(/NovoCare/), '$349', `${drug} ${dose} at exact midnight`);
      assert.equal(app.cardCost(/TrumpRx/), '$349', `${drug} ${dose} TrumpRx at exact midnight`);
      assert.doesNotMatch(app.resultsHtml(), /\$199/, `${drug} ${dose} must not retain stale $199`);

      // Calculator selections are preserved (never restarted).
      assert.equal(app.els.get('[data-input="drug"]').value, drug);
      assert.equal(app.els.get('[data-input="insurance"]').value, 'none');
      assert.equal(app.els.get('[data-input="dose"]').value, dose);

      // AFTER midnight (+10 minutes): stays $349 with zero extra fetches.
      t.mock.timers.tick(600000);
      assert.equal(app.cardCost(/NovoCare/), '$349', `${drug} ${dose} 10m after midnight`);
      assert.equal(app.cardCost(/TrumpRx/), '$349', `${drug} ${dose} TrumpRx 10m after midnight`);
    }

    // Foundayo 2.5 mg & 5.5 mg: TrumpRx expires Dec 31 while LillyDirect runs through Mar 31, 2027.
    for (const [dose, intro, regular] of [
      ['2.5mg', '$149', '$199'],
      ['5.5mg', '$199', '$299'],
    ]) {
      t.mock.timers.setTime(before);
      app.select('drug', 'foundayo');
      app.select('insurance', 'none');
      app.select('dose', dose);

      t.mock.timers.tick(1999);
      assert.equal(app.cardCost(/LillyDirect/), intro, `foundayo ${dose} LillyDirect before Jan 1`);
      assert.equal(app.cardCost(/TrumpRx/), intro, `foundayo ${dose} TrumpRx before Jan 1`);

      t.mock.timers.tick(1);
      assert.equal(app.cardCost(/LillyDirect/), intro, `foundayo ${dose} LillyDirect stays reduced on Jan 1`);
      assert.equal(app.cardCost(/TrumpRx/), regular, `foundayo ${dose} TrumpRx flips at Jan 1 midnight`);
    }

    // Zero additional provider/data requests after initial boot.
    assert.equal(app.getFetchCalls(), 1);
  } finally {
    app.cleanup();
  }
});

test('Foundayo LillyDirect open-tab rollover flips at March 31 -> April 1, 2027 midnight', async (t) => {
  const before = Date.parse('2027-03-31T23:59:58.000-07:00');
  const app = await mountApp(t, { now: before });
  try {
    app.select('drug', 'foundayo');
    app.select('insurance', 'none');
    app.select('dose', '2.5mg');

    t.mock.timers.tick(1999);
    assert.equal(app.cardCost(/LillyDirect/), '$149');
    assert.equal(app.cardCost(/TrumpRx/), '$199');

    t.mock.timers.tick(1);
    assert.equal(app.cardCost(/LillyDirect/), '$199');
    assert.equal(app.cardCost(/TrumpRx/), '$199');
    assert.equal(app.getFetchCalls(), 1);
  } finally {
    app.cleanup();
  }
});

test('background/foreground resume (visibilitychange, pageshow, focus) and poll fallback recalculate after missed timer', async (t) => {
  const before = Date.parse('2026-12-31T23:55:00.000-08:00');
  const after = Date.parse('2027-01-01T00:15:00.000-08:00');

  // 1. visibilitychange (hidden during midnight, resumed later without timer firing)
  {
    const app = await mountApp(t, { now: before });
    try {
      app.select('drug', 'ozempic');
      app.select('insurance', 'none');
      app.select('dose', '0.25mg');
      assert.equal(app.cardCost(/NovoCare/), '$199');

      app.doc.hidden = true;
      app.doc.dispatchEvent(new Event('visibilitychange'));
      // Jump clock directly (simulates OS sleep / suspended tab where timer did not fire).
      t.mock.timers.setTime(after);
      assert.equal(app.cardCost(/NovoCare/), '$199', 'still hidden before foreground return');

      app.doc.hidden = false;
      app.doc.dispatchEvent(new Event('visibilitychange'));
      assert.equal(app.cardCost(/NovoCare/), '$349', 'recalculated immediately on visibilitychange');
      assert.equal(app.cardCost(/TrumpRx/), '$349');
      assert.equal(app.getFetchCalls(), 1);
    } finally {
      app.cleanup();
    }
  }

  // 2. pageshow (bfcache return across midnight)
  {
    const app = await mountApp(t, { now: before });
    try {
      app.select('drug', 'wegovy_injection');
      app.select('insurance', 'none');
      app.select('dose', '0.5mg');
      assert.equal(app.cardCost(/NovoCare/), '$199');

      t.mock.timers.setTime(after);
      app.win.dispatchEvent(new Event('pageshow'));
      assert.equal(app.cardCost(/NovoCare/), '$349', 'recalculated immediately on pageshow');
      assert.equal(app.getFetchCalls(), 1);
    } finally {
      app.cleanup();
    }
  }

  // 3. window focus return across midnight
  {
    const app = await mountApp(t, { now: before });
    try {
      app.select('drug', 'ozempic');
      app.select('insurance', 'none');
      app.select('dose', '0.5mg');
      assert.equal(app.cardCost(/NovoCare/), '$199');

      t.mock.timers.setTime(after);
      app.win.dispatchEvent(new Event('focus'));
      assert.equal(app.cardCost(/NovoCare/), '$349', 'recalculated immediately on focus');
      assert.equal(app.getFetchCalls(), 1);
    } finally {
      app.cleanup();
    }
  }

  // 4. 60-second heartbeat fallback when clock changes without visibility events
  {
    const app = await mountApp(t, { now: before });
    try {
      app.select('drug', 'wegovy_injection');
      app.select('insurance', 'none');
      app.select('dose', '0.25mg');
      assert.equal(app.cardCost(/NovoCare/), '$199');

      t.mock.timers.setTime(after);
      t.mock.timers.tick(60000);
      assert.equal(app.cardCost(/NovoCare/), '$349', 'recalculated on heartbeat fallback');
      assert.equal(app.getFetchCalls(), 1);
    } finally {
      app.cleanup();
    }
  }
});

test('fallback: initial fetch failure stays failed across midnight and resume without inventing prices', async (t) => {
  const before = Date.parse('2026-12-31T23:59:58.000-08:00');
  const app = await mountApp(t, {
    now: before,
    fetchImpl: async () => new Response('unavailable', { status: 503 }),
  });
  try {
    assert.match(app.resultsHtml(), /Pricing data could not be loaded/);
    t.mock.timers.tick(5000);
    app.doc.hidden = false;
    app.doc.dispatchEvent(new Event('visibilitychange'));
    app.win.dispatchEvent(new Event('pageshow'));
    app.win.dispatchEvent(new Event('focus'));
    assert.match(app.resultsHtml(), /Pricing data could not be loaded/);
    assert.doesNotMatch(app.resultsHtml(), /\$\d+/);
    assert.equal(app.getFetchCalls(), 1);
  } finally {
    app.cleanup();
  }
});

test('fallback: invalid clock on rollover visibly invalidates stale introductory price and fails closed', async (t) => {
  const before = Date.parse('2026-12-31T23:59:58.000-08:00');
  const app = await mountApp(t, { now: before });
  try {
    assert.equal(app.mod.formatLocalDate(new Date(NaN)), null);
    assert.equal(app.mod.msUntilNextLocalMidnight(new Date(NaN)), null);

    app.select('drug', 'ozempic');
    app.select('insurance', 'none');
    app.select('dose', '0.25mg');
    assert.equal(app.cardCost(/NovoCare/), '$199');

    // Simulate broken/invalid clock on resume.
    const origGetTime = Date.prototype.getTime;
    Date.prototype.getTime = () => NaN;
    try {
      app.doc.hidden = false;
      app.doc.dispatchEvent(new Event('visibilitychange'));
    } finally {
      Date.prototype.getTime = origGetTime;
    }

    assert.match(app.resultsHtml(), /banner--urgent/);
    assert.match(app.resultsHtml(), /could not be refreshed for the current date/i);
    assert.doesNotMatch(app.resultsHtml(), /\$199/, 'stale introductory price must be cleared');
    assert.equal(app.els.get('[data-input="drug"]').value, 'ozempic', 'calculator selection preserved');
    assert.equal(app.getFetchCalls(), 1);
  } finally {
    app.cleanup();
  }
});

test('WebMCP submit returns updated post-rollover prices without restarting calculator or refetching', async (t) => {
  const before = Date.parse('2026-12-31T23:59:58.000-08:00');
  const app = await mountApp(t, { now: before });
  try {
    app.select('drug', 'ozempic');
    app.select('insurance', 'none');
    app.select('dose', '0.25mg');

    const invoke = async () => {
      let promised = null;
      app.els.get('[data-tool-form]').dispatch('submit', {
        preventDefault() {},
        agentInvoked: true,
        respondWith(p) {
          promised = p;
        },
      });
      return promised;
    };

    const pre = await invoke();
    assert.equal(pre.status, 'ok');
    assert.equal(pre.evaluatedOn, '2026-12-31');
    assert.equal(pre.pathways.find((p) => p.pathway === 'novocare_self_pay').monthlyCost, 199);

    t.mock.timers.tick(5000);
    const post = await invoke();
    assert.equal(post.status, 'ok');
    assert.equal(post.evaluatedOn, '2027-01-01');
    assert.equal(post.pathways.find((p) => p.pathway === 'novocare_self_pay').monthlyCost, 349);
    assert.equal(app.getFetchCalls(), 1);
  } finally {
    app.cleanup();
  }
});

test('NovoCare home-delivery Jan 31 fulfillment window preserves qualified existing eligibility without inventing a cutoff time', () => {
  for (const [drug, dose] of [
    ['ozempic', '0.25mg'],
    ['ozempic', '0.5mg'],
    ['wegovy_injection', '0.25mg'],
    ['wegovy_injection', '0.5mg'],
  ]) {
    // Dec 31: $199 new eligibility + fulfillment window note present.
    const dec31 = rankPathways({ drug, dose, insurance: 'none' }, DATA, { today: '2026-12-31' })
      .find((r) => r.pathway === 'novocare_self_pay');
    assert.equal(dec31.monthlyCost, 199);
    assert.ok(dec31.eligibilityNotes.some((n) => /written and received by December 31, 2026.*January 31, 2027/i.test(n)));

    // Jan 1 and Jan 31: new eligibility is $349, no stale $199 terms, fulfillment window note preserved.
    for (const day of ['2027-01-01', '2027-01-31']) {
      const jan = rankPathways({ drug, dose, insurance: 'none' }, DATA, { today: day })
        .find((r) => r.pathway === 'novocare_self_pay');
      assert.equal(jan.monthlyCost, 349, `${drug} ${dose} on ${day}`);
      assert.equal(jan.priceTerms, null);
      const note = jan.eligibilityNotes.find((n) => /written and received by December 31, 2026/i.test(n));
      assert.ok(note, `${drug} ${dose} on ${day} must preserve qualified existing eligibility note`);
      assert.match(note, /shipped by January 31, 2027/i);
      assert.match(note, /do not state a specific cutoff clock time/i);
      // Never invent a cutoff clock time (no 11:59, midnight ET/PT/UTC, etc.).
      assert.doesNotMatch(note, /11:59|12:00|\b(EST|EDT|PST|PDT|UTC|ET|PT)\b/);
    }

    // Feb 1: fulfillment window closed; note disappears.
    const feb1 = rankPathways({ drug, dose, insurance: 'none' }, DATA, { today: '2027-02-01' })
      .find((r) => r.pathway === 'novocare_self_pay');
    assert.equal(feb1.monthlyCost, 349);
    assert.ok(!feb1.eligibilityNotes.some((n) => /January 31, 2027/i.test(n)));

    // TrumpRx does not inherit NovoCare home-delivery shipment terms.
    const trumprxJan1 = rankPathways({ drug, dose, insurance: 'none' }, DATA, { today: '2027-01-01' })
      .find((r) => r.pathway === 'trumprx');
    assert.equal(trumprxJan1.monthlyCost, 349);
    assert.ok(!trumprxJan1.eligibilityNotes.some((n) => /January 31, 2027/i.test(n)));
  }

  // Higher doses and oral formulation stay dose/formulation-specific with no introductory fulfillment note.
  for (const [drug, dose, expected] of [
    ['ozempic', '1mg', 349],
    ['ozempic', '2mg', 499],
    ['wegovy_injection', '1mg', 349],
    ['wegovy_injection', '1.7mg', 349],
    ['wegovy_injection', '2.4mg', 349],
    ['wegovy_pill', '1.5mg', 149],
    ['wegovy_pill', '4mg', 199],
    ['wegovy_pill', '9mg', 299],
    ['wegovy_pill', '25mg', 299],
  ]) {
    const row = rankPathways({ drug, dose, insurance: 'none' }, DATA, { today: '2027-01-01' })
      .find((r) => r.pathway === 'novocare_self_pay');
    assert.equal(row.monthlyCost, expected, `${drug} ${dose}`);
    assert.ok(!row.eligibilityNotes.some((n) => /January 31, 2027/i.test(n)));
  }

  // Dataset validator rejects malformed or inverted fulfillmentEndsOn.
  const badFormat = structuredClone(DATA);
  badFormat.prices.find((p) => p.offer?.fulfillmentEndsOn).offer.fulfillmentEndsOn = '01/31/2027';
  assert.ok(validateDataset(badFormat).some((m) => /fulfillmentEndsOn must be YYYY-MM-DD/.test(m)));

  const inverted = structuredClone(DATA);
  inverted.prices.find((p) => p.offer?.fulfillmentEndsOn).offer.fulfillmentEndsOn = '2026-12-30';
  assert.ok(validateDataset(inverted).some((m) => /fulfillmentEndsOn must not precede/.test(m)));
});

test('Medicare Part D $2,400 covered-drug OOP cap and $700 maximum deductible are verified separately from Bridge and negotiated MFP', () => {
  // 1. Engine separation across rollover boundary for all 6 drugs.
  for (const today of ['2026-12-31', '2027-01-01']) {
    for (const drug of Object.keys(DATA.drugs)) {
      const results = rankPathways({ drug, insurance: 'medicare' }, DATA, { today });
      const partD = results.find((r) => r.pathway === 'medicare_part_d');
      assert.ok(partD, `${drug} on ${today} must include Medicare Part D`);
      assert.equal(partD.monthlyCost, null, `${drug} Part D must never fabricate a fixed monthly copay`);
      assert.equal(partD.displayCost, 'Price not currently verified');

      // Copay card stays suppressed for Medicare wherever a copay card row exists.
      assert.ok(!results.some((r) => r.pathway === 'copay_card'));
      if (DATA.prices.some((p) => p.drug === drug && p.pathway === 'copay_card')) {
        const hidden = suppressedPathways({ drug, insurance: 'medicare' }, DATA, { today });
        assert.ok(hidden.some((h) => h.pathway === 'copay_card'), `${drug} must suppress copay_card on Medicare`);
      }

      // Medicare Bridge remains $50 only for the four covered weight-management drugs.
      const bridge = results.find((r) => r.pathway === 'medicare_bridge');
      if (['zepbound', 'wegovy_injection', 'wegovy_pill', 'foundayo'].includes(drug)) {
        assert.equal(bridge?.monthlyCost, 50, `${drug} Bridge stays $50 on ${today}`);
      } else {
        assert.equal(bridge, undefined, `${drug} is not on the weight-management Bridge`);
      }
    }
  }

  // 2. Built static pages verify CY 2027 $2,400 covered-drug OOP cap and $700 maximum deductible.
  for (const page of [
    'index.html',
    'medicare-glp1-bridge/index.html',
    'methodology/index.html',
    'changelog/index.html',
    'ozempic-cost/index.html',
    'wegovy-cost/index.html',
    'foundayo-cost/index.html',
    'zepbound-cost/index.html',
    'mounjaro-cost/index.html',
    'wegovy-pill-cost/index.html',
  ]) {
    const html = readPublic(page);
    assert.match(html, /\$2,400/, `${page} must state $2,400 CY 2027 Part D cap`);
    assert.match(html, /\$700/, `${page} must state $700 CY 2027 Part D max deductible`);
    assert.match(html, /January 1, 2027/, `${page} must tie 2027 Part D parameters to January 1, 2027`);
  }

  // 3. Static NovoCare and changelog pages carry the Dec 31 -> Jan 31 home-delivery distinction.
  for (const page of ['novocare/index.html', 'changelog/index.html', 'index.html']) {
    const html = readPublic(page);
    assert.match(html, /written and received by December 31, 2026/, `${page} must distinguish Dec 31 Rx eligibility`);
    assert.match(html, /January 31, 2027/, `${page} must state Jan 31 shipment window`);
  }
});

test('31-strength regression holds across Jan 31 and Feb 1 fulfillment boundaries as well as Dec 31 / Jan 1 / Mar 31 / Apr 1', () => {
  const jan31Prices = [];
  const feb1Prices = [];
  for (const [drug, meta] of Object.entries(DATA.drugs)) {
    for (const dose of meta.doses) {
      const r1 = rankPathways({ drug, dose, insurance: 'none' }, DATA, { today: '2027-01-31' })
        .filter((r) => r.monthlyCost !== null)
        .map((r) => `${drug}|${dose}|${r.pathway}=${r.monthlyCost}`);
      const r2 = rankPathways({ drug, dose, insurance: 'none' }, DATA, { today: '2027-02-01' })
        .filter((r) => r.monthlyCost !== null)
        .map((r) => `${drug}|${dose}|${r.pathway}=${r.monthlyCost}`);
      jan31Prices.push(...r1);
      feb1Prices.push(...r2);
    }
  }
  assert.equal(
    Object.values(DATA.drugs).reduce((n, m) => n + m.doses.length, 0),
    31
  );
  // Headline cash prices for new eligibility do not regress between Jan 31 and Feb 1.
  assert.deepEqual(jan31Prices, feb1Prices);
});
