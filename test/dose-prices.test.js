/**
 * Every selectable strength, priced on the days temporary offers start and stop.
 *
 * The figures below are typed from the source pages, not read from pricing.json,
 * so a strength filed under the wrong row fails here.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { rankPathways, validateDataset } from '../public/engine/pricing.js';

const DATA = JSON.parse(readFileSync(new URL('../public/data/pricing.json', import.meta.url), 'utf8'));

/** The days checked: the last day of 2026, the next day, and either side of March 31, 2027. */
const DAYS = ['2026-12-31', '2027-01-01', '2027-03-31', '2027-04-01'];

const flat = (price) => [price, price, price, price];
const NOVO_INTRO = [199, 349, 349, 349];

/** Monthly price without insurance on each of DAYS, by pathway. */
const EXPECTED = {
  zepbound: Object.fromEntries(
    [['2.5mg', 299], ['5mg', 399], ['7.5mg', 449], ['10mg', 449], ['12.5mg', 449], ['15mg', 449]].map(
      ([dose, price]) => [dose, { lillydirect_self_pay: flat(price), trumprx: flat(price) }]
    )
  ),
  mounjaro: Object.fromEntries(
    ['2.5mg', '5mg', '7.5mg', '10mg', '12.5mg', '15mg'].map((dose) => [dose, { lillydirect_self_pay: flat(499) }])
  ),
  ozempic: {
    '0.25mg': { novocare_self_pay: NOVO_INTRO, trumprx: NOVO_INTRO },
    '0.5mg': { novocare_self_pay: NOVO_INTRO, trumprx: NOVO_INTRO },
    '1mg': { novocare_self_pay: flat(349), trumprx: flat(349) },
    '2mg': { novocare_self_pay: flat(499), trumprx: flat(499) },
  },
  wegovy_injection: {
    '0.25mg': { novocare_self_pay: NOVO_INTRO, trumprx: NOVO_INTRO },
    '0.5mg': { novocare_self_pay: NOVO_INTRO, trumprx: NOVO_INTRO },
    '1mg': { novocare_self_pay: flat(349), trumprx: flat(349) },
    '1.7mg': { novocare_self_pay: flat(349), trumprx: flat(349) },
    '2.4mg': { novocare_self_pay: flat(349), trumprx: flat(349) },
  },
  wegovy_pill: {
    '1.5mg': { novocare_self_pay: flat(149) },
    '4mg': { novocare_self_pay: flat(199) },
    '9mg': { novocare_self_pay: flat(299) },
    '25mg': { novocare_self_pay: flat(299) },
  },
  foundayo: {
    '0.8mg': { lillydirect_self_pay: flat(149), trumprx: flat(149) },
    '2.5mg': { lillydirect_self_pay: [149, 149, 149, 199], trumprx: [149, 199, 199, 199] },
    '5.5mg': { lillydirect_self_pay: [199, 199, 199, 299], trumprx: [199, 299, 299, 299] },
    '9mg': { lillydirect_self_pay: flat(299), trumprx: flat(299) },
    '14.5mg': { lillydirect_self_pay: flat(299), trumprx: flat(299) },
    '17.2mg': { lillydirect_self_pay: flat(299), trumprx: flat(299) },
  },
};

const rank = (drug, dose, today) => rankPathways({ drug, dose, insurance: 'none' }, DATA, { today });
const pick = (drug, dose, pathway, today) => rank(drug, dose, today).find((r) => r.pathway === pathway);

test('the table covers every strength the tool offers', () => {
  const offered = Object.entries(DATA.drugs).flatMap(([drug, meta]) => meta.doses.map((dose) => `${drug} ${dose}`));
  const covered = Object.entries(EXPECTED).flatMap(([drug, doses]) => Object.keys(doses).map((dose) => `${drug} ${dose}`));
  assert.deepEqual(covered.sort(), offered.sort());
  assert.equal(covered.length, 31);
});

test('every strength shows its own price on each side of every end date', () => {
  for (const [drug, doses] of Object.entries(EXPECTED)) {
    for (const [dose, pathways] of Object.entries(doses)) {
      DAYS.forEach((today, i) => {
        const priced = rank(drug, dose, today).filter((r) => r.monthlyCost !== null);
        assert.deepEqual(
          Object.fromEntries(priced.map((r) => [r.pathway, r.monthlyCost])),
          Object.fromEntries(Object.entries(pathways).map(([pathway, prices]) => [pathway, prices[i]])),
          `${drug} ${dose} on ${today}`
        );
      });
    }
  }
});

test('the 12-month total counts only the fills the offer covers', () => {
  // Starting early enough for both introductory fills: 2 x 199 + 10 x 349.
  assert.equal(pick('ozempic', '0.5mg', 'novocare_self_pay', '2026-11-20').annualCost, 3888);
  // The second monthly fill would fall in January, after the offer: 199 + 11 x 349.
  assert.equal(pick('ozempic', '0.5mg', 'novocare_self_pay', '2026-12-24').annualCost, 4038);
  assert.equal(pick('ozempic', '0.5mg', 'novocare_self_pay', '2027-01-01').annualCost, 349 * 12);
  // Fills on Dec 31, Jan 31, Feb 28 and Mar 31 are all inside the reduction.
  assert.equal(pick('foundayo', '2.5mg', 'lillydirect_self_pay', '2026-12-31').annualCost, 4 * 149 + 8 * 199);
  assert.equal(pick('ozempic', '2mg', 'trumprx', '2026-12-31').annualCost, 499 * 12);
});

test('an offer is described while it runs and not mentioned after it ends', () => {
  const before = pick('wegovy_injection', '0.25mg', 'trumprx', '2026-12-31');
  assert.equal(before.priceTerms, 'first 2 monthly fills for new patients through December 31, 2026, then $349 per month');
  assert.ok(before.caveats.some((c) => /INTRODUCTORY/.test(c)));

  const after = pick('wegovy_injection', '0.25mg', 'trumprx', '2027-01-01');
  assert.equal(after.priceTerms, null);
  assert.ok(!after.caveats.some((c) => /INTRODUCTORY|\$199/.test(c)), JSON.stringify(after.caveats));
});

test('a dataset with an offer that has no end date is rejected', () => {
  const broken = structuredClone(DATA);
  delete broken.prices.find((p) => p.offer).offer.endsOn;
  assert.ok(validateDataset(broken).some((p) => /offer\.endsOn/.test(p)));
});
