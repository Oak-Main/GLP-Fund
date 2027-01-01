/**
 * The only file in this project that touches the DOM.
 *
 * Everything it renders comes from the pure engine and the pure view layer, so
 * this file contains no monetary logic and no eligibility logic. If a price
 * looks wrong, it is not wrong here.
 *
 * NO PERSISTENCE. The medication, insurance situation and dose the visitor
 * selects are health information. They live in this module's local variables for
 * the lifetime of the page and nowhere else: no localStorage, no sessionStorage,
 * no cookie, no query string, no beacon, no analytics event. The only network
 * write this site performs anywhere is the alert-list email capture, which the
 * visitor initiates explicitly. test/integrity.test.js fails the build if a
 * storage API appears in this directory.
 */

import { DATA_FILE } from '../../engine/config.js';
import { rankPathways, suppressedPathways, overallStaleness, savingsSummary } from '../../engine/pricing.js';
import {
  renderResults,
  renderDrugOptions,
  renderDoseOptions,
  renderInsuranceOptions,
} from './render.js';

/** Ephemeral selection state. Never written anywhere. */
const selection = { drug: '', insurance: '', dose: 'any' };

/** Lightweight fallback poll interval in case OS sleep or tab throttling skips a midnight timer. */
const DATE_POLL_INTERVAL_MS = 60_000;
const MAX_MIDNIGHT_DELAY_MS = 25 * 3600 * 1000;

let dataset = null;
let loadFailed = false;
let lastRenderedDate = null;
let midnightTimer = null;
let checkInterval = null;
let lifecycleBound = false;

const el = {
  form: document.querySelector('[data-tool-form]'),
  drug: document.querySelector('[data-input="drug"]'),
  insurance: document.querySelector('[data-input="insurance"]'),
  dose: document.querySelector('[data-input="dose"]'),
  results: document.querySelector('[data-results]'),
};

/**
 * Format a Date as YYYY-MM-DD in the visitor's own timezone, or null if the
 * clock value is invalid.
 *
 * Local rather than UTC deliberately: staleness and offer dates are read in
 * the visitor's local calendar, and published summary terms do not state a
 * universal UTC cutoff clock time.
 *
 * @param {Date} [now]
 * @returns {string|null}
 */
export function formatLocalDate(now = new Date()) {
  if (!(now instanceof Date) || Number.isNaN(now.getTime())) return null;
  const pad = (n) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

/**
 * Milliseconds until the next local calendar midnight (DST-aware), or null if
 * the supplied Date is invalid.
 *
 * @param {Date} [now]
 * @returns {number|null}
 */
export function msUntilNextLocalMidnight(now = new Date()) {
  if (!(now instanceof Date) || Number.isNaN(now.getTime())) return null;
  const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 0, 0);
  const diff = next.getTime() - now.getTime();
  if (!Number.isFinite(diff)) return null;
  return Math.max(1, Math.min(diff, MAX_MIDNIGHT_DELAY_MS));
}

function today() {
  return formatLocalDate(new Date());
}

/**
 * Fail closed if recalculation on a date change fails or the system clock is
 * invalid: remove any previously rendered price from screen without resetting
 * the visitor's selections or requesting new provider data.
 */
function invalidateStaleResults() {
  lastRenderedDate = null;
  if (!el.results) return;
  el.results.innerHTML = `
    <div class="banner banner--urgent" role="alert">
      <span>
        <strong>Displayed prices could not be refreshed for the current date.</strong>
        Do not rely on a previously shown introductory or monthly price. Check
        <a href="/methodology/">our sources</a> directly, or reload this page.
      </span>
    </div>`;
}

function scheduleNextMidnight() {
  if (midnightTimer !== null) {
    clearTimeout(midnightTimer);
    midnightTimer = null;
  }
  const delay = msUntilNextLocalMidnight(new Date());
  if (delay === null || typeof setTimeout !== 'function') return;
  midnightTimer = setTimeout(() => {
    midnightTimer = null;
    refreshIfDateChanged();
    scheduleNextMidnight();
  }, delay);
  midnightTimer?.unref?.();
}

/**
 * Re-evaluate already-loaded pricing data when the local calendar date changes
 * (midnight rollover, background/foreground return, or clock adjustment)
 * without restarting the calculator or requesting new provider data.
 */
function refreshIfDateChanged() {
  if (!dataset || loadFailed) return;
  if (!selection.drug || !selection.insurance) return;
  const currentDate = today();
  if (!currentDate) {
    invalidateStaleResults();
    return;
  }
  if (lastRenderedDate === null || currentDate !== lastRenderedDate) {
    render();
  }
}

function onResume() {
  refreshIfDateChanged();
  scheduleNextMidnight();
}

function bindDateLifecycle() {
  if (lifecycleBound) return;
  lifecycleBound = true;

  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) onResume();
  });
  if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
    window.addEventListener('focus', onResume);
    window.addEventListener('pageshow', onResume);
  }
  scheduleNextMidnight();
  if (typeof setInterval === 'function') {
    checkInterval = setInterval(refreshIfDateChanged, DATE_POLL_INTERVAL_MS);
    checkInterval?.unref?.();
  }
}

/**
 * Render the current selection, or a prompt if it is incomplete.
 *
 * Results replace the region's contents wholesale rather than being patched.
 * With at most a dozen cards that is cheaper than diffing, and it makes it
 * impossible for a stale price to survive a re-render.
 */
function render() {
  if (!el.results || loadFailed) return;

  if (!dataset) {
    el.results.innerHTML =
      '<div class="empty"><p>Loading verified pricing data.</p></div>';
    return;
  }

  if (!selection.drug || !selection.insurance) {
    lastRenderedDate = null;
    el.results.innerHTML = `
      <div class="empty">
        <p>Choose your medication and your insurance situation to see every
        pathway ranked by what you would actually pay this month.</p>
      </div>`;
    return;
  }

  const currentDate = today();
  if (!currentDate) {
    invalidateStaleResults();
    return;
  }

  const input = {
    drug: selection.drug,
    dose: selection.dose,
    insurance: selection.insurance,
  };
  const options = { today: currentDate };

  try {
    const results = rankPathways(input, dataset, options);
    const hidden = suppressedPathways(input, dataset, options);
    const summary = savingsSummary(results, dataset, { drug: selection.drug, today: options.today });

    el.results.innerHTML = renderResults({
      results,
      hidden,
      summary,
      drugMeta: dataset.drugs[selection.drug],
      staleness: overallStaleness(results),
      today: options.today,
    });
    const previousDate = lastRenderedDate;
    lastRenderedDate = currentDate;
    if (lifecycleBound && previousDate !== currentDate) {
      scheduleNextMidnight();
    }
  } catch {
    invalidateStaleResults();
  }
}

/** Repopulate the dose selector for the chosen drug. */
function syncDoseOptions() {
  if (!el.dose) return;

  if (!selection.drug) {
    el.dose.innerHTML = '<option value="any">Select a medication first</option>';
    el.dose.disabled = true;
    return;
  }

  el.dose.disabled = false;
  el.dose.innerHTML = renderDoseOptions(dataset, selection.drug);
  // A dose from a previous drug is meaningless for this one.
  selection.dose = 'any';
  el.dose.value = 'any';
}

/**
 * Build a deterministic structured JSON payload for WebMCP agent invocation.
 * Reads from the exact same pure engine functions as the visible DOM render so
 * numbers, suppressions, caveats, and verification dates can never drift.
 *
 * @param {{ drug: string, dose: string, insurance: string }} input
 */
function buildAgentResponse(input) {
  const evaluatedOn = today();
  if (!evaluatedOn) {
    return {
      status: 'error',
      evaluatedOn: null,
      message: 'Displayed prices could not be refreshed for the current date.',
      pathways: [],
      suppressed: [],
    };
  }
  if (loadFailed) {
    return {
      status: 'error',
      evaluatedOn,
      message: 'Pricing data could not be loaded.',
      pathways: [],
      suppressed: [],
    };
  }
  if (!dataset) {
    return { status: 'loading', evaluatedOn, pathways: [], suppressed: [] };
  }
  if (!input.drug || !input.insurance || !dataset.drugs?.[input.drug]) {
    return {
      status: 'incomplete',
      asOf: dataset.generatedAt ?? evaluatedOn,
      evaluatedOn,
      message: 'Select a medication and insurance situation to compare verified GLP-1 payment pathways.',
      pathways: [],
      suppressed: [],
    };
  }
  const options = { today: evaluatedOn };
  const results = rankPathways(input, dataset, options);
  const hidden = suppressedPathways(input, dataset, options);
  const summary = savingsSummary(results, dataset, { drug: input.drug, today: evaluatedOn });
  const drugMeta = dataset.drugs[input.drug];
  return {
    status: 'ok',
    asOf: dataset.generatedAt ?? evaluatedOn,
    evaluatedOn,
    medication: {
      id: input.drug,
      label: drugMeta.label,
      genericName: drugMeta.genericName,
      manufacturer: drugMeta.manufacturer,
      indication: drugMeta.indication,
    },
    insurance: input.insurance,
    dose: input.dose || 'any',
    overallStaleness: overallStaleness(results),
    pathways: results.map((r) => ({
      pathway: r.pathway,
      label: r.pathwayLabel,
      doseOrTier: r.doseOrTier,
      monthlyCost: r.monthlyCost,
      annualCost: r.annualCost,
      displayCost: r.displayCost,
      displayAnnualCost: r.displayAnnualCost,
      priceTerms: r.priceTerms,
      ongoingMonthlyCost: r.ongoingMonthlyCost,
      offerEndsOn: r.offerEndsOn,
      confidence: r.confidence,
      verifiedDate: r.verifiedDate,
      staleness: r.staleness,
      sourceUrl: r.sourceUrl,
      officialUrl: r.officialUrl,
      caveats: r.caveats,
      eligibilityNotes: r.eligibilityNotes,
    })),
    suppressed: hidden.map((h) => ({
      pathway: h.pathway,
      label: h.pathwayLabel,
      suppressedBy: h.suppressedBy,
      reason: h.suppressionReason,
    })),
    savingsSummary: summary,
  };
}

function bind() {
  if (!el.form) return;

  el.drug?.addEventListener('change', (event) => {
    selection.drug = event.target.value;
    syncDoseOptions();
    render();
  });

  el.insurance?.addEventListener('change', (event) => {
    selection.insurance = event.target.value;
    render();
  });

  el.dose?.addEventListener('change', (event) => {
    selection.dose = event.target.value || 'any';
    render();
  });

  // The form has no server action. It is a grouping element for three selects,
  // and a stray Enter keypress must not navigate away from a filled-in result.
  // When invoked explicitly by a WebMCP agent, return deterministic JSON via
  // SubmitEvent.respondWith() matching the exact rendered results.
  el.form.addEventListener('submit', (event) => {
    event.preventDefault();
    if (el.drug && el.drug.value !== selection.drug) {
      selection.drug = el.drug.value;
      syncDoseOptions();
    }
    if (el.insurance) selection.insurance = el.insurance.value;
    if (el.dose && el.dose.value) selection.dose = el.dose.value;
    render();

    if (event.agentInvoked && typeof event.respondWith === 'function') {
      const payload = buildAgentResponse({
        drug: selection.drug,
        dose: selection.dose || 'any',
        insurance: selection.insurance,
      });
      event.respondWith(Promise.resolve(payload));
    }
  });
}

async function init() {
  if (el.drug) el.drug.innerHTML = renderDrugOptions({ drugs: {} });
  if (el.insurance) el.insurance.innerHTML = renderInsuranceOptions();

  bind();
  bindDateLifecycle();
  render();

  try {
    const response = await fetch(DATA_FILE, { cache: 'no-cache' });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    dataset = await response.json();
    loadFailed = false;
  } catch (error) {
    // Never a blank screen and never a silent failure. A visitor standing in a
    // pharmacy must be told to go to the source rather than left guessing.
    loadFailed = true;
    lastRenderedDate = null;
    if (el.results) {
      el.results.innerHTML = `
        <div class="empty">
          <p><strong>Pricing data could not be loaded.</strong></p>
          <p>Do not assume a price from this page. Check
          <a href="/methodology/">our sources</a> directly, or reload.</p>
        </div>`;
    }
    return;
  }

  if (el.drug) {
    el.drug.innerHTML = renderDrugOptions(dataset);
    el.drug.value = selection.drug;
  }
  syncDoseOptions();
  render();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init, { once: true });
} else {
  init();
}
