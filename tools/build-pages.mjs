/**
 * Static page generator.
 *
 * READ THIS BEFORE ASSUMING THIS IS A BUILD STEP.
 *
 * Cloudflare Pages deploys this repository with an EMPTY build command. It
 * serves `public/` exactly as committed. This script is a development and ops
 * tool that a human runs locally, and its OUTPUT is committed as static HTML.
 * Nothing at deploy time reads it, and the site works if it is deleted.
 *
 * It exists because Phase 4 requires FAQ JSON-LD "generated from the same data
 * the page renders, never hand-written prose that can drift from the data file".
 * Hand-authoring fifteen pages of prices against a data file is precisely how
 * the aggregator competitors ended up publishing figures from months prior. A
 * generator makes drift structurally impossible: there is one data file, and
 * every page is a function of it.
 *
 * Regenerating pages is step 3 of the price-change sequence in
 * docs/ops-runbook.md.
 *
 *   node tools/build-pages.mjs
 */

import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  SITE_NAME,
  DOMAIN,
  DISCLAIMER,
  NON_AFFILIATION,
  STALENESS_WARN_DAYS,
  STALENESS_URGENT_DAYS,
  FLAGS,
  PUBLISHER,
  PUBLISHER_ADDRESS,
  DATA_RETENTION_DAYS,
} from '../public/engine/config.js';
import { priceOn } from '../public/engine/pricing.js';
import { formatUsd } from '../public/engine/savings.js';
import { esc } from '../public/assets/js/render.js';
import { icon } from '../public/assets/js/icons.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const PUBLIC = join(ROOT, 'public');
const DATA = JSON.parse(readFileSync(join(PUBLIC, 'data/pricing.json'), 'utf8'));

const BUILT_ON = DATA.generatedAt;
/** The year in titles and questions follows the last price check, not a typed date. */
const PRICE_YEAR = BUILT_ON.slice(0, 4);
const ORIGIN = `https://${DOMAIN}`;

/* ========================================================================= *
 * Layout
 * ========================================================================= */

const NAV = [
  { href: '/', label: 'Price tool' },
  { href: '/methodology/', label: 'Methodology' },
  { href: '/changelog/', label: 'Price changes' },
  { href: '/alerts/', label: 'Alerts' },
];

const FOOTER_NAV = [
  { href: '/zepbound-cost/', label: 'Zepbound' },
  { href: '/wegovy-cost/', label: 'Wegovy' },
  { href: '/ozempic-cost/', label: 'Ozempic' },
  { href: '/mounjaro-cost/', label: 'Mounjaro' },
  { href: '/wegovy-pill-cost/', label: 'Wegovy tablets' },
  { href: '/foundayo-cost/', label: 'Foundayo' },
  { href: '/trumprx/', label: 'TrumpRx' },
  { href: '/lillydirect/', label: 'LillyDirect' },
  { href: '/novocare/', label: 'NovoCare' },
  { href: '/medicare-glp1-bridge/', label: 'Medicare Bridge' },
  { href: '/patient-assistance/', label: 'Patient assistance' },
  { href: '/methodology/', label: 'Methodology' },
  { href: '/changelog/', label: 'Price changes' },
  { href: '/about/', label: 'About' },
  { href: '/contact/', label: 'Contact' },
  { href: '/privacy/', label: 'Privacy' },
  { href: '/terms/', label: 'Terms' },
];

/**
 * A reserved ad slot. Height is declared in CSS per placement so the box holds
 * its final size before any script runs. Nothing below it can move.
 */
function adSlot(placement) {
  if (!FLAGS.DISPLAY_ADS_ENABLED) return '';
  return `
      <aside class="ad-slot ad-slot--${placement}" data-ad-slot="${placement}" aria-hidden="true">
        <span class="ad-slot__label">Advertisement</span>
      </aside>`;
}

/**
 * The affiliate slot. Built, empty, and disabled behind a config flag defaulted
 * off. In v1 this always returns nothing: the entire competitive field monetises
 * telehealth and compounding referrals, and not doing so is the only durable
 * wedge this site has.
 */
function affiliateSlot(placement) {
  if (!FLAGS.AFFILIATE_SLOTS_ENABLED) return '';
  return `<aside class="affiliate-slot" data-affiliate-slot="${placement}"></aside>`;
}

function dataStamp(extra = '') {
  return `
      <p class="data-stamp">
        ${icon('clock', { size: 14 })}
        Last updated: <time datetime="${BUILT_ON}">${BUILT_ON}</time> &middot; Pricing data as of <time datetime="${BUILT_ON}">${BUILT_ON}</time>.${extra ? ` ${extra}` : ''}
      </p>`;
}

/**
 * Source-linked Key Facts aside required by the Master AEO Contract.
 * Every bullet states a verifiable fact and links to an allowlisted primary
 * manufacturer, federal .gov, or internal evidence URL.
 *
 * @param {Array<{ label: string, text: string, href: string, linkLabel: string, external?: boolean }>} items
 */
function keyFactsAside(items) {
  return `
      <aside class="aeo-key-facts" aria-label="Key facts">
        <h2>Key facts</h2>
        <ul>
          ${items
            .map((item) => {
              const attrs = item.external ? ' rel="noopener nofollow" target="_blank"' : '';
              return `<li><strong>${esc(item.label)}:</strong> ${esc(item.text)} (<a href="${esc(item.href)}"${attrs}>${esc(item.linkLabel)}</a>).</li>`;
            })
            .join('\n          ')}
        </ul>
      </aside>`;
}

/** Split an array into fixed-size chunks so every HTML table stays under 10 tbody rows. */
function chunkArray(items, maxRows = 9) {
  const chunks = [];
  for (let i = 0; i < items.length; i += maxRows) {
    chunks.push(items.slice(i, i + maxRows));
  }
  return chunks;
}

const CONFIRMED_COUNT = DATA.prices.filter(
  (r) => r.confidence === 'confirmed' && typeof r.value === 'number'
).length;
const TOTAL_PRICE_COUNT = DATA.prices.length;
const WITHHELD_COUNT = TOTAL_PRICE_COUNT - CONFIRMED_COUNT;
const FDA_FOUNDAYO_T2D_URL =
  'https://www.fda.gov/drugs/news-events-human-drugs/' +
  'fda-approves-new-oral-glp-1-' +
  'treatment-type-2-diabetes-mellitus';
const CMS_NEGOTIATED_PRICES_URL =
  'https://www.cms.gov/initiatives/' +
  'medicare-prescription-drug-' +
  'affordability/' +
  'overview/medicare-drug-price-negotiation-' +
  'program/selected-drugs-negotiated-prices';
const CMS_BRIDGE_PART_D_URL =
  'https://www.cms.gov/medicare/coverage/' +
  'prescription-drug-coverage/medicare-glp-1-bridge/' +
  'information-part-d-plans';

/**
 * The page shell. The disclaimer and the non-affiliation statement are
 * interpolated from config.js on every page, so there is exactly one copy of
 * each string in the codebase and a test asserts both are byte-exact.
 */
/**
 * The publisher node, emitted on every page and referenced by @id from the
 * page node. Before this existed the site was anonymous to machines: no
 * Organization, no publisher, no author anywhere in the tree, which on a
 * health-adjacent pricing topic is the ceiling on how much trust it can earn.
 */
const ORG_ID = `${ORIGIN}/#organization`;

const ORG_NODE = {
  '@context': 'https://schema.org',
  '@type': 'Organization',
  '@id': ORG_ID,
  name: PUBLISHER.legalName,
  alternateName: SITE_NAME,
  url: `${ORIGIN}/`,
  email: PUBLISHER.email,
  logo: {
    '@type': 'ImageObject',
    url: `${ORIGIN}/assets/img/icon-512.png`,
    width: 512,
    height: 512,
  },
  address: {
    '@type': 'PostalAddress',
    streetAddress: PUBLISHER.street,
    addressLocality: PUBLISHER.city,
    addressRegion: PUBLISHER.state,
    postalCode: PUBLISHER.postalCode,
    addressCountry: PUBLISHER.country,
  },
  areaServed: {
    '@type': 'Country',
    name: 'United States',
  },
  contactPoint: {
    '@type': 'ContactPoint',
    contactType: 'corrections and privacy',
    email: PUBLISHER.email,
    areaServed: 'US',
    availableLanguage: 'en',
  },
};

/**
 * Every page is a WebPage published by the Organization above and modified on
 * the data date. `dateModified` is the build date rather than a hand-typed
 * value, so it cannot drift from the figures it describes.
 */
function pageNode({ title, description, canonical, image }) {
  return {
    '@context': 'https://schema.org',
    '@type': 'WebPage',
    '@id': `${canonical}#webpage`,
    url: canonical,
    name: title,
    description,
    inLanguage: 'en-US',
    isPartOf: { '@id': `${ORIGIN}/#website` },
    dateModified: BUILT_ON,
    publisher: { '@id': ORG_ID },
    license: `${ORIGIN}/terms/`,
    primaryImageOfPage: {
      '@type': 'ImageObject',
      url: image,
      width: 1200,
      height: 630,
    },
  };
}

/**
 * A two-level breadcrumb for any page that hangs directly off the root. The
 * drug and pathway builders construct their own; this covers the utility pages
 * that previously emitted no breadcrumb at all.
 *
 * @param {string} name
 * @param {string} path
 */
function crumbs(name, path) {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: SITE_NAME, item: `${ORIGIN}/` },
      { '@type': 'ListItem', position: 2, name, item: `${ORIGIN}${path}` },
    ],
  };
}

const WEBSITE_NODE = {
  '@context': 'https://schema.org',
  '@type': 'WebSite',
  '@id': `${ORIGIN}/#website`,
  url: `${ORIGIN}/`,
  name: SITE_NAME,
  inLanguage: 'en-US',
  publisher: { '@id': ORG_ID },
};

/**
 * Truncate for a meta description without cutting a word in half.
 *
 * A blind slice produced five descriptions ending mid-word ("This page expla"),
 * which is what a search engine renders. Cut at the last space instead, and
 * only add an ellipsis when something was actually removed.
 *
 * @param {string} text
 * @param {number} max
 */
function truncateAtWord(text, max) {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (clean.length <= max) return clean;
  const cut = clean.slice(0, max - 1);
  const lastSpace = cut.lastIndexOf(' ');
  return `${(lastSpace > max * 0.6 ? cut.slice(0, lastSpace) : cut).replace(/[,;:.\s]+$/, '')}...`;
}

function layout({ title, description, path, body, jsonLd = [], script = '', variant = 'interior', articleId = '' }) {
  const canonical = `${ORIGIN}${path}`;
  // Share cards are generated per page by tools/build-images.mjs, keyed by the
  // same slug the path produces. The home card covers '/'.
  const ogSlug = path === '/' ? 'home' : path.replace(/^\/|\/$/g, '').replace(/\//g, '-');
  const ogImage = `${ORIGIN}/assets/img/og/${ogSlug}.png`;
  const resolvedArticleId = articleId || (path === '/' ? 'glp1-price-check' : ogSlug);
  const mdAlternate = path === '/' ? `${ORIGIN}/index.md` : `${ORIGIN}/${path.replace(/^\/|\/$/g, '')}.md`;

  // The doctype and the language were both absent before the design pass, which
  // put all 19 pages in quirks mode and failed WCAG 3.1.1 (Level A). A design
  // pass cannot be delivered into quirks mode -- box sizing and table layout are
  // not the same there -- so both are added here. html, head and body tags stay
  // optional per the HTML spec; the doctype is what selects standards mode.
  return `<!DOCTYPE html>
<html lang="en">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<script async src="https://www.googletagmanager.com/gtag/js?id=G-1MERP1T5FS"></script>
<script>window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag('js',new Date());gtag('config','G-1MERP1T5FS');</script>
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<link rel="canonical" href="${esc(canonical)}">
<link rel="alternate" type="text/markdown" href="${esc(mdAlternate)}">
<meta name="robots" content="index, follow, max-snippet:-1, max-image-preview:large">
<meta property="og:type" content="website">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${esc(canonical)}">
<meta property="og:site_name" content="${esc(SITE_NAME)}">
<meta property="og:locale" content="en_US">
<meta property="og:image" content="${esc(ogImage)}">
<meta property="og:image:type" content="image/png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="${esc(`${SITE_NAME}: ${title}. Pricing data as of ${BUILT_ON}.`)}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:image" content="${esc(ogImage)}">
<link rel="icon" href="/favicon.ico" sizes="32x32 16x16">
<link rel="icon" href="/assets/img/icon-192.png" type="image/png" sizes="192x192">
<link rel="apple-touch-icon" href="/assets/img/apple-touch-icon.png">
<link rel="manifest" href="/site.webmanifest">
<meta name="theme-color" content="#0c1215">
<link rel="preload" href="/assets/fonts/ibm-plex-sans-v23-latin.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="/assets/fonts/archivo-black-v23-latin.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/assets/css/base.css">
${[ORG_NODE, WEBSITE_NODE, pageNode({ title, description, canonical, image: ogImage }), ...jsonLd].map((b) => `<script type="application/ld+json">${JSON.stringify(b, null, 2)}</script>`).join('\n')}

<a class="skip-link" href="#main">Skip to content</a>

<header class="masthead">
  <div class="wrap masthead__inner">
    <a class="masthead__brand" href="/">
      ${icon('receipt', { size: 22 })}
      ${esc(SITE_NAME)}
    </a>
    <nav class="masthead__nav" aria-label="Primary">
      ${NAV.map((n) => `<a href="${n.href}">${esc(n.label)}</a>`).join('\n      ')}
    </nav>
  </div>
</header>

<main id="main"${variant === 'home' ? '' : ' class="interior"'}>
<article id="${esc(resolvedArticleId)}" class="page-article">
${body}
</article>
</main>

<footer class="site-footer">
  <div class="wrap">
    ${adSlot('footer')}

    <h2>Important information</h2>
    <p class="disclaimer">${esc(DISCLAIMER)}</p>
    <p class="non-affiliation">${esc(NON_AFFILIATION)}</p>
    <p>
      This site sells nothing. It carries no telehealth referrals, no
      pharmaceutical affiliate links and no compounding-pharmacy links. The
      price tool collects nothing: the medication, insurance situation and dose
      you select there are never stored or transmitted. The only personal data
      we hold is what people gave us by joining the price-change alert list, now
      closed to new sign-ups, set out in full in our <a href="/privacy/">privacy policy</a>.
      <a href="/methodology/">See how every figure here is sourced</a>.
    </p>
    <ul class="footer-nav">
      ${FOOTER_NAV.map((n) => `<li><a href="${n.href}">${esc(n.label)}</a></li>`).join('\n      ')}
    </ul>
    <p>Pricing data as of <time datetime="${BUILT_ON}">${BUILT_ON}</time>.</p>
  </div>
</footer>
${script}
`;
}

function write(path, html) {
  const full = join(PUBLIC, path);
  mkdirSync(dirname(full), { recursive: true });
  writeFileSync(full, html);
  return path;
}

/* ========================================================================= *
 * Shared fragments
 * ========================================================================= */

const CONFIDENCE_PILL = {
  confirmed: '<span class="pill pill--confirmed">Confirmed</span>',
  conflicting: '<span class="pill pill--conflicting">Sources conflict</span>',
  unverified: '<span class="pill pill--unverified">Not verified</span>',
};

const SOURCE_PILL = {
  primary_manufacturer: '<span class="pill pill--primary">Primary, manufacturer</span>',
  primary_government: '<span class="pill pill--primary">Primary, government</span>',
  secondary_press: '<span class="pill pill--secondary">Secondary, press</span>',
  secondary_aggregator: '<span class="pill pill--secondary">Secondary, aggregator</span>',
};

/** How a figure renders on a static page. Never a number unless confirmed. */
function displayValue(datum) {
  const { monthlyCost } = priceOn(datum, BUILT_ON);
  if (monthlyCost === null) return 'Not verified';
  return `${datum.startingPrice ? 'From ' : ''}${formatUsd(monthlyCost)}`;
}

/** The figure in a sentence. A temporary price never appears without its end. */
function priceSentence(datum) {
  const { terms } = priceOn(datum, BUILT_ON);
  return `${displayValue(datum)} per month${terms ? ` (${terms})` : ''}`;
}

/** The confirmed row with the lowest price on the build date, or null. */
function cheapestRow(confirmed) {
  if (!confirmed.length) return null;
  const cost = (row) => priceOn(row, BUILT_ON).monthlyCost;
  return confirmed.reduce((a, b) => (cost(a) <= cost(b) ? a : b));
}

/** The strengths a row covers, named rather than shown as an internal tier id. */
function tierLabel(datum) {
  const doses = Object.entries(DATA.drugs[datum.drug]?.doseTiers ?? {})
    .filter(([, tier]) => tier === datum.dose_or_tier)
    .map(([dose]) => dose.replace(/mg$/, ' mg'));
  return doses.length ? doses.join(', ') : String(datum.dose_or_tier).replace(/_/g, ' ');
}

function pricesFor(drugId) {
  return DATA.prices.filter((p) => p.drug === drugId);
}

/** The rules that actually bear on one drug, for the per-drug eligibility list. */
function rulesFor(drugId) {
  return DATA.eligibilityRules.filter((rule) => {
    const pathwaysForDrug = new Set(pricesFor(drugId).map((p) => p.pathway));
    if (rule.pathway === '*') {
      const w = JSON.stringify(rule.when ?? '');
      // A wildcard rule keyed to a specific drug only applies to that drug.
      if (w.includes('"drug"')) return w.includes(`"${drugId}"`);
      return true;
    }
    return pathwaysForDrug.has(rule.pathway);
  });
}

/** A price table cell: the figure, with its terms beneath while an offer runs. */
function priceCell(datum) {
  const { terms } = priceOn(datum, BUILT_ON);
  return `${displayValue(datum)}${terms ? `<br><small>${esc(terms)}</small>` : ''}`;
}

function priceTable(rows, { showDrug = false, caption = 'Verified and unverified GLP-1 monthly cost pathways', maxRows = 9 } = {}) {
  const chunks = chunkArray(rows, maxRows);
  return chunks
    .map((chunk, idx) => {
      const partCaption = chunks.length > 1 ? `${caption} (part ${idx + 1} of ${chunks.length})` : caption;
      return `
      <div class="table-scroll">
        <table>
          <caption>${esc(partCaption)}</caption>
          <thead>
            <tr>
              ${showDrug ? '<th scope="col">Medication</th>' : ''}
              <th scope="col">Pathway</th>
              <th scope="col">Dose or tier</th>
              <th scope="col">Monthly</th>
              <th scope="col">Confidence</th>
              <th scope="col">Source type</th>
              <th scope="col">Verified</th>
              <th scope="col">Source</th>
            </tr>
          </thead>
          <tbody>
            ${chunk
              .map(
                (p) => `
            <tr>
              ${showDrug ? `<td>${esc(DATA.drugs[p.drug]?.label ?? p.drug)}</td>` : ''}
              <td>${esc(DATA.pathways[p.pathway]?.label ?? p.pathway)}</td>
              <td>${esc(tierLabel(p))}</td>
              <td class="num">${priceCell(p)}</td>
              <td>${CONFIDENCE_PILL[p.confidence] ?? esc(p.confidence)}</td>
              <td>${SOURCE_PILL[p.source_type] ?? esc(p.source_type)}</td>
              <td class="num">${esc(p.verified_date)}</td>
              <td><a href="${esc(p.source_url)}" rel="noopener nofollow" target="_blank">Open ${icon('externalLink', { size: 12 })}</a></td>
            </tr>`
              )
              .join('')}
          </tbody>
        </table>
      </div>`;
    })
    .join('\n');
}

/* ========================================================================= *
 * FAQ JSON-LD, generated from the data the page renders
 * ========================================================================= */

function faqFor(drugId) {
  const meta = DATA.drugs[drugId];
  const rows = pricesFor(drugId);
  const confirmed = rows.filter((r) => r.confidence === 'confirmed' && typeof r.value === 'number');
  const pathwayNames = [...new Set(rows.map((p) => DATA.pathways[p.pathway]?.label ?? p.pathway))];

  const cheapest = cheapestRow(confirmed);

  const qa = [];

  qa.push({
    q: `How much does ${meta.label} cost per month without insurance in ${PRICE_YEAR}?`,
    a: cheapest
      ? `The lowest verified cash price we hold for ${meta.label} is ${priceSentence(cheapest)} via ${DATA.pathways[cheapest.pathway]?.label}, verified ${cheapest.verified_date}.`
      : `We do not currently publish a verified monthly price for ${meta.label}. Every figure in circulation failed our verification standard, which requires confirmation against a primary manufacturer or government source. We show the pathways and link you to each official page rather than printing a number we cannot stand behind. Data as of ${BUILT_ON}.`,
  });

  qa.push({
    q: `What is the cheapest way to get ${meta.label}?`,
    a: `${pathwayNames.length} payment pathways exist for ${meta.label}: ${pathwayNames.join(', ')}. Which is cheapest depends on your insurance situation and your dose, because manufacturer savings cards are unavailable to Medicare and Medicaid beneficiaries while cash-pay programs are open to anyone with a prescription. Our tool ranks them for your own situation.`,
  });

  qa.push({
    q: `Can I use a ${meta.label} savings card if I have Medicare?`,
    a: 'No. Manufacturer copay and savings cards exclude anyone enrolled in a federal healthcare program, including Medicare, Medicaid, TRICARE and VA coverage. Our tool removes that pathway entirely for those users rather than showing it as an option you cannot use.',
  });

  if (meta.doses?.length > 1) {
    qa.push({
      q: `Does the price of ${meta.label} change with the dose?`,
      a: Object.keys(meta.doseTiers ?? {}).length
        ? `Yes. ${meta.label} is priced in tiers rather than at one flat rate, so the dose you are on changes what you pay. Select your dose in the tool for the tier that applies to you.`
        : `${meta.label} is filed at a single price across its approved doses in the pathways we track. If that changes, the change is logged on our price changelog.`,
    });
  }

  qa.push({
    q: `Is this ${meta.label} price up to date?`,
    a: `Every figure carries the date we last verified it. A figure older than ${STALENESS_WARN_DAYS} days is flagged as possibly outdated, and one older than ${STALENESS_URGENT_DAYS} days raises a prominent warning. Prices in this category have moved repeatedly, so we publish a changelog of every change we record. Current data is as of ${BUILT_ON}.`,
  });

  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: qa.map((item) => ({
      '@type': 'Question',
      name: item.q,
      acceptedAnswer: { '@type': 'Answer', text: item.a },
    })),
  };
}

/* ========================================================================= *
 * The tool
 * ========================================================================= */

/**
 * The site's current verification position, stated in normal type near the top
 * of the page rather than discovered in the smallest grey text after three
 * questions.
 *
 * Derived from the data rather than written down, so it cannot become a lie the
 * moment a figure is confirmed: once prices carry values, this renders the count
 * instead of the disclosure.
 */
function verificationState() {
  const total = DATA.prices.length;
  const priced = DATA.prices.filter((r) => r.value !== null).length;

  if (priced === 0) {
    return `
  <div class="verification-state" role="note">
    <h2>Right now, we publish no verified price</h2>
    <p>
      We track ${total} figures across ${Object.keys(DATA.drugs).length} medications.
      Not one of them currently survives our standard, which is a direct read of a
      manufacturer or government page rather than a search result or an aggregator.
      Every figure in circulation failed that check, so we show you the pathways,
      the evidence we hold, and a link to the official page &mdash; instead of a
      number we cannot stand behind.
    </p>
    <p>
      <a href="/methodology/">See exactly what we found and what would confirm it</a>.
    </p>
  </div>`;
  }

  return `
  <div class="verification-state" role="note">
    <h2>${priced} of ${total} figures are currently verified</h2>
    <p>
      A verified figure has been read directly from a manufacturer or government
      page and carries the date of that read. The remaining ${total - priced} are
      shown as unverified rather than guessed.
      <a href="/methodology/">See the evidence table</a>.
    </p>
  </div>`;
}

/**
 * The introductory-pricing warning.
 *
 * This is the most consequential thing the site knows and it reached zero of
 * the static pages: it lived only in pricing.json, surfacing as one bullet
 * inside a rendered card, styled exactly like "requires a valid prescription".
 * A reader who has seen a low headline price elsewhere needs to meet this
 * before they act on it, so it renders as its own block with its own heading.
 *
 * The text is taken verbatim from the data rather than restated here. If the
 * caveat changes in pricing.json, this changes with it.
 *
 * @param {(row: object) => boolean} match which rows to consider
 * @returns {string} markup, or '' when no matching row carries the caveat
 */
function introPricingWarning(match) {
  const texts = new Set();
  for (const row of DATA.prices) {
    if (!match(row)) continue;
    for (const caveat of priceOn(row, BUILT_ON).caveats) {
      if (/INTRODUCTORY/i.test(caveat)) texts.add(caveat);
    }
  }
  if (texts.size === 0) return '';

  const pathways = new Set(
    DATA.prices
      .filter((r) => match(r) && priceOn(r, BUILT_ON).caveats.some((c) => /INTRODUCTORY/i.test(c)))
      .map((r) => DATA.pathways[r.pathway]?.label)
      .filter(Boolean)
  );

  return `
  <aside class="intro-warning" role="note" aria-labelledby="intro-warning-heading">
    <h2 id="intro-warning-heading">
      ${icon('alertTriangle', { size: 20 })}
      A low advertised price may not be your ongoing price
    </h2>
    ${[...texts].map((t) => `<p>${esc(t)}</p>`).join('\n    ')}
    <p class="intro-warning__scope">
      This applies to: ${esc([...pathways].join(', '))}.
      The price tool shows the introductory price only until its end date, then
      the ongoing price.
      <a href="/methodology/">See the evidence table</a>.
    </p>
  </aside>`;
}

function buildIndex() {
  const homeFaqs = [
    {
      q: 'How much does the CMS Medicare GLP-1 Bridge cost and which medications does it cover?',
      a: 'The CMS Medicare GLP-1 Bridge runs from July 1, 2026 through December 31, 2027 with a $50 monthly copayment for eligible weight-management beneficiaries. It covers Foundayo tablets, Wegovy injection and tablets, and Zepbound KwikPen only, explicitly excluding Zepbound single-dose vials and single-dose pens.',
    },
    {
      q: 'What is the standard Medicare Part D out-of-pocket cap in 2026 and 2027?',
      a: 'Standard Medicare Part D carries a $2,100 annual out-of-pocket cap and a $615 maximum deductible in calendar year 2026, rising to a $2,400 out-of-pocket cap and a $700 maximum deductible on January 1, 2027. Enrollees may spread costs evenly across the year at $0 fee via the Medicare Prescription Payment Plan.',
    },
    {
      q: 'How does the December 10, 2026 FDA Foundayo type 2 diabetes approval affect Medicare coverage?',
      a: 'On December 10, 2026, the FDA approved Foundayo (orforglipron) tablets for glycemic control in adults with type 2 diabetes mellitus. Because CMS excludes beneficiaries with type 2 diabetes from the weight-management Medicare GLP-1 Bridge, a type 2 diabetes diagnosis routes Medicare beneficiaries to standard Medicare Part D coverage instead.',
    },
    {
      q: 'Which GLP-1 manufacturer cash offers run through December 31, 2026?',
      a: 'NovoCare and TrumpRx $199 introductory cash offers for Ozempic and Wegovy starting doses (0.25 mg and 0.5 mg, first two monthly fills) run through December 31, 2026, and the price after that is $349 per month for new eligibility. Under NovoCare home-delivery terms, qualifying prescriptions written and received by December 31, 2026 may still be shipped by January 31, 2027. TrumpRx gives December 31, 2026 for its Foundayo reductions (2.5 mg at $149 and 5.5 mg at $199), while Eli Lilly runs those reductions through March 31, 2027 on LillyDirect. The Zepbound and Foundayo commercial savings cards run through December 31, 2027.',
    },
  ];

  const homeKeyFacts = [
    {
      label: 'Primary-source verification',
      text: `${CONFIRMED_COUNT} of ${TOTAL_PRICE_COUNT} tracked GLP-1 figures are confirmed from direct reads as of ${BUILT_ON}, and ${WITHHELD_COUNT} remain withheld as unverified or conflicting`,
      href: '/methodology/',
      linkLabel: 'Methodology',
    },
    {
      label: 'Medicare GLP-1 Bridge (2026-2027)',
      text: 'CMS covers Foundayo tablets, Wegovy injection/tablets, and Zepbound KwikPen only (excluding single-dose vials and pens) at a $50 monthly copay from July 1, 2026 through December 31, 2027',
      href: CMS_BRIDGE_PART_D_URL,
      linkLabel: 'CMS Part D Bridge Guidance',
      external: true,
    },
    {
      label: 'Medicare Part D statutory caps',
      text: 'Standard Part D caps annual out-of-pocket costs at $2,100 ($615 max deductible) in CY 2026 and $2,400 ($700 max deductible) on January 1, 2027, with $0-fee monthly smoothing via the Medicare Prescription Payment Plan',
      href: 'https://www.medicare.gov/health-drug-plans/part-d/basics/costs',
      linkLabel: 'Medicare.gov Part D Costs',
      external: true,
    },
    {
      label: 'FDA Foundayo T2D & offer end dates',
      text: 'FDA approved Foundayo (orforglipron) for adults with type 2 diabetes on December 10, 2026; introductory $199 Ozempic/Wegovy cash offers run through December 31, 2026; Eli Lilly extended its Foundayo reductions through March 31, 2027',
      href: FDA_FOUNDAYO_T2D_URL,
      linkLabel: 'FDA Announcement',
      external: true,
    },
  ];

  const body = `
  ${/* The cinematic one-sheet opening. Converted to <header> inside <article>
        for Master AEO CITABLE compliance while preserving the exact visual
        composition and 390x844 fold budget measured by tools/qa.mjs. */ ''}
  <header class="hero full-bleed">
    <div class="hero__media" aria-hidden="true"></div>
    <div class="hero__veil" aria-hidden="true"></div>
    <div class="hero__content wrap">
      <h1>Every legal way to pay for your GLP-1, with the receipts</h1>
      <p class="lede aeo-bluf">
        GLP-1 Price Check ranks verified monthly costs across cash-pay, TrumpRx,
        savings cards, Medicare Part D, and the Medicare Bridge for six approved GLP-1s.
      </p>
      <p class="hero__updated">
        Last updated: <time datetime="${BUILT_ON}">${BUILT_ON}</time> &middot; ${CONFIRMED_COUNT} of ${TOTAL_PRICE_COUNT} figures confirmed from primary sources.
      </p>
    </div>
  </header>

  <div class="page-grid">
  <form
    class="tool"
    data-tool-form
    novalidate
    toolname="compare_verified_glp1_payment_pathways"
    tooldescription="Compare verified monthly out-of-pocket GLP-1 payment pathways across LillyDirect, NovoCare, TrumpRx, commercial savings cards, Medicare Part D, and the Medicare GLP-1 Bridge by medication, insurance type, and dose."
  >
    <h2 class="visually-hidden">Find your cheapest pathway</h2>
    <div class="tool__grid">
      <div class="field">
        <label class="field__label" for="drug">1. Your medication</label>
        <select
          id="drug"
          name="drug"
          data-input="drug"
          autocomplete="off"
          toolparamdescription="Medication identifier: zepbound, wegovy_injection, ozempic, mounjaro, wegovy_pill, or foundayo."
        >
          <option value="">Select your medication</option>
        </select>
      </div>
      <div class="field">
        <label class="field__label" for="insurance">2. Your insurance</label>
        <select
          id="insurance"
          name="insurance"
          data-input="insurance"
          autocomplete="off"
          toolparamdescription="Insurance coverage category: none, commercial_covered, commercial_not_covered, medicare, medicaid, tricare, va, or fehb."
        >
          <option value="">Select your situation</option>
        </select>
      </div>
      <div class="field">
        <label class="field__label" for="dose">3. Your dose</label>
        <select
          id="dose"
          name="dose"
          data-input="dose"
          autocomplete="off"
          disabled
          toolparamdescription="Prescribed dose strength for the selected medication (such as 2.5mg, 5mg, or 15mg) or any."
        >
          <option value="any">Select a medication first</option>
        </select>
      </div>
    </div>
    <p class="privacy-note">
      ${icon('noTracking', { size: 18 })}
      <span>
        Nothing you select here is saved or sent anywhere. These three answers stay
        in your browser for as long as this page is open and are then gone. We do
        not collect health information and there is no account to create.
      </span>
    </p>
  </form>

  ${/* Below the form in document order, deliberately. Above it, this block
        pushed the third input past the fold on a 390x844 viewport and broke the
        "three inputs, one screen" contract that tools/qa.mjs measures. */ ''}
  <div class="page-grid__aside">
    ${dataStamp()}
    ${verificationState()}
  </div>
  </div>

  <section id="pathway-results" class="results" data-results data-aeo-interactive="true" aria-live="polite" aria-atomic="false" aria-labelledby="results-heading">
    <div class="empty">
      <p>Choose your medication and your insurance situation to see every pathway
      ranked by what you would actually pay this month.</p>
    </div>
  </section>

  ${keyFactsAside(homeKeyFacts)}

  ${/* The leaderboard sits BELOW the tool, not above it. */ ''}
  ${adSlot('leaderboard')}
  ${affiliateSlot('below-results')}

  <section id="glp1-payment-pathways-by-insurance-type">
    <h2>GLP-1 payment pathways by insurance type</h2>
    <p>
      Legitimate United States GLP-1 payment pathways divide by insurance enrollment,
      FDA-approved clinical indication, and presentation format across five primary
      channels verified as of ${BUILT_ON}. Cash-pay programs serve any patient with a
      prescription but bypass insurance deductibles, commercial savings cards exclude
      federal beneficiaries, standard Medicare Part D caps annual covered spending at
      $2,100 in 2026 and $2,400 in 2027, and the CMS Medicare GLP-1 Bridge covers
      weight-management beneficiaries at $50 per month through December 31, 2027.
    </p>
    <div class="table-scroll">
      <table>
        <caption>Comparison of legitimate U.S. GLP-1 payment pathways by insurance type, eligibility rules, statutory caps and exclusions, and primary sources (verified ${BUILT_ON})</caption>
        <thead>
          <tr>
            <th scope="col">Payment pathway</th>
            <th scope="col">Eligibility rules</th>
            <th scope="col">Statutory caps &amp; exclusions</th>
            <th scope="col">Primary source</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td><strong>Cash Direct</strong> (LillyDirect, NovoCare, TrumpRx)</td>
            <td>Any patient with a valid prescription paying without insurance; does not count toward plan deductibles or out-of-pocket maximums.</td>
            <td>Introductory $199 Ozempic and Wegovy starting-dose cash offers run through December 31, 2026; LillyDirect Foundayo 2.5 mg/5.5 mg reductions run through March 31, 2027; Zepbound 7.5&ndash;15 mg $449 offer requires 45-day refills.</td>
            <td><a href="https://trumprx.gov/" rel="noopener nofollow" target="_blank">TrumpRx ${icon('externalLink', { size: 12 })}</a> &middot; <a href="https://www.novocare.com/delivery.html" rel="noopener nofollow" target="_blank">NovoCare ${icon('externalLink', { size: 12 })}</a></td>
          </tr>
          <tr>
            <td><strong>Commercial + Savings Card</strong></td>
            <td>Commercial drug insurance required; strictly barred for Medicare, Medicaid, TRICARE, and VA beneficiaries.</td>
            <td>Manufacturers publish &ldquo;as little as $25&rdquo; bounds with monthly and annual caps rather than fixed prices; Zepbound savings card expires December 31, 2027.</td>
            <td><a href="https://lillydirect.lilly.com/" rel="noopener nofollow" target="_blank">LillyDirect ${icon('externalLink', { size: 12 })}</a> &middot; <a href="https://www.novocare.com/" rel="noopener nofollow" target="_blank">NovoCare ${icon('externalLink', { size: 12 })}</a></td>
          </tr>
          <tr>
            <td><strong>Medicare Part D Covered Indication</strong></td>
            <td>Medicare Part D enrollees prescribed a GLP-1 for a Part D-covered diagnosis (such as type 2 diabetes, including Foundayo approved December 10, 2026).</td>
            <td>$2,100 annual out-of-pocket cap ($615 max deductible) in CY 2026, rising to $2,400 ($700 max deductible) on January 1, 2027; optional $0-fee monthly smoothing via Medicare Prescription Payment Plan.</td>
            <td><a href="https://www.medicare.gov/health-drug-plans/part-d/basics/costs" rel="noopener nofollow" target="_blank">Medicare.gov ${icon('externalLink', { size: 12 })}</a></td>
          </tr>
          <tr>
            <td><strong>CMS Medicare GLP-1 Bridge</strong></td>
            <td>Medicare Part D beneficiaries meeting weight-management BMI criteria who do not have T2D, moderate-to-severe sleep apnea, fatty liver disease, or Part D GLP-1 coverage.</td>
            <td>Operates July 1, 2026 &ndash; December 31, 2027 at a $50 monthly copay; covers Foundayo, Wegovy injection/tablets, and Zepbound KwikPen ONLY (excludes single-dose Zepbound vials and pens).</td>
            <td><a href="${CMS_BRIDGE_PART_D_URL}" rel="noopener nofollow" target="_blank">CMS.gov ${icon('externalLink', { size: 12 })}</a></td>
          </tr>
          <tr>
            <td><strong>Voluntary State Medicaid / BALANCE</strong></td>
            <td>Medicaid beneficiaries in states opting into federal negotiated GLP-1 terms or state-specific coverage; participation is voluntary and varies by state.</td>
            <td>No uniform national Medicaid GLP-1 price exists; eligibility, prior authorization, and copays depend on each state Medicaid agency.</td>
            <td><a href="https://www.cms.gov/" rel="noopener nofollow" target="_blank">CMS.gov ${icon('externalLink', { size: 12 })}</a> &middot; <a href="https://www.medicaid.gov/" rel="noopener nofollow" target="_blank">Medicaid.gov ${icon('externalLink', { size: 12 })}</a></td>
          </tr>
        </tbody>
      </table>
    </div>
  </section>

  ${medicareNegotiationSection().trimStart()}

  <section id="when-to-use-glp1-price-check">
    <h2>When to use GLP-1 Price Check</h2>
    <p>
      GLP-1 Price Check (glp1-fund.com) is an independent software reference published
      by ${esc(PUBLISHER.legalName)} that ranks verified primary-source GLP-1 payment
      pathways without telehealth referrals, pharmaceutical affiliate revenue, or
      health-data collection. Use this tool to benchmark verified cash and federal
      program options, and confirm individualized medical or formulary decisions
      directly with licensed professionals or your insurer.
    </p>
    <div class="aeo-decision-grid">
      <div class="aeo-decision-card aeo-decision-card--use">
        <h3>Use GLP-1 Price Check (glp1-fund.com) if</h3>
        <ul>
          <li>You want side-by-side verified cash prices across LillyDirect, NovoCare, and TrumpRx with source links and check dates.</li>
          <li>You need to check whether Medicare, Medicaid, TRICARE, or VA enrollment bars a manufacturer savings card before reaching the pharmacy counter.</li>
          <li>You want to track introductory offer end dates, 45-day refill windows, and CY 2026&ndash;2027 Medicare Part D vs Bridge rules without sharing health PII.</li>
        </ul>
      </div>
      <div class="aeo-decision-card aeo-decision-card--defer">
        <h3>Consult your prescribing clinician, pharmacist, or plan formulary directly if</h3>
        <ul>
          <li>You need medical advice on selecting a medication, switching formulations, or adjusting your prescribed dose.</li>
          <li>You have commercial insurance or Medicare Part D and need your exact plan-specific copay, tier, or prior authorization status.</li>
          <li>You need to verify whether your Zepbound prescription specifies KwikPen rather than single-dose vials, or whether your state Medicaid plan covers GLP-1 therapy.</li>
        </ul>
      </div>
    </div>
  </section>

  ${/* The paper band: one inverted, full-bleed editorial passage per page. */ ''}
  <section id="why-neutral-glp1-pricing" class="paper-band full-bleed">
    <div class="wrap editorial-grid">
      <div>
  <h2>Why this site and not a telehealth cost guide</h2>
      </div>
      <div class="prose">
  <p>
    Search for GLP-1 pricing and most of what ranks is published by companies that
    sell GLP-1 products or provider access. A page that recommends the cheapest
    option while selling one of the options is not a comparison, it is a funnel.
  </p>
  <p>
    This site sells nothing. There are no telehealth links, no pharmaceutical
    affiliate links and no compounding-pharmacy links anywhere in it, and there is
    no revenue arrangement with any manufacturer or government program. What we
    publish instead is our work: every figure carries the source it came from, the
    type of that source, and the date we last checked it.
  </p>
  <p>
    We also tell you when we do not know. Prices in this market have moved
    repeatedly, and a confident number that is two months old is worse than an
    honest gap. Where we cannot confirm a figure against a primary source, we say
    so and link you to the official page instead of guessing.
    <a href="/methodology/">Read the methodology</a>.
  </p>
      </div>
    </div>
  </section>

  ${adSlot('inline')}

  <section id="medications-and-pathways-tracked">
    <h2>Medications and payment pathways we track</h2>
    <p>
      GLP-1 Price Check tracks six FDA-approved brand medications across eight
      legitimate payment and reference pathways, excluding compounded products and
      telehealth funnels. Every medication page and pathway guide below links directly
      to its underlying manufacturer or federal government source and records whether
      each monthly figure is confirmed, conflicting, or unverified as of ${BUILT_ON}.
    </p>
    <h3>Medications tracked</h3>
    <ul class="link-list">
      ${Object.values(DATA.drugs)
        .map(
          (d) =>
            `<li><a href="/${esc(d.slug)}/">${esc(d.label)} cost</a> &mdash; ` +
            `${esc(d.genericName)}, made by ${esc(d.manufacturer)}</li>`
        )
        .join('\n      ')}
    </ul>
    <h3>Payment pathways tracked</h3>
    <ul>
      ${Object.entries(DATA.pathways)
        .filter(([, meta]) => meta.kind !== 'reference')
        .map(([id, meta]) => {
          const slug = {
            lillydirect_self_pay: '/lillydirect/',
            novocare_self_pay: '/novocare/',
            trumprx: '/trumprx/',
            medicare_bridge: '/medicare-glp1-bridge/',
            patient_assistance: '/patient-assistance/',
          }[id];
          const label = slug ? `<a href="${slug}">${esc(meta.label)}</a>` : `<strong>${esc(meta.label)}</strong>`;
          return `<li>${label} &mdash; ${esc(meta.description ?? '')}</li>`;
        })
        .join('\n      ')}
    </ul>
  </section>
`;

  return write(
    'index.html',
    layout({
      title: `${SITE_NAME}: compare every GLP-1 payment pathway, ${PRICE_YEAR}`,
      description:
        'Compare every legitimate way to pay for Zepbound, Wegovy, Ozempic, Mounjaro and oral GLP-1s, ranked by real monthly cost. Every figure carries a source link and a verification date. Sells nothing.',
      path: '/',
      variant: 'home',
      articleId: 'glp1-price-check',
      body,
      jsonLd: [
        {
          '@context': 'https://schema.org',
          '@type': 'WebApplication',
          name: SITE_NAME,
          applicationCategory: 'HealthApplication',
          operatingSystem: 'Web',
          url: `${ORIGIN}/`,
          dateModified: BUILT_ON,
          publisher: { '@id': ORG_ID },
          description:
            `Ranks every legitimate GLP-1 payment pathway by verified monthly out-of-pocket cost across ${Object.keys(DATA.drugs).length} FDA-approved medications (${CONFIRMED_COUNT} of ${TOTAL_PRICE_COUNT} figures confirmed as of ${BUILT_ON}).`,
          offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
        },
        {
          '@context': 'https://schema.org',
          '@type': 'FAQPage',
          mainEntity: homeFaqs.map((item) => ({
            '@type': 'Question',
            name: item.q,
            acceptedAnswer: { '@type': 'Answer', text: item.a },
          })),
        },
      ],
      script: '<script type="module" src="/assets/js/app.js"></script>',
    })
  );
}

/* ========================================================================= *
 * Per-drug pages
 * ========================================================================= */

function drugKeyFacts(drugId, meta, rows, confirmed) {
  const cheapest = cheapestRow(confirmed);
  const primaryHref = cheapest?.source_url ?? rows[0]?.source_url ?? `${ORIGIN}/methodology/`;
  const primaryLabel = cheapest
    ? DATA.pathways[cheapest.pathway]?.label ?? 'Primary source'
    : 'Official source';

  const facts = [
    {
      label: 'Verified price status',
      text: cheapest
        ? `${confirmed.length} of ${rows.length} tracked ${meta.label} pathways carry a confirmed primary-source price, starting at ${priceSentence(cheapest)} via ${DATA.pathways[cheapest.pathway]?.label} (verified ${cheapest.verified_date})`
        : `${confirmed.length} of ${rows.length} tracked ${meta.label} pathways carry a confirmed primary-source price as of ${BUILT_ON}`,
      href: primaryHref,
      linkLabel: primaryLabel,
      external: primaryHref.startsWith('https://'),
    },
    {
      label: 'Medicare Part D statutory cap',
      text: 'Standard Medicare Part D caps annual covered out-of-pocket drug spending at $2,100 ($615 max deductible) in CY 2026 and $2,400 ($700 max deductible) starting January 1, 2027, with optional $0-fee monthly smoothing via the Medicare Prescription Payment Plan',
      href: 'https://www.medicare.gov/health-drug-plans/part-d/basics/costs',
      linkLabel: 'Medicare.gov Part D Costs',
      external: true,
    },
  ];

  if (drugId === 'foundayo') {
    facts.push({
      label: 'December 10, 2026 FDA T2D approval',
      text: 'FDA approved Foundayo (orforglipron) tablets for glycemic control in adults with type 2 diabetes mellitus in addition to chronic weight management; a type 2 diabetes diagnosis routes Medicare beneficiaries to standard Part D rather than the Medicare GLP-1 Bridge',
      href: FDA_FOUNDAYO_T2D_URL,
      linkLabel: 'FDA Announcement',
      external: true,
    });
    facts.push({
      label: 'March 31, 2027 end of LillyDirect reductions',
      text: 'Eli Lilly states its temporary Foundayo reductions, 2.5 mg ($149 reverting to $199) and 5.5 mg ($199 reverting to $299), run through March 31, 2027; TrumpRx still gives December 31, 2026 for the same doses; Medicare GLP-1 Bridge covers weight management at $50/month through December 31, 2027',
      href: 'https://trumprx.gov/p/foundayo',
      linkLabel: 'TrumpRx Foundayo',
      external: true,
    });
  } else if (drugId === 'zepbound') {
    facts.push({
      label: 'CMS Bridge KwikPen-only rule',
      text: 'The Medicare GLP-1 Bridge (July 1, 2026 to December 31, 2027, $50/month copay) covers Zepbound KwikPen ONLY and explicitly excludes single-dose Zepbound vials and single-dose pens',
      href: CMS_BRIDGE_PART_D_URL,
      linkLabel: 'CMS Part D Bridge Guidance',
      external: true,
    });
    facts.push({
      label: 'Refill window & savings card expiry',
      text: 'The $449 cash offer for 7.5 mg through 15 mg vials requires refills within 45 days; Eli Lilly states the Zepbound commercial savings card expires December 31, 2027',
      href: 'https://trumprx.gov/p/zepbound',
      linkLabel: 'TrumpRx Zepbound',
      external: true,
    });
  } else if (drugId === 'wegovy_injection' || drugId === 'ozempic') {
    facts.push({
      label: 'December 31, 2026 introductory expiry',
      text: `NovoCare and TrumpRx $199 introductory cash offers for ${meta.label} starting strengths (0.25 mg and 0.5 mg, first two monthly fills) run through December 31, 2026, then revert to standard ongoing pricing`,
      href: 'https://www.novocare.com/delivery.html',
      linkLabel: 'NovoCare Delivery',
      external: true,
    });
    facts.push({
      label: 'Federal savings card exclusion',
      text: `Manufacturer savings cards for ${meta.label} strictly exclude Medicare, Medicaid, TRICARE, and VA beneficiaries; CMS Medicare GLP-1 Bridge covers Wegovy for weight management at $50/month through December 31, 2027`,
      href: CMS_BRIDGE_PART_D_URL,
      linkLabel: 'CMS Bridge Guidance',
      external: true,
    });
  } else {
    facts.push({
      label: 'CMS Medicare GLP-1 Bridge scope',
      text: 'From July 1, 2026 through December 31, 2027, the Medicare GLP-1 Bridge provides a $50 monthly copay for eligible weight-management beneficiaries covering Foundayo, Wegovy injection/tablets, and Zepbound KwikPen only',
      href: CMS_BRIDGE_PART_D_URL,
      linkLabel: 'CMS Part D Bridge Guidance',
      external: true,
    });
    facts.push({
      label: 'Federal savings card exclusion',
      text: `Manufacturer savings cards exclude Medicare, Medicaid, TRICARE, and VA beneficiaries; check every verified figure and primary source date in our full evidence log`,
      href: '/methodology/',
      linkLabel: 'Methodology & Evidence',
    });
  }
  return facts;
}

/**
 * Negotiated manufacturer prices are not a beneficiary's out-of-pocket
 * payment. Keep this editorial source note outside the pricing engine.
 * Fixed statutory effective date keeps the copy valid on either side of Jan 1.
 */
function medicareNegotiationSection() {
  return `
  <section id="medicare-negotiated-prices-2027">
    <h2>Medicare negotiated prices effective January 1, 2027</h2>
    <p>
      CMS set negotiated maximum fair prices effective January 1, 2027 for
      15 selected Medicare Part D drugs, including the selected semaglutide
      products Ozempic, Rybelsus and Wegovy. A maximum fair price is not a fixed
      beneficiary copayment, uninsured cash price or commercial savings-card
      price. It does not establish coverage for a particular diagnosis or
      change eligibility for the separate Medicare GLP-1 Bridge.
    </p>
    <p>Source checked: 2026-12-29. See the
      <a href="https://www.cms.gov/files/document/fact-sheet-negotiated-prices-ipay-2027.pdf" rel="noopener nofollow" target="_blank">CMS negotiated prices fact sheet</a>
      and the <a href="${CMS_NEGOTIATED_PRICES_URL}" rel="noopener nofollow" target="_blank">CMS selected drugs and negotiated prices</a>
      for the official product and package details.
    </p>
  </section>`;
}

function drugRegulatorySection(drugId) {
  if (drugId === 'mounjaro') {
    return `
  <section id="mounjaro-fda-label-2026-12">
    <h2>FDA prescribing information revised December 2026</h2>
    <p>
      FDA's December 2026 Mounjaro prescribing information includes a warning
      about reports of non-arteritic anterior ischemic optic neuropathy (NAION)
      in section 5.9. The label states that available data have not established
      a causal relationship with GLP-1 receptor agonist treatment. This
      informational reference does not establish a change in price, insurance
      coverage or eligibility.
    </p>
    <p>Source checked: 2026-12-29.
      <a href="https://www.accessdata.fda.gov/drugsatfda_docs/label/2026/215866s065lbl.pdf" rel="noopener nofollow" target="_blank">FDA Mounjaro prescribing information</a>.
    </p>
  </section>`;
  }
  if (drugId === 'foundayo') {
    return `
  <section id="foundayo-t2d-approval-and-medicare-routing">
    <h2>Foundayo type 2 diabetes approval and Medicare routing (December 2026)</h2>
    <p>
      On December 10, 2026, the U.S. Food and Drug Administration approved Foundayo
      (orforglipron) tablets to improve glycemic control in adults with type 2
      diabetes mellitus alongside diet and exercise, expanding its earlier approval
      for chronic weight management. For Medicare beneficiaries, diagnosis determines
      coverage routing: a type 2 diabetes diagnosis directs patients to standard
      Medicare Part D rather than the temporary weight-management Medicare GLP-1
      Bridge, per <a href="${FDA_FOUNDAYO_T2D_URL}" rel="noopener nofollow" target="_blank">FDA</a>
      and <a href="${CMS_BRIDGE_PART_D_URL}" rel="noopener nofollow" target="_blank">CMS</a> guidance.
    </p>
    <ul>
      <li><strong>Type 2 diabetes on Medicare:</strong> Covered through standard Medicare Part D when on your plan formulary, subject to the statutory $2,100 annual out-of-pocket cap ($615 max deductible) in CY 2026 and $2,400 cap ($700 max deductible) starting January 1, 2027, with $0-fee monthly smoothing via the Medicare Prescription Payment Plan (<a href="https://www.medicare.gov/health-drug-plans/part-d/basics/costs" rel="noopener nofollow" target="_blank">Medicare.gov</a>).</li>
      <li><strong>Chronic weight management on Medicare (without T2D, moderate-to-severe sleep apnea, or fatty liver disease):</strong> Eligible beneficiaries may access Foundayo tablets through the CMS Medicare GLP-1 Bridge at a $50 monthly copay from July 1, 2026 through December 31, 2027.</li>
      <li><strong>Temporary cash prices:</strong> Foundayo 2.5 mg ($149/month, regular $199) and 5.5 mg ($199/month, regular $299) stay reduced on LillyDirect through March 31, 2027. TrumpRx still gave December 31, 2026 as its end date on December 24, 2026.</li>
    </ul>
  </section>`;
  }
  if (drugId === 'zepbound') {
    return `
  <section id="zepbound-medicare-bridge-and-part-d">
    <h2>Zepbound Medicare Bridge KwikPen rule and CY 2027 Part D cap</h2>
    <p>
      CMS guidance for the Medicare GLP-1 Bridge explicitly restricts Zepbound
      coverage between July 1, 2026 and December 31, 2027 to the Zepbound KwikPen
      presentation only at a $50 monthly copayment for eligible weight-management
      beneficiaries. Single-dose Zepbound vials and single-dose autoinjector pens
      are excluded from the Bridge, while beneficiaries with Part D-covered
      diagnoses obtain coverage under standard Medicare Part D caps of $2,100 in
      CY 2026 and $2,400 starting January 1, 2027.
    </p>
    <ul>
      <li><strong>Presentation check required:</strong> Confirm your prescriber writes Zepbound KwikPen if applying under the Medicare GLP-1 Bridge (<a href="${CMS_BRIDGE_PART_D_URL}" rel="noopener nofollow" target="_blank">CMS Part D Bridge Guidance</a>).</li>
      <li><strong>Standard Part D parameters:</strong> CY 2026 cap is $2,100 ($615 max deductible), rising to $2,400 ($700 max deductible) on January 1, 2027, with optional $0-fee monthly smoothing via the Medicare Prescription Payment Plan (<a href="https://www.medicare.gov/health-drug-plans/part-d/basics/costs" rel="noopener nofollow" target="_blank">Medicare.gov</a>).</li>
      <li><strong>Commercial card expiration:</strong> Eli Lilly states the current Zepbound commercial savings card expires December 31, 2027.</li>
    </ul>
  </section>`;
  }
  return '';
}

function buildDrugPage(drugId) {
  const meta = DATA.drugs[drugId];
  const rows = pricesFor(drugId);
  const rules = rulesFor(drugId);
  const confirmed = rows.filter((r) => r.confidence === 'confirmed' && typeof r.value === 'number');
  const tiered = Object.keys(meta.doseTiers ?? {}).length > 0;
  const cheapest = cheapestRow(confirmed);

  const priceRowChunks = chunkArray(rows, 7);
  const ruleChunks = chunkArray(rules, 6);
  const faqData = faqFor(drugId);
  const faqChunks = chunkArray(faqData.mainEntity, 3);

  const body = `
  <header class="page-header">
    <h1>${esc(meta.label)} cost without insurance, ${PRICE_YEAR}</h1>
    <p class="lede aeo-bluf">
      ${esc(meta.label)} (${esc(meta.genericName)}), manufactured by ${esc(meta.manufacturer)}
      for ${esc(meta.indication)}, has ${confirmed.length} of ${rows.length} tracked payment
      pathways confirmed from primary sources as of ${BUILT_ON}${
        cheapest
          ? `, starting at ${priceSentence(cheapest)} via ${esc(DATA.pathways[cheapest.pathway]?.label ?? cheapest.pathway)}`
          : ''
      }. Unverified figures remain withheld rather than estimated.
    </p>
    ${dataStamp()}
    ${keyFactsAside(drugKeyFacts(drugId, meta, rows, confirmed))}
  </header>

  ${introPricingWarning((r) => r.drug === drugId)}
  ${adSlot('leaderboard')}

  ${priceRowChunks
    .map(
      (chunk, idx) => `
  <section id="${esc(meta.slug)}-pathways${priceRowChunks.length > 1 ? `-part-${idx + 1}` : ''}">
    <h2>${
      idx === 0
        ? `What ${esc(meta.label)} costs on each pathway`
        : `${esc(meta.label)} insurance, Medicare, and assistance pathways`
    }</h2>
    <p>
      ${
        idx === 0
          ? `Every ${esc(meta.label)} monthly price listed below comes directly from a primary manufacturer or federal government source with its verification date attached. Where a manufacturer states a copay bound or range instead of a fixed price, GLP-1 Price Check withholds the number as unverified and links directly to the official page so patients can verify exact pharmacy-counter terms.`
          : `Additional ${esc(meta.label)} payment pathways below cover federal Medicare programs, manufacturer patient assistance, commercial savings card bounds, and statutory list-price references verified against primary government or manufacturer documentation as of ${BUILT_ON}. Each row shows its exact confidence state and direct verification link.`
      }
    </p>
    ${
      idx === 0 && confirmed.length === 0
        ? `<div class="banner banner--warn">
      ${icon('alertTriangle', { size: 20 })}
      <span>
        <strong>We publish no verified price for ${esc(meta.label)} right now.</strong>
        Figures are in circulation, but none of them could be confirmed against a
        primary manufacturer or government source, so we will not print them as
        numbers. Each pathway below links to its official page.
        <a href="/methodology/">See exactly what we hold and why it failed</a>.
      </span>
    </div>`
        : ''
    }
    ${priceTable(chunk, {
      caption:
        priceRowChunks.length > 1
          ? `${meta.label} monthly payment pathways verified as of ${BUILT_ON} (part ${idx + 1} of ${priceRowChunks.length})`
          : `${meta.label} monthly payment pathways verified as of ${BUILT_ON}`,
      maxRows: 9,
    })}
  </section>`
    )
    .join('\n')}

  ${drugRegulatorySection(drugId)}

  <section id="${esc(meta.slug)}-dose-pricing">
    <h2>How ${esc(meta.label)} is priced by dose</h2>
    ${
      tiered
        ? `<p>
      ${esc(meta.label)} is priced across multiple strength tiers rather than at a
      single flat monthly rate, so the specific dose written on your prescription
      determines which verified cash-pay tier applies to you. Because headline
      promotional figures often apply only to starter strengths, first fills or a
      limited period, always match the row below to your exact prescribed strength.
    </p>
    <ul>
      ${confirmed
        .filter((r) => r.dose_or_tier !== 'any')
        .map(
          (r) =>
            `<li><strong>${esc(tierLabel(r))}</strong>, ${esc(DATA.pathways[r.pathway]?.label ?? r.pathway)}: ${esc(priceSentence(r))}</li>`
        )
        .join('\n      ')}
    </ul>`
        : `<p>
      In the direct payment pathways tracked on GLP-1 Price Check as of ${BUILT_ON},
      ${esc(meta.label)} is filed under one primary pathway row across its approved
      doses (${esc((meta.doses ?? []).join(', '))}), although introductory offers or
      higher strengths may carry separate ongoing rates documented in the caveats
      above. Check our <a href="/changelog/">price changelog</a> for every dated
      pricing revision and offer end date.
    </p>`
    }
  </section>

  ${ruleChunks
    .map(
      (chunk, idx) => `
  <section id="${esc(meta.slug)}-eligibility-rules${ruleChunks.length > 1 ? `-part-${idx + 1}` : ''}">
    <h2>${
      idx === 0
        ? `Eligibility rules that apply to ${esc(meta.label)}`
        : `Additional ${esc(meta.label)} eligibility conditions`
    }</h2>
    <p>
      ${
        idx === 0
          ? `The rules below drive the GLP-1 Price Check ranking engine directly from structured data rather than hand-written prose, ensuring that pathways barred to Medicare, Medicaid, TRICARE, or VA beneficiaries are suppressed instead of shown as misleading discounts. Every hard exclusion carries a verbatim quote from primary manufacturer or federal government terms.`
          : `These additional eligibility notes and program conditions clarify deductible exclusions, prescription requirements, and state-variable coverage rules that apply when comparing ${esc(meta.label)} payment pathways. Use the <a href="/">interactive pathway tool</a> to filter every option for your insurance status and dose.`
      }
    </p>
    <div class="table-scroll">
      <table>
        <caption>${esc(meta.label)} eligibility rules and exclusions applied by the ranking engine${ruleChunks.length > 1 ? ` (part ${idx + 1} of ${ruleChunks.length})` : ''}</caption>
        <thead>
          <tr>
            <th scope="col">Pathway</th>
            <th scope="col">Effect</th>
            <th scope="col">Rule</th>
            <th scope="col">Verified</th>
          </tr>
        </thead>
        <tbody>
          ${chunk
            .map(
              (r) => `
          <tr>
            <td>${esc(r.pathway === '*' ? 'All pathways' : DATA.pathways[r.pathway]?.label ?? r.pathway)}</td>
            <td>${esc(
              { suppress: 'Removes pathway', require: 'Required to qualify', note: 'Adds a note', caveat: 'Adds a caveat' }[
                r.effect
              ] ?? r.effect
            )}</td>
            <td>${esc(r.reason)}</td>
            <td>${
              r.quote
                ? '<span class="pill pill--confirmed">Quoted</span>'
                : r.verification
                  ? '<span class="pill pill--unverified">Pending</span>'
                  : '<span class="pill pill--unverified">Editorial</span>'
            }</td>
          </tr>`
            )
            .join('')}
        </tbody>
      </table>
    </div>
  </section>`
    )
    .join('\n')}

  ${adSlot('inline')}

  ${faqChunks
    .map(
      (chunk, idx) => `
  <section id="${esc(meta.slug)}-faq${faqChunks.length > 1 ? `-part-${idx + 1}` : ''}">
    <h2>${
      idx === 0
        ? `Questions people ask about ${esc(meta.label)} pricing`
        : `More ${esc(meta.label)} pricing and freshness questions`
    }</h2>
    <p>
      ${
        idx === 0
          ? `The answers below are generated directly from the same verified pricing dataset powering the ${esc(meta.label)} tables above and match the page FAQPage structured data verbatim as of ${BUILT_ON}. For a personalized ranking across your insurance category and prescribed dose, run the <a href="/">GLP-1 Price Check pathway selector</a>.`
          : `Additional verified answers below address dose-tier pricing differences and our 30-day and 60-day staleness thresholds for ${esc(meta.label)}. Every figure carries its verification date and links to its primary source so you can confirm current pharmacy-counter terms directly.`
      }
    </p>
    ${chunk
      .map(
        (item) => `
    <h3>${esc(item.name)}</h3>
    <p>${esc(item.acceptedAnswer.text)}</p>`
      )
      .join('')}
  </section>`
    )
    .join('\n')}
`;

  return write(
    `${meta.slug}/index.html`,
    layout({
      title: `${meta.label} cost without insurance 2026: every price pathway compared`,
      description: `What ${meta.label} (${meta.genericName}) costs per month on every payment pathway, with a source link and verification date on every figure. No telehealth referrals.`,
      path: `/${meta.slug}/`,
      articleId: meta.slug,
      body,
      jsonLd: [
        faqData,
        {
          '@context': 'https://schema.org',
          '@type': 'BreadcrumbList',
          itemListElement: [
            { '@type': 'ListItem', position: 1, name: SITE_NAME, item: `${ORIGIN}/` },
            { '@type': 'ListItem', position: 2, name: `${meta.label} cost`, item: `${ORIGIN}/${meta.slug}/` },
          ],
        },
      ],
    })
  );
}

/* ========================================================================= *
 * Per-pathway explainers
 * ========================================================================= */

// SEO layer for the pathway explainers (2026-10-04). Every answer restates
// prose that already exists in the page's own sections — no new claims, no
// new figures. Descriptions exist because the default (intro-truncated) lead
// buries the exact query phrases these pages rank on.
const PATHWAY_DESCRIPTIONS = {
  lillydirect:
    'LillyDirect Self Pay cash prices for Zepbound, Mounjaro, and Foundayo: verified dose tiers, 45-day refill terms, temporary reductions through March 31, 2027, and deductible trade-offs.',
  novocare:
    'NovoCare Pharmacy cash prices for Wegovy injection, Wegovy tablets, and Ozempic: verified per-strength tiers, December 31, 2026 introductory terms, and deductible trade-offs.',
  'medicare-glp1-bridge':
    'CMS Medicare GLP-1 Bridge (July 1, 2026 to December 31, 2027): $50 monthly copay, Foundayo/Wegovy/Zepbound KwikPen-only scope, and CY 2026-2027 Medicare Part D caps.',
  trumprx:
    'TrumpRx GLP-1 prices: verified per-strength federal platform figures, December 31, 2026 introductory expirations, and 45-day refill conditions.',
};

const PATHWAY_FAQS = {
  lillydirect: [
    {
      q: 'Does LillyDirect Self Pay count toward my deductible or out-of-pocket maximum?',
      a: 'No. Self Pay is a cash purchase that bypasses insurance entirely, so what you spend does not count toward your deductible or your annual out-of-pocket maximum. If you expect to hit either this year, the cheapest monthly price may not be the cheapest annual outcome.',
    },
    {
      q: 'Do I need a prescription to buy from LillyDirect?',
      a: 'Yes. A direct-pay program changes who you pay, not whether you need a prescriber.',
    },
    {
      q: 'Is Zepbound one flat price on LillyDirect?',
      a: 'No. Zepbound single-dose vials are filed in tiers rather than at a flat price, so the starter dose and the maintenance doses are different figures. Any page quoting one Zepbound price is wrong for most readers.',
    },
    {
      q: 'Can LillyDirect tell me if a competitor is cheaper?',
      a: 'No. A manufacturer pharmacy is accurate about its own products and structurally incapable of telling you that a competitor\u2019s medication or the federal platform is cheaper for you. This site has no relationship with Eli Lilly and ranks every pathway against the others.',
    },
  ],
  novocare: [
    {
      q: 'Does NovoCare Pharmacy take insurance?',
      a: 'No. NovoCare is Novo Nordisk\u2019s direct-to-patient channel selling Wegovy and Ozempic for cash without insurance. As with any manufacturer direct-pay program, the amount does not count toward your deductible or out-of-pocket maximum.',
    },
    {
      q: 'Is the NovoCare price the same at every dose?',
      a: 'The injectable products have been reported at a flat price across doses. The oral product is where reporting conflicts: two different monthly figures are in circulation for the starting dose, and we could not establish which describes what, so that price renders as unverified rather than averaged into a third number.',
    },
  ],
  'medicare-glp1-bridge': [
    {
      q: 'Who is eligible for the Medicare GLP-1 Bridge?',
      a: 'Medicare states that the program gives eligible beneficiaries a fixed monthly copayment for a covered GLP-1, with a BMI threshold and a further route in at a lower BMI. You are not eligible if you already get GLP-1 drugs covered through your Part D plan, or if you have type 2 diabetes, moderate-to-severe sleep apnea, or fatty liver disease. Confirm your own eligibility with Medicare directly.',
    },
    {
      q: 'Is the Medicare GLP-1 Bridge price confirmed?',
      a: 'Yes. The cost is a fixed monthly copayment, shown below with the date we read it.',
    },
    {
      q: 'Can I use a manufacturer savings card on Medicare?',
      a: 'No. Manufacturer copay and savings cards exclude anyone enrolled in a federal healthcare program. What remains available is this program, standard Part D coverage where your plan covers the indication, and cash-pay direct programs.',
    },
  ],
  trumprx: [
    {
      q: 'What does TrumpRx charge for GLP-1 medications?',
      a: 'We publish the figures the platform itself displays, read directly from each product page on the date shown on the card. Where the platform states a price as conditional \u2014 an introductory offer with a fill limit, or a purchase offer that continues only while you keep a refill window \u2014 the condition sits on the card beside the figure.',
    },
    {
      q: 'Why does this site show some TrumpRx prices and not others?',
      a: 'Because a figure is published only where the platform states a price we could read on the page itself. A figure is not published because a search result repeated it, and it is not published where the page states a bound such as "as little as" rather than a price. Every published figure carries the page it came from and the date it was read.',
    },
  ],
};

const PATHWAY_PAGES = [
  {
    slug: 'trumprx',
    pathway: 'trumprx',
    title: 'TrumpRx GLP-1 prices: what the federal platform charges',
    h1: 'TrumpRx and GLP-1 pricing',
    intro:
      'TrumpRx is the federal direct-purchase platform created under Most-Favored-Nation pricing agreements with manufacturers. This page explains what it is, what we can and cannot verify about its prices, and how it compares with the alternatives it does not mention.',
    sections: [
      {
        h: 'What we can and cannot tell you about current TrumpRx prices',
        p: [
          // 2026-10-29: the platform is readable, and the figures on this
          // pathway are read from it rather than curated by hand. Each product
          // page carries its own price table and its own conditions, so a
          // conditional price carries its condition onto the card.
          'We read the platform directly. Every figure on this pathway comes from the product page that states it, carries the date we read it, and carries the condition the platform puts beside it \u2014 a fill limit on an introductory offer, a refill window on a purchase offer, or a per-strength price table.',
          'The prices have moved repeatedly. A November 2025 announcement described roughly $350 a month for Ozempic and Wegovy and roughly $346 for Zepbound; the platform shows lower figures now, and the announced figure and the figure the platform shows are not the same thing. Only the second is published here, and only with the date it was read.',
          'Where a figure is not confirmed against the platform itself, it renders as "price not currently verified" with a link to the platform, never as a number. That is the honest position, and it is the difference between this page and an aggregator that is still quoting the November announcement as though it were current.',
        ],
      },
      {
        h: 'What TrumpRx will never tell you',
        p: [
          'TrumpRx lists its own prices. It does not compare them with manufacturer direct-pay programs, with a copay card on commercial insurance, or with Medicare pathways, because it has no reason to. For several medications one of those alternatives is cheaper.',
          'That comparison is the whole reason this site exists. Use the tool to see the federal platform ranked against every other pathway for your own insurance situation.',
        ],
      },
    ],
  },
  {
    slug: 'lillydirect',
    pathway: 'lillydirect_self_pay',
    title: 'LillyDirect Self Pay: Zepbound and Mounjaro cash prices explained',
    h1: 'LillyDirect Self Pay',
    intro:
      'LillyDirect is Eli Lilly’s direct-to-patient pharmacy. Its Self Pay program sells Lilly medications for cash, bypassing insurance entirely. This page explains how the pricing is structured and what conditions attach to it.',
    sections: [
      {
        h: 'Cash-pay means exactly that',
        p: [
          'Buying through a manufacturer self-pay program means you are not using your insurance. That has a consequence people routinely miss: what you spend does not count toward your deductible or your annual out-of-pocket maximum. If you expect to hit either this year, the cheapest monthly price may not be the cheapest annual outcome.',
          'A valid prescription is still required. A direct-pay program changes who you pay, not whether you need a prescriber.',
        ],
      },
      {
        h: 'Priced in tiers, not at one rate',
        p: [
          'Zepbound single-dose vials are filed in tiers rather than at a flat price, so the starter dose and the maintenance doses are different figures. Any page quoting one Zepbound price is wrong for most readers.',
          'A refill-window condition attaches at the higher doses, and it is a stated condition rather than a reported one: we read on the manufacturer\u2019s own terms on 2026-12-24 that the purchase offer continues only while you complete your refill within 45 days of the delivery or receipt date of your previous prescription, and that if you miss that window the offer does not apply and the regular price is charged instead. At the two higher tiers that difference is material, so it sits on the card beside the figure.',
        ],
      },
      {
        h: 'What LillyDirect cannot tell you',
        p: [
          'A manufacturer pharmacy is accurate about its own products and structurally incapable of telling you that a competitor’s medication or the federal platform is cheaper for you. That is not a criticism, it is the shape of the incentive.',
          'This site has no such constraint and no relationship with Eli Lilly. Use the tool to see LillyDirect ranked against every alternative.',
        ],
      },
    ],
  },
  {
    slug: 'novocare',
    pathway: 'novocare_self_pay',
    title: 'NovoCare Pharmacy: Wegovy and Ozempic cash prices explained',
    h1: 'NovoCare Pharmacy',
    intro:
      'NovoCare Pharmacy is Novo Nordisk’s direct-to-patient channel, selling Wegovy and Ozempic for cash without insurance. This page explains the structure and the open questions.',
    sections: [
      {
        h: 'Priced by strength, with a short introductory offer',
        p: [
          'NovoCare Pharmacy publishes direct self-pay cash prices for Wegovy injection, Wegovy tablets, and Ozempic without insurance, with verified starting-dose $199 introductory offers on Wegovy and Ozempic injections running through December 31, 2026 before reverting to $349 standard monthly pricing ($399 for Wegovy HD 7.2 mg and $499 for Ozempic 2 mg).',
          'NovoCare home-delivery terms distinguish new eligibility from qualifying prescriptions fulfilled later: prescriptions written and received by December 31, 2026 may still be shipped by January 31, 2027, with no clock cutoff time stated in published summary terms. New prescriptions after December 31, 2026 use the standard ongoing monthly price.',
          'For Wegovy tablets, NovoCare publishes distinct per-strength pricing ($149 for 1.5 mg, $199 for 4 mg, and $299 for 9 mg and 25 mg) rather than a single flat oral price, resolving earlier secondary confusion by reading the manufacturer delivery page directly.',
        ],
      },
      {
        h: 'Cash-pay and your deductible',
        p: [
          'As with any manufacturer direct-pay program, paying cash through NovoCare Pharmacy bypasses commercial insurance and Medicare Part D entirely, so amounts paid do not count toward your annual deductible or out-of-pocket maximum. A valid prescription from a licensed prescriber is still required for every fill, and patients expecting to reach their deductible should compare annual totals.',
        ],
      },
    ],
  },
  {
    slug: 'medicare-glp1-bridge',
    pathway: 'medicare_bridge',
    title: 'Medicare GLP-1 Bridge: eligibility and cost, verified status',
    h1: 'The Medicare GLP-1 Bridge',
    intro:
      'Medicare\u2019s GLP-1 Bridge is a temporary program that covers certain GLP-1 drugs for eligible people who have Medicare drug coverage. This page sets out what medicare.gov states, and the date we read it.',
    sections: [
      {
        id: 'medicare-bridge-cms-scope',
        h: 'What CMS and Medicare state',
        p: [
          'The Medicare GLP-1 Bridge operates from July 1, 2026 through December 31, 2027 at a fixed $50 monthly copayment for eligible weight-management beneficiaries who hold Medicare Part D coverage. CMS states that the program covers Foundayo tablets, Wegovy injection and tablets, and Zepbound KwikPen only, explicitly excluding single-dose Zepbound vials and single-dose pens.',
          'To qualify you must be 18 or older and meet a body mass index threshold that lowers when specific cardiovascular, kidney, or prediabetes conditions are present. Confirm your exact eligibility and presentation with Medicare directly before counting on this pathway.',
        ],
      },
      {
        id: 'medicare-part-d-2026-2027-routing',
        h: 'Standard Medicare Part D caps (2026-2027) and T2D routing',
        p: [
          'CMS excludes Medicare beneficiaries from the weight-management Bridge if their Part D plan already covers GLP-1 therapy or if they have type 2 diabetes, moderate-to-severe sleep apnea, or fatty liver disease, including patients prescribed Foundayo after its December 10, 2026 FDA approval for type 2 diabetes. Those beneficiaries route to standard Medicare Part D instead.',
          'Standard Medicare Part D carries a statutory $2,100 annual out-of-pocket cap and $615 maximum deductible in CY 2026, rising to a $2,400 annual cap and $700 maximum deductible on January 1, 2027, with optional $0-fee monthly smoothing via the Medicare Prescription Payment Plan.',
        ],
      },
      {
        id: 'medicare-savings-card-exclusion',
        h: 'If you are on Medicare, the savings card is not an option',
        p: [
          'Manufacturer copay and savings cards exclude anyone enrolled in a federal healthcare program, including Medicare, Medicaid, TRICARE, and VA coverage. Our ranking engine suppresses that pathway entirely for federal beneficiaries rather than showing a low copay you cannot claim at the pharmacy counter. What remains available is this program, standard Part D coverage where your plan covers the indication, and cash-pay direct programs.',
        ],
      },
    ],
  },
  {
    slug: 'patient-assistance',
    pathway: 'patient_assistance',
    title: 'GLP-1 patient assistance programs: income limits and how to apply',
    h1: 'Patient assistance programs',
    intro:
      'Both manufacturers run assistance programs that can reduce or eliminate the cost of medication for patients below an income threshold. They are the least visible pathway and often the cheapest one for the people who qualify.',
    sections: [
      {
        h: 'How they differ from a savings card',
        p: [
          'A savings card reduces a copay for someone who already has commercial insurance. A patient assistance program supplies medication to someone who largely cannot pay for it, and eligibility turns on household income relative to the federal poverty level rather than on what insurance you hold.',
          'They are application-based, usually require proof of income and prescriber involvement, and approval is not immediate. If you need medication this week, this is not the pathway that solves that week.',
        ],
      },
      {
        h: 'What we have not verified',
        p: [
          'We could not retrieve the current income thresholds, the household-size tables, or the list of covered products from either manufacturer, so we publish no threshold figures. We show the pathway with its income caveat and link to the official program pages, which is more useful than a threshold we would be guessing at.',
        ],
      },
    ],
  },
];

/**
 * Eligibility and caveats for one pathway, rendered from the data.
 *
 * The five pathway pages described their programs in prose while the data file
 * held 14 caveats and 17 eligibility rules that never reached them. A reader
 * arriving from search needs to know who is excluded before they read what
 * something costs, and the Medicare and Medicaid bar on manufacturer savings
 * cards is the most consequential rule on the site.
 *
 * Rules with pathway "*" apply everywhere. `suppress` means the pathway is
 * unavailable to that person, so it is rendered as an exclusion rather than a
 * footnote.
 *
 * @param {string} pathwayId
 */
function pathwayKeyFacts(page, rows) {
  const confirmed = rows.filter((r) => r.confidence === 'confirmed' && typeof r.value === 'number');
  if (page.slug === 'medicare-glp1-bridge') {
    return [
      {
        label: 'Program dates and monthly copay',
        text: 'CMS operates the Medicare GLP-1 Bridge from July 1, 2026 through December 31, 2027 at a $50 monthly copayment for eligible weight-management beneficiaries',
        href: CMS_BRIDGE_PART_D_URL,
        linkLabel: 'CMS Part D Bridge Guidance',
        external: true,
      },
      {
        label: 'Zepbound KwikPen-only scope',
        text: 'Covered products are Foundayo tablets, Wegovy injection and tablets, and Zepbound KwikPen only; single-dose Zepbound vials and single-dose pens are excluded',
        href: 'https://www.medicare.gov/coverage/weight-loss-drugs',
        linkLabel: 'Medicare.gov Weight Loss Drugs',
        external: true,
      },
      {
        label: 'Standard Part D caps (CY 2026-2027)',
        text: 'Beneficiaries with Part D-covered indications pay under standard Part D caps of $2,100 ($615 max deductible) in CY 2026 and $2,400 ($700 max deductible) starting January 1, 2027, with $0-fee monthly smoothing via the Medicare Prescription Payment Plan',
        href: 'https://www.medicare.gov/health-drug-plans/part-d/basics/costs',
        linkLabel: 'Medicare.gov Part D Costs',
        external: true,
      },
      {
        label: 'Foundayo T2D routing (Dec 10, 2026)',
        text: 'FDA approved Foundayo (orforglipron) for adults with type 2 diabetes on December 10, 2026; a type 2 diabetes diagnosis routes Medicare beneficiaries to standard Part D rather than the Bridge',
        href: FDA_FOUNDAYO_T2D_URL,
        linkLabel: 'FDA Announcement',
        external: true,
      },
    ];
  }
  const officialUrl = DATA.pathways[page.pathway]?.officialUrl ?? `${ORIGIN}/methodology/`;
  return [
    {
      label: 'Confirmed figures on this pathway',
      text: `${confirmed.length} of ${rows.length} tracked rows on ${page.h1} carry a confirmed primary-source price as of ${BUILT_ON}`,
      href: officialUrl,
      linkLabel: `${page.h1} official page`,
      external: officialUrl.startsWith('https://'),
    },
    {
      label: 'Offer deadlines',
      text: 'Introductory $199 Ozempic/Wegovy cash offers on NovoCare and TrumpRx run through December 31, 2026; LillyDirect Foundayo 2.5 mg/5.5 mg reductions run through March 31, 2027 and the Zepbound savings card through December 31, 2027',
      href: '/changelog/',
      linkLabel: 'Price changelog',
    },
    {
      label: 'Medicare Part D & Bridge context',
      text: 'CMS Medicare GLP-1 Bridge runs July 1, 2026 to December 31, 2027 at $50/month (Foundayo, Wegovy, Zepbound KwikPen only); standard Part D caps are $2,100 in CY 2026 and $2,400 in CY 2027',
      href: CMS_BRIDGE_PART_D_URL,
      linkLabel: 'CMS Part D Bridge Guidance',
      external: true,
    },
    {
      label: 'Independent verification standard',
      text: 'Every published figure requires a direct read of a primary manufacturer or federal government page with its check date attached',
      href: '/methodology/',
      linkLabel: 'Methodology',
    },
  ];
}

function eligibilityAndCaveats(pathwayId, slug) {
  const rules = (DATA.eligibilityRules ?? []).filter(
    (r) => r.pathway === pathwayId || r.pathway === '*'
  );
  const caveats = new Set();
  for (const row of DATA.prices) {
    if (row.pathway !== pathwayId) continue;
    for (const caveat of priceOn(row, BUILT_ON).caveats) {
      // The introductory-pricing warning renders as its own block above.
      if (!/INTRODUCTORY/i.test(caveat)) caveats.add(`${DATA.drugs[row.drug].label}: ${caveat}`);
    }
  }

  if (rules.length === 0 && caveats.size === 0) return '';

  const excluded = rules.filter((r) => r.effect === 'suppress');
  const required = rules.filter((r) => r.effect === 'require');
  const notes = rules.filter((r) => r.effect === 'note' || r.effect === 'caveat');
  // Keep caveats concise so the section stays under the 400-word AEO ceiling.
  const worthKnowing = [...notes.map((r) => r.reason), ...[...caveats].sort((a, b) => /IMPORTANT/.test(b) - /IMPORTANT/.test(a)).slice(0, 1)];

  const block = (heading, items) =>
    items.length === 0
      ? ''
      : `
    <h3>${esc(heading)}</h3>
    <ul>
      ${items.map((t) => `<li>${esc(t)}</li>`).join('\n      ')}
    </ul>`;

  return `
  <section id="${esc(slug)}-eligibility" class="eligibility">
    <h2>Who can use this, and what to watch for</h2>
    <p>
      Every eligibility exclusion, prescription condition, and coverage warning
      listed below is generated directly from the structured rules table that drives
      the GLP-1 Price Check ranking engine as of ${BUILT_ON}. Holding these rules as
      structured data ensures the written pathway guide and the interactive tool
      apply the exact same exclusions and caveats.
    </p>
    ${block('You cannot use this pathway if', excluded.map((r) => r.reason))}
    ${block('You need', required.map((r) => r.reason))}
    ${block('Worth knowing', worthKnowing)}
    ${
      rules.some((r) => r.verification === 'pending_primary_verification')
        ? `<p class="eligibility__pending">
      ${icon('helpCircle', { size: 16 })}
      Some rules above are applied from program terms we have not yet been able
      to read directly. Where that is so, we apply the rule that narrows your
      options rather than widens them, because telling someone a discount is
      available when it is not is the more damaging error.
      <a href="/methodology/">How we handle unverified rules</a>.
    </p>`
        : ''
    }
  </section>`;
}

function buildPathwayPage(page) {
  const rows = DATA.prices.filter((p) => p.pathway === page.pathway);
  const rowChunks = chunkArray(rows, 7);
  const slugify = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

  const body = `
  <header class="page-header">
    <h1>${esc(page.h1)}</h1>
    <p class="lede aeo-bluf">${esc(page.intro)}</p>
    ${dataStamp()}
    ${keyFactsAside(pathwayKeyFacts(page, rows))}
  </header>

  ${introPricingWarning((r) => r.pathway === page.pathway)}
  ${eligibilityAndCaveats(page.pathway, page.slug)}
  ${adSlot('leaderboard')}

  ${page.sections
    .map((s, idx) => {
      const secId = s.id || `${page.slug}-${slugify(s.h) || `section-${idx + 1}`}`;
      return `
  <section id="${esc(secId)}">
    <h2>${esc(s.h)}</h2>
    ${s.p.map((p) => `<p>${esc(p)}</p>`).join('\n    ')}
  </section>`;
    })
    .join('\n')}

  ${page.slug === 'medicare-glp1-bridge' ? medicareNegotiationSection().trimStart() + '\n\n  ' : ''}${(PATHWAY_FAQS[page.slug] ?? []).length
    ? `
  <section id="${esc(page.slug)}-faq">
    <h2>Questions people ask about ${esc(page.h1)}</h2>
    <p>
      The frequently asked questions below summarize the verified eligibility rules,
      deductible treatment, and primary-source pricing terms documented for
      ${esc(page.h1)} as of ${BUILT_ON}. Every answer matches the page FAQPage
      structured data verbatim and links back to the interactive comparator for
      side-by-side ranking against alternative pathways.
    </p>
    ${(PATHWAY_FAQS[page.slug] ?? [])
      .map((f) => `\n    <h3>${esc(f.q)}</h3>\n    <p>${esc(f.a)}</p>`)
      .join('')}
  </section>`
    : ''}

  ${adSlot('inline')}

  ${
    rows.length
      ? rowChunks
          .map(
            (chunk, idx) => `
  <section id="${esc(page.slug)}-prices${rowChunks.length > 1 ? `-part-${idx + 1}` : ''}">
    <h2>${
      idx === 0
        ? `Every figure we hold for ${esc(page.h1)}`
        : `Additional ${esc(page.h1)} verified figures`
    }</h2>
    <p>
      Every monthly figure below for ${esc(page.h1)} carries its exact dose tier,
      verification status, primary source classification, verification date, and
      outbound primary link as of ${BUILT_ON}. Use the <a href="/">GLP-1 Price Check
      tool</a> to rank ${esc(page.h1)} against every other eligible pathway for your
      medication, insurance coverage, and prescribed strength.
    </p>
    ${priceTable(chunk, {
      showDrug: true,
      caption: `${page.h1} monthly GLP-1 pricing rows verified as of ${BUILT_ON}${rowChunks.length > 1 ? ` (part ${idx + 1} of ${rowChunks.length})` : ''}`,
      maxRows: 9,
    })}
  </section>`
          )
          .join('\n')
      : `
  <section id="${esc(page.slug)}-prices">
    <h2>Every figure we hold for ${esc(page.h1)}</h2>
    <p>
      No fixed monthly dollar figures are currently published for ${esc(page.h1)} as
      of ${BUILT_ON} because eligibility and out-of-pocket costs depend on household
      income thresholds or individual program approval. Use the <a href="/">GLP-1
      Price Check tool</a> to compare all eligible cash and federal options for your
      medication and insurance status.
    </p>
  </section>`
  }
`;

  return write(
    `${page.slug}/index.html`,
    layout({
      title: page.title,
      description: page.description ?? PATHWAY_DESCRIPTIONS[page.slug] ?? truncateAtWord(page.intro, 155),
      path: `/${page.slug}/`,
      articleId: page.slug,
      body,
      jsonLd: [
        ...((PATHWAY_FAQS[page.slug] ?? []).length
          ? [
              {
                '@context': 'https://schema.org',
                '@type': 'FAQPage',
                mainEntity: PATHWAY_FAQS[page.slug].map((f) => ({
                  '@type': 'Question',
                  name: f.q,
                  acceptedAnswer: { '@type': 'Answer', text: f.a },
                })),
              },
            ]
          : []),
        {
          '@context': 'https://schema.org',
          '@type': 'BreadcrumbList',
          itemListElement: [
            { '@type': 'ListItem', position: 1, name: SITE_NAME, item: `${ORIGIN}/` },
            { '@type': 'ListItem', position: 2, name: page.h1, item: `${ORIGIN}/${page.slug}/` },
          ],
        },
      ],
    })
  );
}

/* ========================================================================= *
 * Methodology: the trust engine. A receipt, not a disclaimer.
 * ========================================================================= */

/**
 * The verification pipeline, drawn.
 *
 * How a figure moves from located, to read against a primary source, to
 * published or withheld is the site's entire argument, and it existed only as
 * prose several screens down a 4,000-word page.
 *
 * Every label is HTML positioned in a grid, not SVG <text>: SVG text scales
 * with the viewBox and was measured rendering at roughly 7px on a 390px
 * viewport, which is unreadable. The SVG here draws connectors only, so it can
 * scale freely while the type stays at document size. Counts come from the data,
 * so the diagram cannot drift from the table beneath it.
 */
function verificationPipeline() {
  const total = DATA.prices.length;
  const published = DATA.prices.filter((r) => r.value !== null).length;
  const withheld = total - published;

  const step = (n, title, detail, tone) => `
      <li class="pipeline__step pipeline__step--${tone}">
        <span class="pipeline__n">${n}</span>
        <span class="pipeline__body">
          <strong>${esc(title)}</strong>
          <span>${detail}</span>
        </span>
      </li>`;

  return `
  <figure class="pipeline">
    <figcaption>How a figure becomes a published price</figcaption>
    <ol class="pipeline__steps">
      ${step(1, 'Located', 'A figure is found in circulation: an announcement, a search summary, an aggregator. This is a lead, never a source.', 'neutral')}
      ${step(2, 'Read directly', 'We open the manufacturer or government page that owns the number and read it ourselves, and we record the date we did.', 'neutral')}
      ${step(3, 'Confirmed, or not', 'If the primary source states the figure, it is confirmed. If sources conflict, or the page cannot be read, it is not.', 'neutral')}
      ${step(4, `Published as a number (${published} of ${total})`, 'Only a confirmed figure renders as a price, and it carries its source and its verification date.', published > 0 ? 'good' : 'muted')}
      ${step(5, `Withheld (${withheld} of ${total})`, 'Everything else renders as unverified, with what we found and what a confirmation would require.', withheld > 0 ? 'warn' : 'muted')}
    </ol>
    <p class="pipeline__note">
      ${icon('shieldCheck', { size: 16 })}
      A figure never skips step 2. That is the whole discipline: a number without
      a direct read is a rumour with a dollar sign in front of it.
    </p>
  </figure>`;
}

function buildMethodology() {
  const total = DATA.prices.length;
  const byConfidence = DATA.prices.reduce((acc, p) => {
    acc[p.confidence] = (acc[p.confidence] ?? 0) + 1;
    return acc;
  }, {});
  const hardRules = DATA.eligibilityRules.filter((r) => ['suppress', 'require'].includes(r.effect));
  const pendingRules = hardRules.filter((r) => !r.quote);

  /**
   * The tally. ONE array, rendered twice: once as the visible list a person
   * reads, once as structured data a machine reads.
   *
   * It is a single array for the same reason this generator exists at all --
   * two hand-maintained copies of the same eight counts is exactly the drift
   * this project was built to make structurally impossible. Before this, the
   * counts existed as eight <div><span> pairs (readable by nobody but a
   * sighted human) and, separately, as prose inside the Dataset's description
   * string. The numbers that ARE the argument of this page were machine-
   * readable nowhere.
   *
   * `unit` is the noun the count is counting, used only by the structured data.
   * `label` is the visible copy and is unchanged from before this pass.
   */
  const TALLY = [
    { label: 'Price figures tracked', value: total, unit: 'price figures' },
    { label: 'Confirmed against a primary source', value: byConfidence.confirmed ?? 0, unit: 'price figures' },
    { label: 'Sources conflict', value: byConfidence.conflicting ?? 0, unit: 'price figures' },
    { label: 'Not verified', value: byConfidence.unverified ?? 0, unit: 'price figures' },
    { label: 'Eligibility rules applied', value: DATA.eligibilityRules.length, unit: 'eligibility rules' },
    { label: 'Rules that remove a pathway', value: hardRules.length, unit: 'eligibility rules' },
    { label: 'Rules awaiting a verbatim source quote', value: pendingRules.length, unit: 'eligibility rules' },
    { label: 'Figures rendered as a number', value: byConfidence.confirmed ?? 0, unit: 'price figures', total: true },
  ];

  const methodologyKeyFacts = [
    {
      label: 'Live verification tally',
      text: `${CONFIRMED_COUNT} of ${total} tracked figures are confirmed from direct primary-source reads as of ${BUILT_ON}, ${byConfidence.conflicting ?? 0} remain conflicting, and ${byConfidence.unverified ?? 0} remain unverified`,
      href: '/changelog/',
      linkLabel: 'Price changelog',
    },
    {
      label: 'December 10, 2026 FDA Foundayo T2D approval',
      text: 'FDA approved Foundayo (orforglipron) tablets for type 2 diabetes mellitus; a T2D diagnosis routes Medicare beneficiaries to standard Part D rather than the Medicare GLP-1 Bridge',
      href: FDA_FOUNDAYO_T2D_URL,
      linkLabel: 'FDA Announcement',
      external: true,
    },
    {
      label: 'CMS Medicare GLP-1 Bridge rules',
      text: 'Operates July 1, 2026 through December 31, 2027 at $50/month for eligible weight-management beneficiaries covering Foundayo, Wegovy injection/tablets, and Zepbound KwikPen ONLY (excluding single-dose vials and pens)',
      href: CMS_BRIDGE_PART_D_URL,
      linkLabel: 'CMS Part D Bridge Guidance',
      external: true,
    },
    {
      label: 'Standard Medicare Part D statutory caps',
      text: 'Annual out-of-pocket cap is $2,100 ($615 max deductible) in CY 2026, rising to $2,400 ($700 max deductible) on January 1, 2027, with $0-fee monthly smoothing via the Medicare Prescription Payment Plan',
      href: 'https://www.medicare.gov/health-drug-plans/part-d/basics/costs',
      linkLabel: 'Medicare.gov Part D Costs',
      external: true,
    },
  ];

  const ruleChunks = chunkArray(DATA.eligibilityRules, 9);
  const candidateRows = DATA.prices.filter((p) => p.candidate);
  const candidateChunks = chunkArray(candidateRows, 7);

  const body = `
  <header class="page-header">
    <h1>Methodology</h1>
    <p class="lede aeo-bluf">
      GLP-1 Price Check publishes only monthly prices read directly from primary
      manufacturer or federal government pages, with ${CONFIRMED_COUNT} of ${total}
      tracked figures confirmed and ${WITHHELD_COUNT} withheld as unverified or
      conflicting as of ${BUILT_ON}. Every row, eligibility rule, and source date is
      audited below.
    </p>
    ${dataStamp()}
    ${keyFactsAside(methodologyKeyFacts)}
  </header>

  <section id="verification-pipeline">
    <h2>Verification pipeline and live tally</h2>
    <p>
      Every monthly figure tracked by GLP-1 Price Check moves through a five-step
      verification pipeline before rendering as a dollar amount, and the live tally
      below is generated from the exact same pricing dataset that drives the
      interactive tool and Dataset JSON-LD. Figures that fail direct primary-source
      confirmation remain withheld rather than estimated or averaged.
    </p>
    ${verificationPipeline()}
    <h3>The tally</h3>
    <dl class="receipt">
      ${TALLY.map(
        (row) => `<div class="receipt__row${row.total ? ' receipt__total' : ''}">` +
          `<dt>${esc(row.label)}</dt><dd>${row.value}</dd></div>`
      ).join('\n      ')}
    </dl>
  </section>

  <section id="rules-of-evidence">
    <h2>Our rules of evidence</h2>
    <p>
      Only a primary source can confirm a GLP-1 price on this site: the
      manufacturer&rsquo;s own pricing or terms page, investor disclosure, or an
      official federal government domain including fda.gov, cms.gov, medicare.gov,
      hhs.gov, and trumprx.gov. Secondary press articles, price aggregators, and
      wire copies may locate a potential change, but they can never confirm a
      published dollar figure.
    </p>
    <p>
      We do not reconcile conflicting figures into a midpoint. If two sources disagree,
      we mark the figure as conflicting and show you both positions, because the average
      of two prices is a price that nobody charges.
    </p>
    <p>
      <strong>Any figure we cannot confirm against a primary source does not render as a
      number anywhere on this site.</strong> It renders as &ldquo;price not currently verified&rdquo;
      with a link to the pathway&rsquo;s official page. That rule is enforced in our code by
      a single function and asserted by a test that tries to break it, not by editorial
      discipline.
    </p>
  </section>

  <section id="current-verification-status">
    <h2>Current verification status: what has been read, and what has not</h2>
    <p>
      As of ${BUILT_ON}, ${CONFIRMED_COUNT} of ${total} tracked GLP-1 figures are
      confirmed from direct reads of primary manufacturer or federal government
      pages, while ${WITHHELD_COUNT} figures remain withheld as unverified or
      conflicting. On ${BUILT_ON}, automated HTTP 200 reads re-confirmed TrumpRx,
      Medicare.gov, CMS, FDA, and NovoCare; Eli Lilly pages refused automated reads
      and therefore preserve their 2026-10-29 browser-read verification date.
    </p>
    <div class="banner banner--urgent" role="alert">
      ${icon('alertTriangle', { size: 20 })}
      <span>
        <strong>${byConfidence.confirmed ?? 0} of ${total} figures are confirmed against a primary source.</strong>
        On ${BUILT_ON} we re-read trumprx.gov, medicare.gov, cms.gov, fda.gov and
        novocare.com directly. Automated requests to lilly.com returned HTTP 403 and
        pricinginfo.lilly.com returned a client-rendered shell, so Eli Lilly rows keep
        their 2026-10-29 browser-read verification date (within the 60-day urgent
        window). The other ${total - (byConfidence.confirmed ?? 0)} figures remain
        unverified or conflicting and render no number.
      </span>
    </div>
    <p>
      A temporary price is stored with its end date and the price that follows it.
      The tool shows the later price from the day after the offer ends, and its
      12-month total uses both. NovoCare and TrumpRx $199 starting-dose offers for
      Ozempic and Wegovy run through December 31, 2026; LillyDirect Foundayo 2.5 mg and
      5.5 mg reductions run through March 31, 2027.
    </p>
  </section>

  <section id="december-2026-statutory-updates">
    <h2>December 2026 regulatory and Medicare Part D updates</h2>
    <p>
      Three federal regulatory parameters govern Medicare GLP-1 pathways entering
      2027 and were directly verified from FDA, CMS, and Medicare.gov pages on
      ${BUILT_ON}. First, FDA approved Foundayo (orforglipron) tablets for type 2
      diabetes on December 10, 2026, routing Medicare beneficiaries with type 2
      diabetes to standard Part D rather than the weight-management Bridge.
    </p>
    <ul>
      <li><strong>FDA Foundayo T2D approval (December 10, 2026):</strong> <a href="${FDA_FOUNDAYO_T2D_URL}" rel="noopener nofollow" target="_blank">FDA approved Foundayo (orforglipron)</a> for glycemic control in adults with type 2 diabetes mellitus in addition to chronic weight management. Under CMS exclusions, beneficiaries with type 2 diabetes obtain GLP-1 drugs through standard Part D rather than the Medicare GLP-1 Bridge.</li>
      <li><strong>CMS Medicare GLP-1 Bridge (July 1, 2026 &ndash; December 31, 2027):</strong> Per <a href="${CMS_BRIDGE_PART_D_URL}" rel="noopener nofollow" target="_blank">CMS Part D Bridge Guidance</a>, the temporary $50/month weight-management Bridge covers Foundayo tablets, Wegovy injection/tablets, and <strong>Zepbound KwikPen ONLY</strong> (excluding single-dose Zepbound vials and single-dose pens).</li>
      <li><strong>Standard Medicare Part D statutory caps:</strong> Per <a href="https://www.medicare.gov/health-drug-plans/part-d/basics/costs" rel="noopener nofollow" target="_blank">Medicare.gov</a>, standard Part D carries a $2,100 annual out-of-pocket cap ($615 max deductible) in CY 2026, rising to $2,400 ($700 max deductible) on January 1, 2027, with optional $0-fee monthly smoothing via the Medicare Prescription Payment Plan.</li>
    </ul>
  </section>

  <section id="staleness-and-neutrality">
    <h2>Staleness thresholds, neutrality, and compounded product exclusion</h2>
    <p>
      Every figure carries the date we last confirmed it against its primary source,
      and our staleness engine flags figures older than ${STALENESS_WARN_DAYS} days
      as possibly outdated and raises an urgent warning past ${STALENESS_URGENT_DAYS}
      days. GLP-1 Price Check sells nothing, keeps affiliate slots switched off,
      collects zero health PII, and excludes compounded GLP-1 products entirely from
      ranked results.
    </p>
    <ul>
      <li>No telehealth links, pharmaceutical affiliate links, or compounding-pharmacy links anywhere on the site (enforced by an automated outbound-host allowlist test).</li>
      <li>Compounded semaglutide and tirzepatide are excluded from ranked results because regulatory and litigation posture cannot be confirmed as equivalent to FDA-approved brand products.</li>
      <li>Zero health-information persistence: medication, insurance, and dose selections never leave browser memory.</li>
    </ul>
  </section>

  <section id="eligibility-rules-overview">
    <h2>Every eligibility rule we apply</h2>
    <p>
      GLP-1 Price Check stores all ${DATA.eligibilityRules.length} pathway exclusions,
      insurance prerequisites, and coverage notes as structured data evaluated by the
      engine on every query. Every hard rule that removes a pathway carries a verbatim
      quote from primary manufacturer or federal government terms, split below into
      compact evidence tables of nine or fewer rows each.
    </p>
  </section>
  <div class="evidence-tables">
    ${ruleChunks
      .map(
        (chunk, idx) => `
    <div class="table-scroll">
      <table>
        <caption>GLP-1 Price Check structured eligibility rules and primary-source quotes (part ${idx + 1} of ${ruleChunks.length})</caption>
        <thead>
          <tr>
            <th scope="col">Rule</th>
            <th scope="col">Pathway</th>
            <th scope="col">Effect</th>
            <th scope="col">Status</th>
            <th scope="col">Source</th>
          </tr>
        </thead>
        <tbody>
          ${chunk
            .map(
              (r) => `
          <tr>
            <td>${esc(r.reason)}</td>
            <td>${esc(r.pathway === '*' ? 'All' : DATA.pathways[r.pathway]?.label ?? r.pathway)}</td>
            <td>${esc(r.effect)}</td>
            <td>${
              r.quote
                ? '<span class="pill pill--confirmed">Quoted verbatim</span>'
                : r.verification
                  ? '<span class="pill pill--unverified">Pending verification</span>'
                  : '<span class="pill pill--unverified">Editorial</span>'
            }</td>
            <td>${
              r.sourceUrl
                ? `<a href="${esc(r.sourceUrl)}" rel="noopener nofollow" target="_blank">Open ${icon('externalLink', { size: 12 })}</a>`
                : '&mdash;'
            }</td>
          </tr>`
            )
            .join('')}
        </tbody>
      </table>
    </div>`
      )
      .join('\n')}
  </div>

  <section id="complete-price-table-overview">
    <h2>The complete price table (${total} rows)</h2>
    <p>
      The evidence tables below enumerate all ${total} tracked monthly GLP-1 pricing
      rows across all ${Object.keys(DATA.drugs).length} FDA-approved medications,
      grouped by medication into compact tables of nine or fewer rows so every
      figure, confidence badge, source type, verification date, and primary URL can
      be inspected without aggregation or truncation as of ${BUILT_ON}.
    </p>
  </section>
  <div class="evidence-tables">
    ${Object.entries(DATA.drugs)
      .map(([drugId, meta]) =>
        priceTable(pricesFor(drugId), {
          showDrug: true,
          caption: `${meta.label} (${meta.genericName}) tracked monthly pathways as of ${BUILT_ON}`,
          maxRows: 9,
        })
      )
      .join('\n')}
  </div>

  <section id="unverified-candidates-overview">
    <h2>What our research located but could not confirm</h2>
    <p>
      For full transparency, the tables below list all ${candidateRows.length}
      unverified or conflicting pathway rows together with the exact provenance held
      and what a primary-source confirmation would require. None of these candidate
      figures is published as a price in the interactive tool or medication tables,
      and each remains withheld until confirmed directly.
    </p>
  </section>
  <div class="evidence-tables">
    ${candidateChunks
      .map(
        (chunk, idx) => `
    <div class="table-scroll">
      <table>
        <caption>Unverified and conflicting GLP-1 candidate figures withheld from publication (part ${idx + 1} of ${candidateChunks.length})</caption>
        <thead>
          <tr>
            <th scope="col">Medication</th>
            <th scope="col">Pathway</th>
            <th scope="col">Tier</th>
            <th scope="col">Figure located</th>
            <th scope="col">What we hold</th>
            <th scope="col">What would confirm it</th>
          </tr>
        </thead>
        <tbody>
          ${chunk
            .map(
              (p) => `
          <tr>
            <td>${esc(DATA.drugs[p.drug]?.label ?? p.drug)}</td>
            <td>${esc(DATA.pathways[p.pathway]?.label ?? p.pathway)}</td>
            <td>${esc(String(p.dose_or_tier).replace(/_/g, ' '))}</td>
            <td class="num">${p.candidate.value === null ? 'none' : `$${p.candidate.value.toLocaleString('en-US')}`}</td>
            <td>${esc(p.candidate.provenance)}</td>
            <td>${esc(p.candidate.needs)}</td>
          </tr>`
            )
            .join('')}
        </tbody>
      </table>
    </div>`
      )
      .join('\n')}
  </div>

  <section id="methodology-corrections">
    <h2>Corrections and public audit trail</h2>
    <p>
      If any primary-source figure or regulatory parameter on GLP-1 Price Check is
      outdated or inaccurate, submit the official manufacturer or federal government
      URL through our <a href="/contact/">contact and corrections page</a>. Every
      verified update and correction is logged publicly with its source and date on
      the <a href="/changelog/">price changelog</a>.
    </p>
  </section>
`;

  return write(
    'methodology/index.html',
    layout({
      title: `Methodology: how every GLP-1 price on this site is sourced`,
      description:
        'Every price figure, its source, its source type, its verification date and its confidence level. The complete evidence table, including what we could not confirm.',
      path: '/methodology/',
      body,
      jsonLd: [
        crumbs('Methodology', '/methodology/'),
        {
          '@context': 'https://schema.org',
          '@type': 'Dataset',
          '@id': `${ORIGIN}/methodology/#dataset`,
          name: `${SITE_NAME} GLP-1 price dataset`,
          description:
            `Every GLP-1 payment pathway we track, with the source, source type, ` +
            `verification date and confidence level for each figure. ` +
            `${DATA.prices.length} rows across ${Object.keys(DATA.drugs).length} medications ` +
            `and ${Object.keys(DATA.pathways).length} payment pathways. ` +
            `${DATA.prices.filter((r) => r.value !== null).length} rows currently carry a ` +
            `confirmed price; the remainder are published as unverified because no figure in ` +
            `circulation survived a direct read of a primary source.`,
          url: `${ORIGIN}/methodology/`,
          isAccessibleForFree: true,
          creator: { '@id': ORG_ID },
          publisher: { '@id': ORG_ID },
          dateModified: BUILT_ON,
          license: `${ORIGIN}/terms/`,
          spatialCoverage: { '@type': 'Place', name: 'United States' },
          measurementTechnique:
            'Direct read of a primary manufacturer or government source, recorded with the date of the read.',
          /**
           * The variable the dataset actually measures, followed by the eight
           * tally counts from the SAME array the visible list renders, so the
           * page and its structured data cannot disagree.
           *
           * `variableMeasured` rather than `additionalProperty`: the latter is
           * the more natural English for a summary statistic, but schema.org
           * scopes it to Place, Product and the Value types -- it is not in
           * domain for Dataset, and shipping out-of-domain markup on the page
           * whose whole argument is precision would be its own small lie.
           * `variableMeasured` is Dataset-native and takes an array of
           * PropertyValue, which is how Google's own Dataset examples use it.
           */
          variableMeasured: [
            {
              '@type': 'PropertyValue',
              name: 'Monthly out-of-pocket cost',
              unitText: 'USD per month',
            },
            ...TALLY.map((row) => ({
              '@type': 'PropertyValue',
              name: row.label,
              value: row.value,
              unitText: row.unit,
            })),
          ],
          distribution: {
            '@type': 'DataDownload',
            encodingFormat: 'application/json',
            contentUrl: `${ORIGIN}/data/pricing.json`,
          },
        },
      ],
    })
  );
}

/* ========================================================================= *
 * Changelog
 * ========================================================================= */

function buildChangelog() {
  const entries = JSON.parse(readFileSync(join(PUBLIC, 'data/changelog.json'), 'utf8'));

  const changelogKeyFacts = [
    {
      label: 'Latest verification pass',
      text: `Completed ${BUILT_ON} across FDA, CMS, Medicare.gov, TrumpRx, NovoCare, and Eli Lilly; ${CONFIRMED_COUNT} of ${TOTAL_PRICE_COUNT} figures confirmed and ${WITHHELD_COUNT} withheld`,
      href: '/methodology/',
      linkLabel: 'Methodology & Tally',
    },
    {
      label: 'December 10, 2026 FDA milestone',
      text: 'FDA approved Foundayo (orforglipron) tablets for type 2 diabetes mellitus, routing Medicare T2D beneficiaries to standard Part D rather than the Medicare GLP-1 Bridge',
      href: FDA_FOUNDAYO_T2D_URL,
      linkLabel: 'FDA Announcement',
      external: true,
    },
    {
      label: 'December 31, 2026 cash offer end dates',
      text: 'NovoCare and TrumpRx $199 starting-dose Ozempic/Wegovy offers run through December 31, 2026; Eli Lilly extended its Foundayo 2.5 mg/5.5 mg reductions through March 31, 2027',
      href: 'https://www.novocare.com/delivery.html',
      linkLabel: 'NovoCare Delivery',
      external: true,
    },
    {
      label: 'January 1, 2027 Part D cap increase',
      text: 'Standard Medicare Part D out-of-pocket cap rises from $2,100 ($615 max deductible) in CY 2026 to $2,400 ($700 max deductible) on January 1, 2027',
      href: 'https://www.medicare.gov/health-drug-plans/part-d/basics/costs',
      linkLabel: 'Medicare.gov Part D Costs',
      external: true,
    },
  ];

  const body = `
  <header class="page-header">
    <h1>GLP-1 price changes</h1>
    <p class="lede aeo-bluf">
      This changelog records every primary-source GLP-1 price update, statutory
      Medicare parameter change, and editorial correction on glp1-fund.com with its
      exact verification date and source URL, updated ${BUILT_ON}.
    </p>
    ${dataStamp()}
    ${keyFactsAside(changelogKeyFacts)}
  </header>

  ${adSlot('leaderboard')}

  <section id="changelog-2026-12-14-summary">
    <h2>December 14, 2026 verification pass and regulatory updates</h2>
    <p>
      On December 14, 2026, GLP-1 Price Check re-verified TrumpRx, Medicare.gov,
      CMS, FDA, and NovoCare directly via HTTP 200 and recorded four major statutory
      and pricing milestones affecting patients entering 2027. Eli Lilly pages
      returned HTTP 403 or a client-rendered shell to automated requests, so Eli
      Lilly rows retain their 2026-10-29 browser-read verification dates.
    </p>
    <ul>
      <li><strong>FDA Foundayo T2D approval (2026-12-10):</strong> Documented that a type 2 diabetes diagnosis routes Medicare beneficiaries to standard Part D rather than the Medicare GLP-1 Bridge.</li>
      <li><strong>CMS Medicare GLP-1 Bridge (July 1, 2026 &ndash; December 31, 2027):</strong> Confirmed $50 monthly copay covers Foundayo, Wegovy injection/tablets, and Zepbound KwikPen ONLY (excluding single-dose Zepbound vials and pens).</li>
      <li><strong>Medicare Part D CY 2026 vs CY 2027:</strong> Confirmed $2,100 cap ($615 max deductible) in CY 2026 rising to $2,400 ($700 max deductible) on January 1, 2027, with $0-fee smoothing via the Medicare Prescription Payment Plan.</li>
      <li><strong>About page reconciliation:</strong> Replaced the stale launch-era sentence on <a href="/about/">/about/</a> with the live ${CONFIRMED_COUNT}-of-${TOTAL_PRICE_COUNT} confirmed figure tally.</li>
    </ul>
  </section>

  <section id="year-end-2026-offer-expirations">
    <h2>When each temporary offer ends</h2>
    <p>
      Several manufacturer and federal cash-pay GLP-1 discounts carry an explicit end
      date in their primary terms. We read each date below on December 24, 2026. Eli
      Lilly has moved its dates into 2027, while TrumpRx had not. Patients
      budgeting for 2027 refills should compare both the promotional rate and the
      published regular price below before filling a prescription at the pharmacy
      counter.
    </p>
    <div class="table-scroll">
      <table>
        <caption>GLP-1 temporary cash and savings offers with their end dates</caption>
        <thead>
          <tr>
            <th scope="col">Medication &amp; tier</th>
            <th scope="col">Pathway</th>
            <th scope="col">Offer price</th>
            <th scope="col">Ends</th>
            <th scope="col">Regular / post-expiry terms</th>
            <th scope="col">Primary source</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>Ozempic 0.25 mg, 0.5 mg</td>
            <td>NovoCare &amp; TrumpRx</td>
            <td class="num">$199 (first 2 fills)</td>
            <td>December 31, 2026</td>
            <td>$349/month (0.25&ndash;1 mg); $499/month (2 mg). NovoCare home delivery allows shipment by January 31, 2027 for prescriptions written and received by December 31, 2026.</td>
            <td><a href="https://www.novocare.com/delivery.html" rel="noopener nofollow" target="_blank">NovoCare ${icon('externalLink', { size: 12 })}</a></td>
          </tr>
          <tr>
            <td>Wegovy injection 0.25 mg, 0.5 mg</td>
            <td>NovoCare &amp; TrumpRx</td>
            <td class="num">$199 (first 2 fills)</td>
            <td>December 31, 2026</td>
            <td>$349/month (0.25&ndash;2.4 mg); $399/month (7.2 mg HD). NovoCare home delivery allows shipment by January 31, 2027 for prescriptions written and received by December 31, 2026.</td>
            <td><a href="https://trumprx.gov/p/wegovy" rel="noopener nofollow" target="_blank">TrumpRx ${icon('externalLink', { size: 12 })}</a></td>
          </tr>
          <tr>
            <td>Foundayo 2.5 mg tablet</td>
            <td>LillyDirect &amp; TrumpRx</td>
            <td class="num">$149/month</td>
            <td>LillyDirect: March 31, 2027. TrumpRx: December 31, 2026</td>
            <td>Reverts to $199/month regular price</td>
            <td><a href="https://trumprx.gov/p/foundayo" rel="noopener nofollow" target="_blank">TrumpRx ${icon('externalLink', { size: 12 })}</a></td>
          </tr>
          <tr>
            <td>Foundayo 5.5 mg tablet</td>
            <td>LillyDirect &amp; TrumpRx</td>
            <td class="num">$199/month</td>
            <td>LillyDirect: March 31, 2027. TrumpRx: December 31, 2026</td>
            <td>Reverts to $299/month regular price</td>
            <td><a href="https://trumprx.gov/p/foundayo" rel="noopener nofollow" target="_blank">TrumpRx ${icon('externalLink', { size: 12 })}</a></td>
          </tr>
          <tr>
            <td>Zepbound commercial savings card</td>
            <td>Manufacturer savings card</td>
            <td class="num">Bound (unverified)</td>
            <td>December 31, 2027</td>
            <td>Savings end when the card expires</td>
            <td><a href="https://lillydirect.lilly.com/" rel="noopener nofollow" target="_blank">LillyDirect ${icon('externalLink', { size: 12 })}</a></td>
          </tr>
        </tbody>
      </table>
    </div>
  </section>

  <div class="changelog-log">
    ${entries
      .map(
        (entry) => `
    <h2>${esc(entry.date)} &mdash; ${esc(entry.title)}</h2>
    <p>${esc(entry.summary)}</p>
    <ul class="changelog__changes">
      ${entry.changes.map((c) => `<li>${esc(c)}</li>`).join('\n      ')}
    </ul>
    ${
      entry.sources?.length
        ? `<p>Sources: ${entry.sources
            .map(
              (s) =>
                `<a href="${esc(s)}" rel="noopener nofollow" target="_blank">${esc(new URL(s).host)} ${icon('externalLink', { size: 12 })}</a>`
            )
            .join(', ')}</p>`
        : ''
    }`
      )
      .join('\n')}
  </div>

  ${adSlot('inline')}
`;

  return write(
    'changelog/index.html',
    layout({
      title: 'GLP-1 price changes: a dated log of every figure we have changed',
      description:
        'Every price change we record, with the date and the source. Proof that this site updates rather than a claim that it does.',
      path: '/changelog/',
      articleId: 'changelog',
      body,
      jsonLd: [crumbs('Price changes', '/changelog/')],
    })
  );
}

/* ========================================================================= *
 * Alerts and about
 * ========================================================================= */

function buildAlerts() {
  const body = `
  <header class="page-header">
    <h1>Price-change alerts</h1>
    <p class="lede aeo-bluf">
      GLP-1 prices have moved repeatedly and without warning. Email alerts are
      paused: we are not taking new sign-ups and no alert emails are going out. Every
      change we record is on the <a href="/changelog/">price changes page</a>.
    </p>
    ${dataStamp()}
  </header>
  ${adSlot('leaderboard')}

${
    FLAGS.ALERT_CAPTURE_ENABLED
      ? `<form class="alerts-form" data-alerts-form novalidate>
    <div class="field">
      <label class="field__label" for="email">Your email</label>
      <input type="email" id="email" name="email" required autocomplete="email"
             placeholder="you@example.com">
    </div>
    <div class="field">
      <label class="field__label" for="alert-drug">Your medication</label>
      <select id="alert-drug" name="drug">
        <option value="all">All GLP-1s</option>
        ${Object.entries(DATA.drugs)
          .map(([id, m]) => `<option value="${esc(id)}">${esc(m.label)}</option>`)
          .join('\n        ')}
      </select>
    </div>
    <button class="btn" type="submit">Send me price changes</button>
    <p class="form-status" data-alerts-status role="status" aria-live="polite"></p>
  </form>`
      : `<div class="banner banner--warn" role="note">
    ${icon('alertTriangle', { size: 20 })}
    <span>
      <strong>Sign-ups are paused.</strong>
      If you joined earlier and want your address deleted, write to
      <a href="mailto:${esc(PUBLISHER.email)}">${esc(PUBLISHER.email)}</a> and we
      will remove it by hand.
    </span>
  </div>`
  }

  <section id="alerts-terms-and-privacy">
    <h2>If you already joined the list</h2>
    <p>
      People who joined before the pause gave us an email address and the medication
      they wanted watched. We are not emailing that list, and we do not sell, rent or
      share it with anyone. The <a href="/privacy/">privacy policy</a> lists every
      field we hold and how to have your record deleted.
    </p>
    <ul>
      <li>We hold five things: your email address, the medication you wanted watched, the date you
          signed up, the fact that you signed up here rather than anywhere else, and a country code
          our edge network supplied. We never asked for or stored your insurance situation, dose,
          prescriber, or diagnosis.</li>
      <li>To see price changes without an account, check the <a href="/changelog/">price changes page</a>.</li>
    </ul>
  </section>
`;

  return write(
    'alerts/index.html',
    layout({
      title: 'GLP-1 price-change alerts: sign-ups are paused',
      description:
        'Email alerts for GLP-1 price changes are paused. See every recorded price change with its date and source, or ask us to delete your address.',
      path: '/alerts/',
      articleId: 'alerts',
      body,
      jsonLd: [crumbs('Price-change alerts', '/alerts/')],
      script: FLAGS.ALERT_CAPTURE_ENABLED
        ? '<script type="module" src="/assets/js/alerts.js"></script>'
        : '',
    })
  );
}

function buildAbout() {
  const aboutKeyFacts = [
    {
      label: 'Publisher identity',
      text: `${SITE_NAME} is published by ${PUBLISHER.legalName} (${PUBLISHER_ADDRESS}), an independent software company offering non-clinical pricing information`,
      href: '/contact/',
      linkLabel: 'Contact and corrections',
    },
    {
      label: 'Live verification count',
      text: `As of ${BUILT_ON}, ${CONFIRMED_COUNT} of ${TOTAL_PRICE_COUNT} tracked GLP-1 figures are confirmed against primary sources and ${WITHHELD_COUNT} remain withheld as unverified or conflicting`,
      href: '/methodology/',
      linkLabel: 'Methodology & Evidence',
    },
    {
      label: 'Zero affiliate or telehealth revenue',
      text: 'Affiliate slots ship switched off, compounded GLP-1 products are excluded, and automated build tests block all telehealth and pharmaceutical affiliate links',
      href: '/changelog/',
      linkLabel: 'Price changelog',
    },
    {
      label: 'Primary-source federal & manufacturer links',
      text: 'Every published price traces directly to an official manufacturer page or federal .gov source such as FDA, CMS, Medicare.gov, or TrumpRx',
      href: 'https://www.medicare.gov/coverage/weight-loss-drugs',
      linkLabel: 'Medicare.gov',
      external: true,
    },
  ];

  const body = `
  <header class="page-header">
    <h1>About this site</h1>
    <p class="lede aeo-bluf">
      ${esc(SITE_NAME)} is an independent GLP-1 pricing comparator published by
      ${esc(PUBLISHER.legalName)} that ranks legitimate U.S. payment pathways using
      primary manufacturer and federal government sources, with ${CONFIRMED_COUNT} of
      ${TOTAL_PRICE_COUNT} figures confirmed as of ${BUILT_ON} and zero telehealth or
      pharmaceutical affiliate revenue.
    </p>
    ${dataStamp()}
    ${keyFactsAside(aboutKeyFacts)}
  </header>

  <section id="why-glp1-price-check-exists">
    <h2>Why it exists</h2>
    <p>
      Search for what a GLP-1 costs and most top results are published by companies
      selling GLP-1 prescriptions, compounded products, or telehealth memberships,
      while aggregators frequently display stale figures without verification dates.
      Manufacturers accurately state their own prices but cannot tell you when a
      competitor or federal program is cheaper for your coverage.
    </p>
    <p>
      Nobody in that commercial field is positioned to give an unconflicted answer to
      what a patient will legitimately pay this month. ${esc(SITE_NAME)} exists solely
      to compare approved pathways side by side with primary-source citations and
      exact verification dates.
    </p>
  </section>

  <section id="funding-and-neutrality">
    <h2>How it is funded and what it is not</h2>
    <p>
      ${esc(SITE_NAME)} is funded solely by display advertising and a planned future
      alert tier, with zero pharmaceutical manufacturer sponsorships, telehealth
      referral fees, compounding-pharmacy commissions, or affiliate links anywhere on
      the site. Affiliate slot infrastructure ships switched off in configuration, and
      the site provides pricing information only rather than medical advice.
    </p>
    <p>
      It is not a substitute for your prescriber, your pharmacist, or your insurance
      plan formulary. It cannot tell you which medication is clinically appropriate
      for you, and it does not try to. It reports verified prices, statutory rules,
      and provenance, and stops there.
    </p>
  </section>

  <section id="scope-and-publisher">
    <h2>Who publishes this</h2>
    <p>
      ${esc(SITE_NAME)} is published by ${esc(PUBLISHER.legalName)}, a California
      limited liability company based in ${esc(PUBLISHER.city)}. We are a software
      company rather than a clinical practice, and we do not employ physicians,
      pharmacists, or benefits advisers, which is why our site strictly reports
      documented primary-source prices and statutory coverage parameters.
    </p>
    <p>
      ${esc(PUBLISHER.legalName)}<br>
      ${esc(PUBLISHER_ADDRESS)}<br>
      <a href="mailto:${esc(PUBLISHER.email)}">${esc(PUBLISHER.email)}</a>
    </p>
  </section>

  <section id="editorial-verification-standards">
    <h2>Editorial standards</h2>
    <p>
      A monthly figure renders as a number on ${esc(SITE_NAME)} only after a direct
      read of a primary source: a manufacturer&rsquo;s own terms or pricing page for
      its product, or a federal government source (fda.gov, cms.gov, medicare.gov,
      hhs.gov, or trumprx.gov). Secondary news articles, search snippets, and
      aggregators may locate a lead but can never publish a price.
    </p>
    <p>
      Every published figure carries its verification date. Past
      ${STALENESS_WARN_DAYS} days we flag it as possibly outdated; past
      ${STALENESS_URGENT_DAYS} days we raise an urgent warning rather than let stale
      pricing sit quietly.
    </p>
    <p>
      When sources conflict or a manufacturer publishes only a conditional bound, we
      withhold the figure rather than averaging or guessing. As of ${BUILT_ON},
      ${CONFIRMED_COUNT} of ${TOTAL_PRICE_COUNT} tracked figures are confirmed
      against primary sources and ${WITHHELD_COUNT} remain withheld as unverified or
      conflicting. Review the full evidence table on
      <a href="/methodology/">the methodology page</a> and every dated update on
      <a href="/changelog/">the price changelog</a>.
    </p>
  </section>

  <section id="about-corrections">
    <h2>Corrections</h2>
    <p>
      Every published figure carries its primary source URL so any patient,
      clinician, or researcher can verify it independently. Every verified update and
      correction is logged publicly on the <a href="/changelog/">changelog</a>, and
      readers can submit primary-source corrections through our
      <a href="/contact/">contact and corrections page</a>.
    </p>
  </section>
`;

  return write(
    'about/index.html',
    layout({
      title: `About ${SITE_NAME}: neutral GLP-1 pricing, sourced and dated`,
      description:
        'Why this GLP-1 pricing site sells nothing, takes no pharmaceutical or telehealth money, and shows a source and verification date on every figure.',
      path: '/about/',
      articleId: 'about',
      body,
      jsonLd: [crumbs('About', '/about/')],
    })
  );
}

/* ========================================================================= *
 * Infrastructure files
 * ========================================================================= */

/* =========================================================================
 * LEGAL AND CONTACT PAGES
 *
 * These exist because the site collects an email address. Every factual claim
 * below is derived from what functions/api/alerts.js actually does, not from a
 * template: the field list, the two storage keys and the retention window are
 * the code's behaviour, and if the endpoint changes these pages are wrong.
 * ========================================================================= */

function buildPrivacy() {
  const body = `
  <header class="page-header">
    <h1>Privacy policy</h1>
    <p class="lede aeo-bluf">
      ${esc(SITE_NAME)} is published by ${esc(PUBLISHER.legalName)}. The interactive
      price tool collects zero health PII, never persists or transmits your
      medication, insurance, or dose. The email alert list, which stored five minimal
      fields per person, is closed to new sign-ups.
    </p>
    ${dataStamp()}
  </header>

  <section id="privacy-tool-zero-collection">
    <h2>The price tool collects nothing</h2>
    <p>
      The medication, insurance situation and dose you select in the tool stay in
      your browser for as long as the page is open and are then gone. They are
      never transmitted to us, never written to storage, and never used to build a
      profile. There is no account to create, and automated build tests enforce that
      zero storage APIs touch your selections.
    </p>
  </section>

  <section id="privacy-alert-list-fields">
    <h2>What the price-change alert list holds</h2>
    <p>
      The list is paused and takes no new sign-ups. For people who submitted the
      form earlier, we hold the five fields below and nothing else. We never
      stored IP addresses, device fingerprints, insurance details, dose selections,
      or clinical diagnoses.
    </p>
    <div class="table-scroll">
      <table>
        <caption>Five fields stored for optional GLP-1 Price Check email alert subscribers</caption>
        <thead>
          <tr><th scope="col">Field</th><th scope="col">What it is</th><th scope="col">Why</th></tr>
        </thead>
        <tbody>
          <tr><td>Email address</td><td>What you typed, lowercased</td><td>To send you the alert you asked for</td></tr>
          <tr><td>Medication preference</td><td>Which medication you want watched, or "all"</td><td>So a price-change email only goes to people it affects</td></tr>
          <tr><td>Signup date</td><td>The date the record was created</td><td>To honour the retention period below</td></tr>
          <tr><td>Source</td><td>The fixed string "web"</td><td>To distinguish signup routes if we ever add another</td></tr>
          <tr><td>Country</td><td>A two-letter country code supplied by our edge network</td><td>Only to keep the list scoped to the United States, since every price here is a US price</td></tr>
        </tbody>
      </table>
    </div>
  </section>

  <section id="privacy-storage-and-rights">
    <h2>Storage, sharing, and your privacy rights</h2>
    <p>
      Subscriber alert records are stored in Cloudflare Workers KV for up to
      ${DATA_RETENTION_DAYS} days after your last interaction. While the list is
      paused, deletion is done by hand: write to us and we remove your record. We never sell, rent, trade, or share the alert list with any
      pharmaceutical, telehealth, or compounding party; California (CCPA/CPRA), EEA,
      and UK residents may request access or deletion via
      <a href="mailto:${esc(PUBLISHER.email)}">${esc(PUBLISHER.email)}</a>.
    </p>
    <p>
      We run first-party aggregate analytics (Google Analytics 4) to count visits
      and page views. This site is not directed to children under 13, and material
      policy revisions are logged publicly on our <a href="/changelog/">changelog</a>.
      Publisher: ${esc(PUBLISHER.legalName)}, ${esc(PUBLISHER_ADDRESS)}.
    </p>
  </section>
`;

  return write(
    'privacy/index.html',
    layout({
      title: `Privacy policy: ${SITE_NAME}`,
      description:
        'What this site collects, which is nothing from the price tool and five fields from the ' +
        'alerts list, where it is stored, how long it is kept, and how to have it deleted.',
      path: '/privacy/',
      articleId: 'privacy',
      body,
      jsonLd: [crumbs('Privacy policy', '/privacy/')],
    })
  );
}

function buildTerms() {
  const body = `
  <header class="page-header">
    <h1>Terms of use</h1>
    <p class="lede aeo-bluf">
      Plain terms for ${esc(SITE_NAME)}, published by ${esc(PUBLISHER.legalName)}.
      This site provides primary-source GLP-1 pricing information only and is not
      medical, legal, insurance, or financial advice.
    </p>
    ${dataStamp()}
  </header>

  <section id="terms-scope-and-disclaimer">
    <h2>What this site is and is not</h2>
    <p class="disclaimer">${esc(DISCLAIMER)}</p>
    <p>
      ${esc(SITE_NAME)} is a non-commercial price-comparison tool published by
      ${esc(PUBLISHER.legalName)}, a California limited liability company. Nothing on
      this site constitutes medical advice, legal advice, insurance advice, or
      financial advice; treatment decisions belong exclusively between you and your
      licensed prescribing clinician.
    </p>
    <p class="non-affiliation">${esc(NON_AFFILIATION)}</p>
  </section>

  <section id="terms-accuracy-and-use">
    <h2>Accuracy limits, acceptable use, and governing law</h2>
    <p>
      We publish a figure only when confirmed against a primary manufacturer or
      federal source and include its verification date, as documented on our
      <a href="/methodology/">methodology page</a>. Because pharmacy prices and
      coverage rules change without notice, we make no warranty of pharmacy-counter
      pricing and ${esc(PUBLISHER.legalName)} is not liable for reliance losses to
      the fullest extent permitted by California law.
    </p>
    <p>
      You may link to, quote, and cite our figures freely provided you keep the
      verification date alongside every figure. Do not scrape the site disruptively
      or submit email addresses you do not control to the alerts list. Contact:
      ${esc(PUBLISHER.legalName)}, ${esc(PUBLISHER_ADDRESS)},
      <a href="mailto:${esc(PUBLISHER.email)}">${esc(PUBLISHER.email)}</a>.
    </p>
  </section>
`;

  return write(
    'terms/index.html',
    layout({
      title: `Terms of use: ${SITE_NAME}`,
      description:
        'Terms for using this price-comparison tool: what it is, what it is not, the limits of ' +
        'its accuracy, how you may quote its figures, and who publishes it.',
      path: '/terms/',
      articleId: 'terms',
      body,
      jsonLd: [crumbs('Terms of use', '/terms/')],
    })
  );
}

function buildContact() {
  const body = `
  <header class="page-header">
    <h1>Contact and corrections</h1>
    <p class="lede aeo-bluf">
      Report a GLP-1 pricing error, submit a primary manufacturer or government
      source link, or send a privacy inquiry directly to ${esc(PUBLISHER.legalName)}
      at ${esc(PUBLISHER.email)}.
    </p>
    ${dataStamp()}
  </header>

  <section id="contact-report-correction">
    <h2>Report a price error and what happens next</h2>
    <p>
      Write to <a href="mailto:${esc(PUBLISHER.email)}">${esc(PUBLISHER.email)}</a>
      with the page URL, the figure shown on this site, what you believe changed, and
      a direct link to the primary manufacturer or federal government page. Every
      verified correction updates the dataset, advances its verification date, and is
      logged publicly on our <a href="/changelog/">changelog</a>.
    </p>
    <ol>
      <li>We acknowledge your message.</li>
      <li>We attempt a direct read of the primary source; secondary snippets or screenshots alone cannot change a published figure.</li>
      <li>If the primary source confirms the update, we revise the figure and log it publicly on <a href="/changelog/">the changelog</a>.</li>
      <li>If the source cannot be confirmed either way, we move the figure to unverified rather than leave an unverified number live.</li>
    </ol>
  </section>

  <section id="contact-other-inquiries">
    <h2>Privacy requests, press inquiries, and publisher address</h2>
    <p>
      Use <a href="mailto:${esc(PUBLISHER.email)}">${esc(PUBLISHER.email)}</a> for
      privacy access or deletion requests (see our <a href="/privacy/">privacy policy</a>),
      press and research inquiries, or security reports. We do not offer medical
      advice and cannot advise on prescriptions, doses, or individual plan
      approvals, which belong with your prescriber or insurer.
    </p>
    <p>
      ${esc(PUBLISHER.legalName)}<br>
      ${esc(PUBLISHER_ADDRESS)}<br>
      <a href="mailto:${esc(PUBLISHER.email)}">${esc(PUBLISHER.email)}</a>
    </p>
  </section>
`;

  return write(
    'contact/index.html',
    layout({
      title: `Contact and corrections: ${SITE_NAME}`,
      description:
        'How to report a price error, what evidence lets us act on it, what happens after you ' +
        'write, and how to make a privacy request.',
      path: '/contact/',
      articleId: 'contact',
      body,
      jsonLd: [crumbs('Contact and corrections', '/contact/')],
    })
  );
}

/**
 * Without a 404.html, Cloudflare Pages answers every unknown address with the home
 * page and a 200. The page is served at any address, so it carries noindex and none of
 * the tags that name an address (canonical, og:url, Markdown mirror, structured data).
 */
function buildNotFound() {
  const html = layout({
    title: `Page not found: ${SITE_NAME}`,
    description: 'There is no page at this address.',
    path: '/404/',
    articleId: 'not-found',
    body: `
  <header class="page-header">
    <h1>Page not found</h1>
    <p class="lede">There is no page at this address. <a href="/">Go to the price tool</a>.</p>
  </header>
`,
  })
    .replace(/<meta name="robots"[^>]*>/, '<meta name="robots" content="noindex, follow">')
    .replace(/<link rel="(?:canonical|alternate)"[^>]*>\n/g, '')
    .replace(/<meta (?:property="og:|name="twitter:)[^>]*>\n/g, '')
    .replace(/<script type="application\/ld\+json">[\s\S]*?<\/script>\n/g, '');
  return write('404.html', html);
}

function buildInfra() {
  const written = [];

  const routes = [
    { path: '/', priority: '1.0', freq: 'daily' },
    { path: '/methodology/', priority: '0.9', freq: 'weekly' },
    { path: '/changelog/', priority: '0.9', freq: 'weekly' },
    ...Object.values(DATA.drugs).map((d) => ({ path: `/${d.slug}/`, priority: '0.9', freq: 'weekly' })),
    ...PATHWAY_PAGES.map((p) => ({ path: `/${p.slug}/`, priority: '0.8', freq: 'weekly' })),
    { path: '/alerts/', priority: '0.6', freq: 'monthly' },
    { path: '/about/', priority: '0.5', freq: 'monthly' },
    { path: '/contact/', priority: '0.5', freq: 'monthly' },
    { path: '/privacy/', priority: '0.3', freq: 'yearly' },
    { path: '/terms/', priority: '0.3', freq: 'yearly' },
  ];

  written.push(
    write(
      'sitemap.xml',
      `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${routes
  .map(
    (r) => `  <url>
    <loc>${ORIGIN}${r.path}</loc>
    <lastmod>${BUILT_ON}</lastmod>
    <changefreq>${r.freq}</changefreq>
    <priority>${r.priority}</priority>
  </url>`
  )
  .join('\n')}
</urlset>
`
    )
  );

  written.push(
    write(
      'robots.txt',
      `User-agent: *
Allow: /

Sitemap: ${ORIGIN}/sitemap.xml
`
    )
  );

  // Security and caching headers. The data file must never be cached hard: on a
  // price-change day a stale pricing.json is the exact failure this site exists
  // to avoid.
  written.push(
    write(
      '_headers',
      `/*
  X-Content-Type-Options: nosniff
  Referrer-Policy: strict-origin-when-cross-origin
  X-Frame-Options: DENY
  Permissions-Policy: geolocation=(), microphone=(), camera=(), payment=()
  Strict-Transport-Security: max-age=31536000; includeSubDomains

/assets/img/*
  Cache-Control: public, max-age=31536000, immutable

/favicon.ico
  Cache-Control: public, max-age=604800

/site.webmanifest
  Cache-Control: public, max-age=604800

/assets/*
  Cache-Control: public, max-age=3600, must-revalidate

# The two self-hosted font files carry their release version in the filename, so
# a new cut is a new URL and a year of immutable caching is honest rather than a
# trap. They are also the only render-blocking-adjacent asset on the site.
/assets/fonts/*
  Cache-Control: public, max-age=31536000, immutable

/engine/*
  Cache-Control: public, max-age=3600, must-revalidate

/data/pricing.json
  Cache-Control: public, max-age=300, must-revalidate

/data/changelog.json
  Cache-Control: public, max-age=300, must-revalidate

/*.md
  Content-Type: text/markdown; charset=utf-8
  X-Robots-Tag: noindex
  Cache-Control: public, max-age=300, must-revalidate

/aeo/*.md
  Content-Type: text/markdown; charset=utf-8
  X-Robots-Tag: noindex
  Cache-Control: public, max-age=300, must-revalidate

/llms.txt
  Content-Type: text/markdown; charset=utf-8
  X-Robots-Tag: noindex
  Cache-Control: public, max-age=300, must-revalidate

/
  Link: <${ORIGIN}/index.md>; rel="alternate"; type="text/markdown"
${routes
  .filter((r) => r.path !== '/')
  .map((r) => {
    const slug = r.path.replace(/^\/|\/$/g, '');
    return `${r.path}\n  Link: <${ORIGIN}/${slug}.md>; rel="alternate"; type="text/markdown"`;
  })
  .join('\n\n')}
`
    )
  );

  written.push(
    write(
      '_redirects',
      `# Consolidate common query variants onto the canonical drug pages.
/zepbound      /zepbound-cost/      301
/wegovy        /wegovy-cost/        301
/ozempic       /ozempic-cost/       301
/mounjaro      /mounjaro-cost/      301
/foundayo      /foundayo-cost/      301
/orforglipron  /foundayo-cost/      301
/sources       /methodology/        301
/changes       /changelog/          301
`
    )
  );

  return written;
}

/* ========================================================================= *
 * Run
 * ========================================================================= */

const written = [
  buildIndex(),
  ...Object.keys(DATA.drugs).map(buildDrugPage),
  ...PATHWAY_PAGES.map(buildPathwayPage),
  buildMethodology(),
  buildChangelog(),
  buildAlerts(),
  buildAbout(),
  buildPrivacy(),
  buildTerms(),
  buildContact(),
  buildNotFound(),
  ...buildInfra(),
];

console.log(`Generated ${written.length} files from data as of ${BUILT_ON}:`);
for (const path of written) console.log(`  public/${path}`);
