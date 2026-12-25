---
title: "Methodology"
canonical_url: "https://glp1-fund.com/methodology/"
route: "/methodology/"
article_id: "methodology"
last_updated: "2026-12-24"
content_sha256: "44d8bafcd3fcaf0e848b13057652812d486ccd4582607025bdb643d4d972bef3"
description: "Every price figure, its source, its source type, its verification date and its confidence level. The complete evidence table, including what we could not confirm."
---
# Methodology

GLP-1 Price Check publishes only monthly prices read directly from primary manufacturer or federal government pages, with 36 of 57 tracked figures confirmed and 21 withheld as unverified or conflicting as of 2026-12-24. Every row, eligibility rule, and source date is audited below.

Last updated: 2026-12-24 · Pricing data as of 2026-12-24 .

### Key facts

## Key facts

- Live verification tally: 36 of 57 tracked figures are confirmed from direct primary-source reads as of 2026-12-24, 1 remain conflicting, and 20 remain unverified ( Price changelog ).
- December 10, 2026 FDA Foundayo T2D approval: FDA approved Foundayo (orforglipron) tablets for type 2 diabetes mellitus; a T2D diagnosis routes Medicare beneficiaries to standard Part D rather than the Medicare GLP-1 Bridge ( FDA Announcement ). (https://www.fda.gov/drugs/news-events-human-drugs/fda-approves-new-oral-glp-1-treatment-type-2-diabetes-mellitus)
- CMS Medicare GLP-1 Bridge rules: Operates July 1, 2026 through December 31, 2027 at $50/month for eligible weight-management beneficiaries covering Foundayo, Wegovy injection/tablets, and Zepbound KwikPen ONLY (excluding single-dose vials and pens) ( CMS Part D Bridge Guidance ). (https://www.cms.gov/medicare/coverage/prescription-drug-coverage/medicare-glp-1-bridge/information-part-d-plans)
- Standard Medicare Part D statutory caps: Annual out-of-pocket cap is $2,100 ($615 max deductible) in CY 2026, rising to $2,400 ($700 max deductible) on January 1, 2027, with $0-fee monthly smoothing via the Medicare Prescription Payment Plan ( Medicare.gov Part D Costs ). (https://www.medicare.gov/health-drug-plans/part-d/basics/costs)

## Verification pipeline and live tally

Every monthly figure tracked by GLP-1 Price Check moves through a five-step verification pipeline before rendering as a dollar amount, and the live tally below is generated from the exact same pricing dataset that drives the interactive tool and Dataset JSON-LD. Figures that fail direct primary-source confirmation remain withheld rather than estimated or averaged.

1. 1 Located A figure is found in circulation: an announcement, a search summary, an aggregator. This is a lead, never a source.
2. 2 Read directly We open the manufacturer or government page that owns the number and read it ourselves, and we record the date we did.
3. 3 Confirmed, or not If the primary source states the figure, it is confirmed. If sources conflict, or the page cannot be read, it is not.
4. 4 Published as a number (36 of 57) Only a confirmed figure renders as a price, and it carries its source and its verification date.
5. 5 Withheld (21 of 57) Everything else renders as unverified, with what we found and what a confirmation would require.

A figure never skips step 2. That is the whole discipline: a number without a direct read is a rumour with a dollar sign in front of it.

### The tally

## Our rules of evidence

Only a primary source can confirm a GLP-1 price on this site: the manufacturer’s own pricing or terms page, investor disclosure, or an official federal government domain including fda.gov, cms.gov, medicare.gov, hhs.gov, and trumprx.gov. Secondary press articles, price aggregators, and wire copies may locate a potential change, but they can never confirm a published dollar figure.

We do not reconcile conflicting figures into a midpoint. If two sources disagree, we mark the figure as conflicting and show you both positions, because the average of two prices is a price that nobody charges.

Any figure we cannot confirm against a primary source does not render as a number anywhere on this site. It renders as “price not currently verified” with a link to the pathway’s official page. That rule is enforced in our code by a single function and asserted by a test that tries to break it, not by editorial discipline.

## Current verification status: what has been read, and what has not

As of 2026-12-24, 36 of 57 tracked GLP-1 figures are confirmed from direct reads of primary manufacturer or federal government pages, while 21 figures remain withheld as unverified or conflicting. On 2026-12-24, automated HTTP 200 reads re-confirmed TrumpRx, Medicare.gov, CMS, FDA, and NovoCare; Eli Lilly pages refused automated reads and therefore preserve their 2026-10-29 browser-read verification date.

A temporary price is stored with its end date and the price that follows it. The tool shows the later price from the day after the offer ends, and its 12-month total uses both. NovoCare and TrumpRx $199 starting-dose offers for Ozempic and Wegovy run through December 31, 2026; LillyDirect Foundayo 2.5 mg and 5.5 mg reductions run through March 31, 2027.

## December 2026 regulatory and Medicare Part D updates

Three federal regulatory parameters govern Medicare GLP-1 pathways entering 2027 and were directly verified from FDA, CMS, and Medicare.gov pages on 2026-12-24. First, FDA approved Foundayo (orforglipron) tablets for type 2 diabetes on December 10, 2026, routing Medicare beneficiaries with type 2 diabetes to standard Part D rather than the weight-management Bridge.

- FDA Foundayo T2D approval (December 10, 2026): FDA approved Foundayo (orforglipron) for glycemic control in adults with type 2 diabetes mellitus in addition to chronic weight management. Under CMS exclusions, beneficiaries with type 2 diabetes obtain GLP-1 drugs through standard Part D rather than the Medicare GLP-1 Bridge. (https://www.fda.gov/drugs/news-events-human-drugs/fda-approves-new-oral-glp-1-treatment-type-2-diabetes-mellitus)
- CMS Medicare GLP-1 Bridge (July 1, 2026 – December 31, 2027): Per CMS Part D Bridge Guidance , the temporary $50/month weight-management Bridge covers Foundayo tablets, Wegovy injection/tablets, and Zepbound KwikPen ONLY (excluding single-dose Zepbound vials and single-dose pens). (https://www.cms.gov/medicare/coverage/prescription-drug-coverage/medicare-glp-1-bridge/information-part-d-plans)
- Standard Medicare Part D statutory caps: Per Medicare.gov , standard Part D carries a $2,100 annual out-of-pocket cap ($615 max deductible) in CY 2026, rising to $2,400 ($700 max deductible) on January 1, 2027, with optional $0-fee monthly smoothing via the Medicare Prescription Payment Plan. (https://www.medicare.gov/health-drug-plans/part-d/basics/costs)

## Staleness thresholds, neutrality, and compounded product exclusion

Every figure carries the date we last confirmed it against its primary source, and our staleness engine flags figures older than 30 days as possibly outdated and raises an urgent warning past 60 days. GLP-1 Price Check sells nothing, keeps affiliate slots switched off, collects zero health PII, and excludes compounded GLP-1 products entirely from ranked results.

- No telehealth links, pharmaceutical affiliate links, or compounding-pharmacy links anywhere on the site (enforced by an automated outbound-host allowlist test).
- Compounded semaglutide and tirzepatide are excluded from ranked results because regulatory and litigation posture cannot be confirmed as equivalent to FDA-approved brand products.
- Zero health-information persistence: medication, insurance, and dose selections never leave browser memory.

## Every eligibility rule we apply

GLP-1 Price Check stores all 17 pathway exclusions, insurance prerequisites, and coverage notes as structured data evaluated by the engine on every query. Every hard rule that removes a pathway carries a verbatim quote from primary manufacturer or federal government terms, split below into compact evidence tables of nine or fewer rows each.

**GLP-1 Price Check structured eligibility rules and primary-source quotes (part 1 of 2)**

| Rule | Pathway | Effect | Status | Source |
| --- | --- | --- | --- | --- |
| Manufacturer savings cards exclude anyone enrolled in a federal healthcare program, including Medicare, Medicaid, TRICARE and VA coverage. This pathway is not available to you. | Manufacturer savings card | suppress | Quoted verbatim | Open |
| A manufacturer savings card requires commercial insurance. It cannot be used without coverage. | Manufacturer savings card | require | Quoted verbatim | Open |
| This pathway is available only to Medicare beneficiaries. | Medicare GLP-1 Bridge | require | Quoted verbatim | Open |
| Requires a valid prescription from a licensed healthcare provider. | All | caveat | Editorial | — |
| Paying cash bypasses your insurance, so what you spend here does not count toward your deductible or your out-of-pocket maximum. | LillyDirect Self Pay | note | Editorial | — |
| Paying cash bypasses your insurance, so what you spend here does not count toward your deductible or your out-of-pocket maximum. | NovoCare Pharmacy | note | Editorial | — |
| Patient assistance programs are income-gated and require an application, usually with proof of income and a prescriber's involvement. Approval is not immediate. | Patient assistance program | note | Editorial | — |
| Patient assistance is limited to applicants below an income threshold. | Patient assistance program | require | Quoted verbatim | Open |
| Figures for this pathway were read directly from trumprx.gov. They carry the date they were read, and prices in this market move without announcement, so check trumprx.gov directly before relying on a price. | TrumpRx | caveat | Editorial | — |

**GLP-1 Price Check structured eligibility rules and primary-source quotes (part 2 of 2)**

| Rule | Pathway | Effect | Status | Source |
| --- | --- | --- | --- | --- |
| Mounjaro is approved for type 2 diabetes, not for weight management. Coverage and program eligibility follow the diabetes indication. | All | note | Editorial | — |
| Ozempic is approved for type 2 diabetes, not for weight management. Coverage and program eligibility follow the diabetes indication. | All | note | Editorial | — |
| Medicare states that you are not eligible for this program if you already get GLP-1 drugs covered through your Medicare Part D plan, or if you have type 2 diabetes, moderate-to-severe sleep apnea, or fatty liver disease. Your Part D plan might cover your GLP-1 instead. Confirm your own position with Medicare. | Medicare GLP-1 Bridge | suppress | Quoted verbatim | Open |
| This programme requires a BMI of 35 or higher, or a BMI of 30 or higher with diastolic heart failure, uncontrolled high blood pressure, or chronic kidney disease at stage 3a or higher, or a BMI of 27 or higher with prediabetes, a previous heart attack or stroke, or peripheral artery disease with symptoms. It covers Foundayo tablets, Wegovy injection and tablets, and the Zepbound KwikPen specifically rather than Zepbound vials, and it is available nationwide. Read from medicare.gov on 2026-10-28. | Medicare GLP-1 Bridge | note | Editorial | — |
| Medicaid GLP-1 coverage is state-by-state. A federal program for 2026 negotiates terms on behalf of state Medicaid agencies, but participation is voluntary and what you pay depends on your own state. There is no national Medicaid price for these medications and this site does not publish one. | All | note | Editorial | — |
| IMPORTANT AND UNRESOLVED: sources disagree about whether Medicare and Medicaid beneficiaries may buy through this cash-pay program at all. One reading excludes government-programme beneficiaries outright; another permits anyone with a prescription who chooses to pay cash. We could not settle it, so we are neither hiding this pathway from you nor telling you it is available. Call the program and ask before you rely on it. | LillyDirect Self Pay | note | Editorial | — |
| This cash-pay pharmacy appears to be open to people who have Medicare or other government coverage but choose to pay cash and not use it. That is a different rule from the manufacturer savings card, which bars government-programme beneficiaries outright. We have not confirmed it directly, so verify before you rely on it. | NovoCare Pharmacy | note | Editorial | — |
| Patient assistance programmes generally require that you have Medicare or no insurance at all. If you have commercial insurance you are typically not eligible, even if your plan does not cover the medication. Income thresholds also vary by product and we have not confirmed which applies here. | Patient assistance program | note | Editorial | — |

## The complete price table (57 rows)

The evidence tables below enumerate all 57 tracked monthly GLP-1 pricing rows across all 6 FDA-approved medications, grouped by medication into compact tables of nine or fewer rows so every figure, confidence badge, source type, verification date, and primary URL can be inspected without aggregation or truncation as of 2026-12-24.

**Zepbound (tirzepatide) tracked monthly pathways as of 2026-12-24 (part 1 of 2)**

| Medication | Pathway | Dose or tier | Monthly | Confidence | Source type | Verified | Source |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Zepbound | LillyDirect Self Pay | 2.5 mg | $299 | Confirmed | Primary, manufacturer | 2026-12-24 | Open |
| Zepbound | LillyDirect Self Pay | 5 mg | $399 | Confirmed | Primary, manufacturer | 2026-12-24 | Open |
| Zepbound | LillyDirect Self Pay | 7.5 mg, 10 mg, 12.5 mg, 15 mg | $449 | Confirmed | Primary, manufacturer | 2026-12-24 | Open |
| Zepbound | TrumpRx | 2.5 mg | $299 | Confirmed | Primary, government | 2026-12-14 | Open |
| Zepbound | TrumpRx | 5 mg | $399 | Confirmed | Primary, government | 2026-12-14 | Open |
| Zepbound | TrumpRx | 7.5 mg, 10 mg, 12.5 mg, 15 mg | $449 | Confirmed | Primary, government | 2026-12-14 | Open |
| Zepbound | Manufacturer savings card | any | Not verified | Not verified | Primary, manufacturer | 2026-10-29 | Open |
| Zepbound | Medicare GLP-1 Bridge | any | $50 | Confirmed | Primary, government | 2026-12-14 | Open |
| Zepbound | List price, no program | any | Not verified | Not verified | Primary, manufacturer | 2026-10-29 | Open |

**Zepbound (tirzepatide) tracked monthly pathways as of 2026-12-24 (part 2 of 2)**

| Medication | Pathway | Dose or tier | Monthly | Confidence | Source type | Verified | Source |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Zepbound | Patient assistance program | any | Not verified | Not verified | Primary, manufacturer | 2026-10-29 | Open |
| Zepbound | Medicare Part D | any | Not verified | Not verified | Primary, government | 2026-12-14 | Open |

**Mounjaro (tirzepatide) tracked monthly pathways as of 2026-12-24**

| Medication | Pathway | Dose or tier | Monthly | Confidence | Source type | Verified | Source |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Mounjaro | LillyDirect Self Pay | any | From $499 | Confirmed | Primary, manufacturer | 2026-12-24 | Open |
| Mounjaro | Manufacturer savings card | any | Not verified | Not verified | Primary, manufacturer | 2026-10-29 | Open |
| Mounjaro | List price, no program | any | $1,112.16 | Confirmed | Primary, manufacturer | 2026-10-29 | Open |
| Mounjaro | Patient assistance program | any | Not verified | Not verified | Primary, manufacturer | 2026-10-29 | Open |
| Mounjaro | Medicare Part D | any | Not verified | Not verified | Primary, government | 2026-12-14 | Open |

**Wegovy (semaglutide) tracked monthly pathways as of 2026-12-24**

| Medication | Pathway | Dose or tier | Monthly | Confidence | Source type | Verified | Source |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Wegovy | Manufacturer savings card | any | Not verified | Not verified | Primary, manufacturer | 2026-10-29 | Open |
| Wegovy | List price, no program | any | Not verified | Not verified | Primary, manufacturer | 2026-10-29 | Open |
| Wegovy | NovoCare Pharmacy | 0.25 mg, 0.5 mg | $199 first 2 monthly fills for new patients through December 31, 2026, then $349 per month | Confirmed | Primary, manufacturer | 2026-12-24 | Open |
| Wegovy | NovoCare Pharmacy | 1 mg, 1.7 mg, 2.4 mg | $349 | Confirmed | Primary, manufacturer | 2026-12-24 | Open |
| Wegovy | Medicare GLP-1 Bridge | any | $50 | Confirmed | Primary, government | 2026-12-14 | Open |
| Wegovy | TrumpRx | 0.25 mg, 0.5 mg | $199 first 2 monthly fills for new patients through December 31, 2026, then $349 per month | Confirmed | Primary, government | 2026-12-24 | Open |
| Wegovy | TrumpRx | 1 mg, 1.7 mg, 2.4 mg | $349 | Confirmed | Primary, government | 2026-12-24 | Open |
| Wegovy | Patient assistance program | any | Not verified | Not verified | Primary, manufacturer | 2026-10-29 | Open |
| Wegovy | Medicare Part D | any | Not verified | Not verified | Primary, government | 2026-12-14 | Open |

**Ozempic (semaglutide) tracked monthly pathways as of 2026-12-24 (part 1 of 2)**

| Medication | Pathway | Dose or tier | Monthly | Confidence | Source type | Verified | Source |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Ozempic | NovoCare Pharmacy | 0.25 mg, 0.5 mg | $199 first 2 monthly fills for new patients through December 31, 2026, then $349 per month | Confirmed | Primary, manufacturer | 2026-12-24 | Open |
| Ozempic | NovoCare Pharmacy | 1 mg | $349 | Confirmed | Primary, manufacturer | 2026-12-24 | Open |
| Ozempic | NovoCare Pharmacy | 2 mg | $499 | Confirmed | Primary, manufacturer | 2026-12-24 | Open |
| Ozempic | TrumpRx | 0.25 mg, 0.5 mg | $199 first 2 monthly fills for new patients through December 31, 2026, then $349 per month | Confirmed | Primary, government | 2026-12-24 | Open |
| Ozempic | TrumpRx | 1 mg | $349 | Confirmed | Primary, government | 2026-12-24 | Open |
| Ozempic | TrumpRx | 2 mg | $499 | Confirmed | Primary, government | 2026-12-24 | Open |
| Ozempic | Manufacturer savings card | any | Not verified | Not verified | Primary, manufacturer | 2026-10-29 | Open |
| Ozempic | List price, no program | any | Not verified | Sources conflict | Primary, manufacturer | 2026-10-29 | Open |
| Ozempic | Patient assistance program | any | Not verified | Not verified | Primary, manufacturer | 2026-10-29 | Open |

**Ozempic (semaglutide) tracked monthly pathways as of 2026-12-24 (part 2 of 2)**

| Medication | Pathway | Dose or tier | Monthly | Confidence | Source type | Verified | Source |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Ozempic | Medicare Part D | any | Not verified | Not verified | Primary, government | 2026-12-14 | Open |

**Wegovy tablets (oral semaglutide) tracked monthly pathways as of 2026-12-24**

| Medication | Pathway | Dose or tier | Monthly | Confidence | Source type | Verified | Source |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Wegovy tablets | NovoCare Pharmacy | 1.5 mg | $149 | Confirmed | Primary, manufacturer | 2026-12-24 | Open |
| Wegovy tablets | NovoCare Pharmacy | 4 mg | $199 | Confirmed | Primary, manufacturer | 2026-12-24 | Open |
| Wegovy tablets | NovoCare Pharmacy | 9 mg, 25 mg | $299 | Confirmed | Primary, manufacturer | 2026-12-24 | Open |
| Wegovy tablets | List price, no program | any | Not verified | Not verified | Primary, manufacturer | 2026-10-29 | Open |
| Wegovy tablets | Medicare GLP-1 Bridge | any | $50 | Confirmed | Primary, government | 2026-12-14 | Open |
| Wegovy tablets | Patient assistance program | any | Not verified | Not verified | Primary, manufacturer | 2026-10-29 | Open |
| Wegovy tablets | Medicare Part D | any | Not verified | Not verified | Primary, government | 2026-12-14 | Open |

**Foundayo (orforglipron) tracked monthly pathways as of 2026-12-24 (part 1 of 2)**

| Medication | Pathway | Dose or tier | Monthly | Confidence | Source type | Verified | Source |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Foundayo | LillyDirect Self Pay | 0.8 mg | $149 | Confirmed | Primary, manufacturer | 2026-12-24 | Open |
| Foundayo | LillyDirect Self Pay | 2.5 mg | $149 through March 31, 2027, then $199 per month | Confirmed | Primary, manufacturer | 2026-12-24 | Open |
| Foundayo | LillyDirect Self Pay | 5.5 mg | $199 through March 31, 2027, then $299 per month | Confirmed | Primary, manufacturer | 2026-12-24 | Open |
| Foundayo | LillyDirect Self Pay | 9 mg | $299 | Confirmed | Primary, manufacturer | 2026-12-24 | Open |
| Foundayo | LillyDirect Self Pay | 14.5 mg, 17.2 mg | $299 | Confirmed | Primary, manufacturer | 2026-12-24 | Open |
| Foundayo | Manufacturer savings card | any | Not verified | Not verified | Primary, manufacturer | 2026-10-29 | Open |
| Foundayo | TrumpRx | 0.8 mg | $149 | Confirmed | Primary, government | 2026-12-14 | Open |
| Foundayo | TrumpRx | 2.5 mg | $149 through December 31, 2026, then $199 per month | Confirmed | Primary, government | 2026-12-14 | Open |
| Foundayo | TrumpRx | 5.5 mg | $199 through December 31, 2026, then $299 per month | Confirmed | Primary, government | 2026-12-14 | Open |

**Foundayo (orforglipron) tracked monthly pathways as of 2026-12-24 (part 2 of 2)**

| Medication | Pathway | Dose or tier | Monthly | Confidence | Source type | Verified | Source |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Foundayo | TrumpRx | 9 mg | $299 | Confirmed | Primary, government | 2026-12-14 | Open |
| Foundayo | TrumpRx | 14.5 mg, 17.2 mg | $299 | Confirmed | Primary, government | 2026-12-14 | Open |
| Foundayo | Medicare GLP-1 Bridge | any | $50 | Confirmed | Primary, government | 2026-12-14 | Open |
| Foundayo | List price, no program | any | $649 | Confirmed | Primary, manufacturer | 2026-10-29 | Open |
| Foundayo | Patient assistance program | any | Not verified | Not verified | Primary, manufacturer | 2026-10-29 | Open |
| Foundayo | Medicare Part D | any | Not verified | Not verified | Primary, government | 2026-12-14 | Open |

## What our research located but could not confirm

For full transparency, the tables below list all 21 unverified or conflicting pathway rows together with the exact provenance held and what a primary-source confirmation would require. None of these candidate figures is published as a price in the interactive tool or medication tables, and each remains withheld until confirmed directly.

**Unverified and conflicting GLP-1 candidate figures withheld from publication (part 1 of 3)**

| Medication | Pathway | Tier | Figure located | What we hold | What would confirm it |
| --- | --- | --- | --- | --- | --- |
| Zepbound | Manufacturer savings card | any | none | Re-checked 2026-10-29: the Zepbound savings card terms were read directly and state three separate figures, each as a bound rather than a price. With commercial insurance that covers the single-dose pen: "pay as little as $25 for a 1-month, 2-month, or 3-month prescription fill", capped at $100 a month and $1,300 a year. With commercial insurance that does NOT cover the pen: "pay as low as $499". For the KwikPen where insurance does not cover it: $299 at 2.5 mg, $399 at 5 mg, $449 at 7.5 mg, and $449 at 10, 12.5 and 15 mg, each capped by a stated maximum monthly saving. Every one of those is "as little as" or "as low as", so none of them is a price and the value stays null. The card also states that it expires and savings end on 12/31/2026. | A single copay figure. The manufacturer publishes a set of bounds, each with its own monthly savings cap and its own coverage condition, and a bound is not a price. |
| Zepbound | List price, no program | any | none | Re-checked 2026-10-29: pricinginfo.lilly.com was read directly and states the list price (WAC) of Zepbound as "$499 - $1,086.37 per fill", with the wholesale acquisition cost accessed from AnalySource on January 1, 2026. That single authoritative statement supersedes the four circulating figures previously recorded here (1086, 1059, 1059.87, 1087), which were never reconciled. The statement is a range, so no single price can be published and the row stays null. | A per-dose list price from the manufacturer. The disclosure page publishes a range for the product line and does not map each end of the range to a dose. |
| Wegovy | Manufacturer savings card | any | none | Direct read of novocare.com on 2026-10-28 confirms the insured offer as a bound, not a price: "Pay as little as $25, subject to a maximum savings of $100/month. Government beneficiaries excluded. One month is defined as 1 box of 4 pens of Wegovy® and 1 bottle of 30 tablets of Wegovy®." Value stays null because a bound is not a price. | A single copay figure from the manufacturer terms. The offer is expressed as a bound with a maximum monthly saving, so no single price is defensible. |
| Wegovy | List price, no program | any | $1,349 | Re-checked 2026-10-28: novocare.com was read directly and states no list price for this product. TrumpRx (read 2026-10-28 at trumprx.gov/p/wegovy) displays "Original Price $1,349.02" beside the offer, but the platform does not label that figure a list price, so it is not promoted and no manufacturer list price is adopted. | A list price from a Novo Nordisk source. The federal platform shows a reference price but does not label it as a list price. |
| Ozempic | Manufacturer savings card | any | none | Re-read 2026-10-28 on ozempic.com/savings-and-resources/save-on-ozempic.html, read directly: "Pay as little as $25, subject to a maximum savings of $100/month. Eligibility and restrictions apply. Government beneficiaries excluded." and "Commercially insured patients with Ozempic® coverage can pay as little as $25/month, saving up to $100/month for up to 48 months". Value stays null because "as little as" is a bound, not a price. | A single copay figure from the manufacturer terms. The offer is expressed as a bound with a maximum monthly saving, so no single price is defensible. |
| Ozempic | List price, no program | any | none | Re-checked 2026-10-29: Novo Nordisk publishes its own Ozempic price guide, and it was read. It publishes the self-pay and savings prices and says nothing about a list price or a wholesale acquisition cost, so the two circulating figures are still unreconciled and no value is adopted. For the record, the federal platform states in its own payload that its "Original Price" represents the wholesale acquisition cost, and it shows $1,027.51 beside the Ozempic offer, but that is a platform display and not a disclosure by the manufacturer. | A list price published by Novo Nordisk itself. The manufacturer price guide does not carry one. |
| Wegovy tablets | List price, no program | any | $1,349 | Re-checked 2026-10-28: novocare.com was read directly and states no list price for the oral product. TrumpRx (read 2026-10-28 at trumprx.gov/p/wegovy-pill) displays "Original Price $1,349.02" beside the offer, but the platform does not label that figure a list price, so it is not promoted. | A list price for the oral product from a Novo Nordisk pricing source. The federal platform shows a reference price but does not label it as a list price. |

**Unverified and conflicting GLP-1 candidate figures withheld from publication (part 2 of 3)**

| Medication | Pathway | Tier | Figure located | What we hold | What would confirm it |
| --- | --- | --- | --- | --- | --- |
| Mounjaro | Manufacturer savings card | any | none | Re-checked 2026-10-29: the Mounjaro price-disclosure page was read directly and states "Patients with Medicaid, Medicare, Medigap, DoD, VA, TRICARE®/CHAMPUS, or any state patient or pharmaceutical assistance program are not eligible for the Mounjaro Savings Program." The page publishes no copay figure at all, so the value stays null. | The Mounjaro Savings Card copay figure, from the savings card terms themselves. |
| Foundayo | Manufacturer savings card | any | none | Re-checked 2026-10-29: the Foundayo price-disclosure page was read directly and states "If you have commercial drug insurance with coverage for Foundayo, you may be eligible to pay as little as $25 for a 1-month, 2-month, or 3-month prescription fill of Foundayo. Governmental beneficiaries excluded." The figure is a bound, so the value stays null. | A single copay figure. The manufacturer publishes a bound with a monthly and annual savings cap. |
| Zepbound | Patient assistance program | any | none | Re-checked 2026-10-29: the Lilly Cares pages were read directly. The programme publishes its income limits, at 300%, 400% or 500% of the 2026 federal poverty guidelines depending on the medication group, and it lists the products in each group. The published groups do not include this medication, so this programme does not cover it. Nothing about the programme is published that would confirm a figure for this medicine, so the row stays null. | A patient assistance programme that covers this medicine, and its income threshold and coverage conditions, read from that programme. |
| Zepbound | Medicare Part D | any | none | Re-checked 2026-10-28: medicare.gov/drug-coverage-part-d was read directly (it redirects to /health-drug-plans/part-d). It confirms that Part D coverage is provided by insurance companies and that plans decide which drugs are covered, and it introduces the Medicare Prescription Payment Plan. It publishes no price for these medicines, so no value is adopted. | Not a figure this site can ever publish. The useful additions are the current annual out-of-pocket cap and whether the monthly payment-smoothing programme applies, both from CMS. |
| Wegovy | Patient assistance program | any | none | Re-checked 2026-10-29: the Novo Nordisk Patient Assistance Program page was read directly. It states the income limits: an uninsured patient on Ozempic must have household income at or below 200% of the federal poverty level, and an uninsured patient on any other medicine at or below 400%. It states that you must have Medicare or no insurance, that private or commercial insurance makes you ineligible, and that you must not be enrolled in Medicaid, Medicare Extra Help or VA benefits. It gives no price, because the medicine is free to a qualifying applicant, so the row stays null. The host previously cited for this row, novonordiskpap.com, does not resolve; this programme page is where the terms now live. | A price for the medicine, or the list of medicines still covered by the programme for 2026, which the page links but does not reproduce. |
| Wegovy | Medicare Part D | any | none | Re-checked 2026-10-28: medicare.gov/drug-coverage-part-d was read directly (it redirects to /health-drug-plans/part-d). It confirms that Part D coverage is provided by insurance companies and that plans decide which drugs are covered, and it introduces the Medicare Prescription Payment Plan. It publishes no price for these medicines, so no value is adopted. | Not a figure this site can ever publish. The useful additions are the current annual out-of-pocket cap and whether the monthly payment-smoothing programme applies, both from CMS. |
| Ozempic | Patient assistance program | any | none | Re-checked 2026-10-29: the Novo Nordisk Patient Assistance Program page was read directly. It states the income limits: an uninsured patient on Ozempic must have household income at or below 200% of the federal poverty level, and an uninsured patient on any other medicine at or below 400%. It states that you must have Medicare or no insurance, that private or commercial insurance makes you ineligible, and that you must not be enrolled in Medicaid, Medicare Extra Help or VA benefits. It gives no price, because the medicine is free to a qualifying applicant, so the row stays null. The host previously cited for this row, novonordiskpap.com, does not resolve; this programme page is where the terms now live. | A price for the medicine, or the list of medicines still covered by the programme for 2026, which the page links but does not reproduce. |

**Unverified and conflicting GLP-1 candidate figures withheld from publication (part 3 of 3)**

| Medication | Pathway | Tier | Figure located | What we hold | What would confirm it |
| --- | --- | --- | --- | --- | --- |
| Ozempic | Medicare Part D | any | none | Re-checked 2026-10-28: medicare.gov/drug-coverage-part-d was read directly (it redirects to /health-drug-plans/part-d). It confirms that Part D coverage is provided by insurance companies and that plans decide which drugs are covered, and it introduces the Medicare Prescription Payment Plan. It publishes no price for these medicines, so no value is adopted. | Not a figure this site can ever publish. The useful additions are the current annual out-of-pocket cap and whether the monthly payment-smoothing programme applies, both from CMS. |
| Mounjaro | Patient assistance program | any | none | Re-checked 2026-10-29: the Lilly Cares pages were read directly. The programme publishes its income limits, at 300%, 400% or 500% of the 2026 federal poverty guidelines depending on the medication group, and it lists the products in each group. The published groups do not include this medication, so this programme does not cover it. Nothing about the programme is published that would confirm a figure for this medicine, so the row stays null. | A patient assistance programme that covers this medicine, and its income threshold and coverage conditions, read from that programme. |
| Mounjaro | Medicare Part D | any | none | Re-checked 2026-10-28: medicare.gov/drug-coverage-part-d was read directly (it redirects to /health-drug-plans/part-d). It confirms that Part D coverage is provided by insurance companies and that plans decide which drugs are covered, and it introduces the Medicare Prescription Payment Plan. It publishes no price for these medicines, so no value is adopted. | Not a figure this site can ever publish. The useful additions are the current annual out-of-pocket cap and whether the monthly payment-smoothing programme applies, both from CMS. |
| Wegovy tablets | Patient assistance program | any | none | Re-checked 2026-10-29: the Novo Nordisk Patient Assistance Program page was read directly. It states the income limits: an uninsured patient on Ozempic must have household income at or below 200% of the federal poverty level, and an uninsured patient on any other medicine at or below 400%. It states that you must have Medicare or no insurance, that private or commercial insurance makes you ineligible, and that you must not be enrolled in Medicaid, Medicare Extra Help or VA benefits. It gives no price, because the medicine is free to a qualifying applicant, so the row stays null. The host previously cited for this row, novonordiskpap.com, does not resolve; this programme page is where the terms now live. | A price for the medicine, or the list of medicines still covered by the programme for 2026, which the page links but does not reproduce. |
| Wegovy tablets | Medicare Part D | any | none | Re-checked 2026-10-28: medicare.gov/drug-coverage-part-d was read directly (it redirects to /health-drug-plans/part-d). It confirms that Part D coverage is provided by insurance companies and that plans decide which drugs are covered, and it introduces the Medicare Prescription Payment Plan. It publishes no price for these medicines, so no value is adopted. | Not a figure this site can ever publish. The useful additions are the current annual out-of-pocket cap and whether the monthly payment-smoothing programme applies, both from CMS. |
| Foundayo | Patient assistance program | any | none | Re-checked 2026-10-29: the Lilly Cares pages were read directly. The programme publishes its income limits, at 300%, 400% or 500% of the 2026 federal poverty guidelines depending on the medication group, and it lists the products in each group. The published groups do not include this medication, so this programme does not cover it. Nothing about the programme is published that would confirm a figure for this medicine, so the row stays null. | A patient assistance programme that covers this medicine, and its income threshold and coverage conditions, read from that programme. |
| Foundayo | Medicare Part D | any | none | Re-checked 2026-10-28: medicare.gov/drug-coverage-part-d was read directly (it redirects to /health-drug-plans/part-d). It confirms that Part D coverage is provided by insurance companies and that plans decide which drugs are covered, and it introduces the Medicare Prescription Payment Plan. It publishes no price for these medicines, so no value is adopted. | Not a figure this site can ever publish. The useful additions are the current annual out-of-pocket cap and whether the monthly payment-smoothing programme applies, both from CMS. |

## Corrections and public audit trail

If any primary-source figure or regulatory parameter on GLP-1 Price Check is outdated or inaccurate, submit the official manufacturer or federal government URL through our contact and corrections page . Every verified update and correction is logged publicly with its source and date on the price changelog .
