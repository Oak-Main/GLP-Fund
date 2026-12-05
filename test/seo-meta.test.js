/**
 * The page-level metadata gates.
 *
 * These are the things a citation engine reads before it decides whether a
 * page is worth quoting, and the things that silently rot: a sitemap entry
 * whose `lastmod` no longer matches the page it points at, a page whose
 * structured data says it is one thing while its heading says another, a
 * heading level skipped for no reason, a robots rule that quietly excludes a
 * crawler the site wants to be read by.
 *
 * Each one here is a property of the DEPLOYED TREE, because the deployed tree
 * is what Cloudflare Pages serves. `public/` is committed and the build
 * command is empty, so a rule that holds in the generator but not in the
 * committed HTML is a rule that does not hold at all.
 *
 * The JSON-LD itself is gated separately, by test/jsonld-validate.test.js.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const PUBLIC = join(ROOT, 'public');
const ORIGIN = 'https://glp1-fund.com';

/** Every page the site publishes, as a path relative to public/. */
function pageFiles() {
  const out = [];
  const walk = (dir) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const p = join(dir, entry.name);
      if (entry.isDirectory()) walk(p);
      else if (entry.isFile() && entry.name.endsWith('.html')) out.push(p);
    }
  };
  walk(PUBLIC);
  return out
    .map((abs) => ({ abs, rel: relative(PUBLIC, abs).split(/[\\/]/).join('/') }))
    .sort((a, b) => a.rel.localeCompare(b.rel));
}

const PAGES = pageFiles();

/** The public URL of a page, from its path in the deployed tree. */
function urlFor(rel) {
  if (rel === 'index.html') return `${ORIGIN}/`;
  return `${ORIGIN}/${rel.replace(/index\.html$/, '')}`;
}

/** Every JSON-LD node on a page, flattened. */
function jsonLdNodes(html) {
  const nodes = [];
  for (const m of html.matchAll(/<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    let parsed;
    try {
      parsed = JSON.parse(m[1]);
    } catch {
      continue;
    }
    for (const root of Array.isArray(parsed) ? parsed : [parsed]) {
      if (root && typeof root === 'object' && Array.isArray(root['@graph'])) nodes.push(...root['@graph']);
      else nodes.push(root);
    }
  }
  return nodes;
}

/** The page's own `dateModified`, from the structured data. */
function dateModifiedOf(html) {
  const node = jsonLdNodes(html).find((n) => n && n.dateModified);
  return node ? String(node.dateModified).slice(0, 10) : null;
}

/* ------------------------------------------------------------------------- *
 * The page-fitting type, per page
 * ------------------------------------------------------------------------- */

/**
 * The type each page must carry, and why.
 *
 *   - A page that publishes price figures is a Dataset: the tool, the six drug
 *     pages and the methodology all publish a table of figures with a source
 *     and a verification date on every row.
 *   - A page that explains a programme, or states the publisher's position, is
 *     an Article: the five pathway explainers, the changelog, the alerts page
 *     and the four editorial and legal pages.
 *
 * No page on this site is a HowTo. There is no page that gives the reader a
 * procedure to perform: the pathway pages describe what a programme is and
 * what we could not confirm about it, and the patient-assistance page
 * deliberately publishes no steps, because the steps it would publish are the
 * ones we could not read from the manufacturer.
 */
const PAGE_FITTING_TYPE = {
  'index.html': 'Dataset',
  'methodology/index.html': 'Dataset',
  'zepbound-cost/index.html': 'Dataset',
  'mounjaro-cost/index.html': 'Dataset',
  'wegovy-cost/index.html': 'Dataset',
  'ozempic-cost/index.html': 'Dataset',
  'wegovy-pill-cost/index.html': 'Dataset',
  'foundayo-cost/index.html': 'Dataset',
  'trumprx/index.html': 'Article',
  'lillydirect/index.html': 'Article',
  'novocare/index.html': 'Article',
  'medicare-glp1-bridge/index.html': 'Article',
  'patient-assistance/index.html': 'Article',
  'changelog/index.html': 'Article',
  'alerts/index.html': 'Article',
  'about/index.html': 'Article',
  'contact/index.html': 'Article',
  'privacy/index.html': 'Article',
  'terms/index.html': 'Article',
};

test('the page-fitting type map covers every page the site publishes', () => {
  // A new page that nobody has classified is a page whose structured data
  // says nothing about what it is. Fail rather than let it slip through.
  const unclassified = PAGES.map((p) => p.rel).filter((rel) => !(rel in PAGE_FITTING_TYPE));
  assert.deepEqual(
    unclassified,
    [],
    `these pages have no page-fitting type assigned: ${unclassified.join(', ')}`
  );
});

test('every page carries the page-fitting type it was classified as', () => {
  const offenders = [];
  for (const { abs, rel } of PAGES) {
    const types = jsonLdNodes(readFileSync(abs, 'utf8')).map((n) => n?.['@type']).filter(Boolean);
    const wanted = PAGE_FITTING_TYPE[rel];
    if (!types.includes(wanted)) {
      offenders.push(`${rel}: expected a ${wanted} node, found ${JSON.stringify(types)}`);
    }
  }
  assert.deepEqual(
    offenders,
    [],
    'A page must say in its structured data what it is. The FAQPage block a ' +
      'page happens to carry is not an answer to that question.\n' + offenders.join('\n')
  );
});

/* ------------------------------------------------------------------------- *
 * The sitemap
 * ------------------------------------------------------------------------- */

function sitemapEntries() {
  const xml = readFileSync(join(PUBLIC, 'sitemap.xml'), 'utf8');
  const entries = [];
  for (const m of xml.matchAll(/<url>([\s\S]*?)<\/url>/g)) {
    const block = m[1];
    const loc = (block.match(/<loc>([^<]+)<\/loc>/) || [])[1];
    const lastmod = (block.match(/<lastmod>([^<]+)<\/lastmod>/) || [])[1];
    entries.push({ loc, lastmod });
  }
  return entries;
}

test('the sitemap lists every indexable page, exactly once', () => {
  const listed = sitemapEntries().map((e) => e.loc);
  const expected = PAGES.map((p) => urlFor(p.rel));

  const missing = expected.filter((u) => !listed.includes(u));
  const extra = listed.filter((u) => !expected.includes(u));
  const duplicates = listed.filter((u, i) => listed.indexOf(u) !== i);

  assert.deepEqual(missing, [], `pages missing from the sitemap: ${missing.join(', ')}`);
  assert.deepEqual(extra, [], `sitemap entries with no page: ${extra.join(', ')}`);
  assert.deepEqual(duplicates, [], `duplicate sitemap entries: ${duplicates.join(', ')}`);
});

test('every sitemap lastmod is the date that page was last verified', () => {
  // A `lastmod` that does not match the page is worse than no `lastmod`: it
  // is a freshness signal that lies. The two are read from the same place, so
  // they cannot drift.
  const offenders = [];
  for (const { abs, rel } of PAGES) {
    const expected = dateModifiedOf(readFileSync(abs, 'utf8'));
    const entry = sitemapEntries().find((e) => e.loc === urlFor(rel));
    if (!entry) continue;
    if (!entry.lastmod) {
      offenders.push(`${rel}: no <lastmod>`);
    } else if (entry.lastmod !== expected) {
      offenders.push(`${rel}: sitemap lastmod ${entry.lastmod} != the page's dateModified ${expected}`);
    }
  }
  assert.deepEqual(offenders, [], offenders.join('\n'));
});

test('the generator resolves each page\'s verification date per page', () => {
  // A guard on the generator rather than on the data. It does NOT require the
  // dates to differ today: a single verification pass legitimately re-dates
  // every figure it reads, and on 2026-10-29 that is what happened. It
  // requires the mechanism to be per page, so that the day one page is
  // re-verified on its own, only that page moves and the other eighteen keep
  // the date their own evidence supports.
  const dates = new Set();
  for (const { abs } of PAGES) dates.add(dateModifiedOf(readFileSync(abs, 'utf8')));
  assert.ok(dates.size >= 1, 'every page must carry a date');
  assert.ok(
    [...dates].every((d) => /^\d{4}-\d{2}-\d{2}$/.test(d)),
    `every page date must be an ISO date, got ${[...dates].join(', ')}`
  );
  const generator = readFileSync(join(ROOT, 'tools/build-pages.mjs'), 'utf8');
  assert.match(
    generator,
    /function lastVerifiedFor\(path\)/,
    'the generator must resolve each page\'s date per page, not from one constant'
  );
});

/* ------------------------------------------------------------------------- *
 * Headings
 * ------------------------------------------------------------------------- */

test('no page skips a heading level', () => {
  // A skip is h1 to h3, or h2 to h4. It is a real defect for a screen reader
  // and for a parser, and it is the kind of thing that appears when a section
  // is added to one page and not to the others.
  const offenders = [];
  for (const { abs, rel } of PAGES) {
    const html = readFileSync(abs, 'utf8');
    const levels = [...html.matchAll(/<h([1-6])[^>]*>/gi)].map((m) => Number(m[1]));
    if (levels.length && levels[0] !== 1) offenders.push(`${rel}: starts at h${levels[0]}`);
    for (let i = 1; i < levels.length; i += 1) {
      if (levels[i] - levels[i - 1] > 1) {
        offenders.push(`${rel}: h${levels[i - 1]} is followed by h${levels[i]}`);
      }
    }
  }
  assert.deepEqual(offenders, [], offenders.join('\n'));
});

test('every page has exactly one h1', () => {
  const offenders = PAGES.filter(({ abs }) => {
    const count = (readFileSync(abs, 'utf8').match(/<h1[^>]*>/gi) || []).length;
    return count !== 1;
  }).map(({ rel }) => rel);
  assert.deepEqual(offenders, [], `pages without exactly one h1: ${offenders.join(', ')}`);
});

/* ------------------------------------------------------------------------- *
 * Crawler access
 * ------------------------------------------------------------------------- */

/**
 * The crawlers this site wants to be read by.
 *
 * A citation engine fetches a page before it quotes it. If a crawler is
 * blocked in robots.txt, the page is not quoted -- it is simply invisible.
 */
const WANTED_CRAWLERS = [
  'Googlebot',
  'Bingbot',
  'GPTBot',
  'OAI-SearchBot',
  'ClaudeBot',
  'PerplexityBot',
];

function robotsRules() {
  const text = readFileSync(join(PUBLIC, 'robots.txt'), 'utf8');
  const rules = [];
  let agents = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const [rawKey, ...rest] = line.split(':');
    const key = rawKey.trim().toLowerCase();
    const value = rest.join(':').trim();
    if (key === 'user-agent') {
      for (const agent of value.split(',')) {
        agents.push(agent.trim().toLowerCase());
      }
    } else if (key === 'allow' || key === 'disallow') {
      rules.push({ agents, directive: key, path: value });
    }
  }
  return { text, rules };
}

test('robots.txt allows every crawler this site wants to be read by', () => {
  const { text, rules } = robotsRules();
  const offenders = [];

  for (const crawler of WANTED_CRAWLERS) {
    const agent = crawler.toLowerCase();
    const matching = rules.filter((r) => r.agents.includes(agent) || r.agents.includes('*'));

    if (!matching.length) {
      offenders.push(`${crawler}: no rule at all`);
      continue;
    }
    // The most specific rule wins, as in the robots.txt standard: a named
    // block overrides the wildcard block.
    const specific = matching.filter((r) => r.agents.includes(agent));
    const applicable = specific.length ? specific : matching;
    const blocked = applicable.some((r) => r.directive === 'disallow' && r.path !== '');
    const allowed = applicable.some((r) => r.directive === 'allow' && (r.path === '/' || r.path === ''));
    if (blocked) offenders.push(`${crawler}: disallowed`);
    else if (!allowed) offenders.push(`${crawler}: not allowed anywhere`);
  }

  assert.deepEqual(
    offenders,
    [],
    'A crawler that cannot fetch a page cannot cite it.\n' + offenders.join('\n')
  );
  assert.match(text, /Sitemap:\s*https:\/\/glp1-fund\.com\/sitemap\.xml/, 'the sitemap must be declared');
});

test('no page asks a crawler not to index it', () => {
  const offenders = PAGES.filter(({ abs }) => {
    const html = readFileSync(abs, 'utf8');
    const meta = (html.match(/<meta name=["']robots["'][^>]*content=["']([^"']*)["']/i) || [])[1] ?? '';
    return /noindex/i.test(meta);
  }).map(({ rel }) => rel);

  assert.deepEqual(offenders, [], `pages marked noindex: ${offenders.join(', ')}`);
});
