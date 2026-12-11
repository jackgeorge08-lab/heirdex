# Prospect Finder

A prospecting tool for retirement-plan advisors. It turns public **Form 5500**
filings into a scored lead list for **Pennsylvania and Florida** (or any state),
joins state business-registry officer records for decision-makers, estimates company revenue from **Census SUSB** data, and
generates a shareable one-page **prospect report** for each lead that explains
why you're reaching out and what you offer.

It's a static web app (no server or database). Your pipeline, groups, notes and
settings are saved in your browser's local storage.

## Run it

```bash
cd prospect
python3 -m http.server 8000
# open http://localhost:8000
```

The app loads `data/live/` if it exists and otherwise falls back to
`data/demo/`, a **fictional** dataset: every company, person and provider name
is made up, and phone numbers are in the reserved 555-01xx range. Add
`?data=demo` to the URL to force the demo set.

## What's in the app

| Screen | What it does |
| --- | --- |
| **Find leads** | Faceted filters (state, plan type, 25 opportunity signals, current providers, plan size/assets, industry, city, contact quality, company age, estimated revenue, score). Within a group a lead matches *any* checked item; across groups it must match *all*, and counts update as you filter. Quick lists, "exclude from this list", search, sort, CSV export, bulk select. |
| **Lead detail** | Decision-maker and phone, "why reach out" bullets, KPI cards, industry and revenue estimate, Schedule C providers, multi-year performance table and chart, per-plan compliance checklist, pipeline stage, follow-up date and notes. |
| **Prospect report** | Branded one-page plan snapshot: plan at a glance, net-asset chart, return and fee peer gauges, "what we noticed" (client-safe wording), "how I can help" (your offerings matched to the lead's signals), call to action, sources and your disclosure. Choose which findings and offerings to include, then print/save as PDF or download a standalone HTML file. Batch reports work for any selection, group or pipeline. |
| **Email / call script** | An editable outreach email and call script built from the same findings. |
| **No plan yet** | Active registered companies (Sunbiz for FL, your registry file for PA), in business 3+ years with an EIN on file and no retirement-plan filing: start-up plan prospects, each with a "start a plan" report. |
| **My pipeline** | A kanban board (New → Contacted → Meeting set → Proposal → Won/Lost) with drag and drop, follow-up dates, overdue alerts and notes. |
| **Campaign groups** | Named lists for a mailer or call block, with CSV export, batch reports and "save all to pipeline". |
| **Data & settings** | Dataset status, your advisor profile (it appears on reports and emails), your offerings and their wording, score weights, and backup/restore of your saved work. |

## Build the real dataset

Everything is in `pipeline/` (Python 3.9+, standard library; `openpyxl` only if
you use the Census `.xlsx` file as published).

```bash
cd prospect/pipeline
python3 fetch_dol.py          # Form 5500, 5500-SF, Schedules H, I, R, C for config.PLAN_YEARS
# optional but recommended, see below:
#   raw/registry/PA/*.csv     Pennsylvania business-entity export (officers, entity type, age)
#   raw/sunbiz/cordata*.txt   Florida corporate file (officers, entity type, age)
#   raw/susb/<file>.xlsx|csv  Census SUSB state × NAICS × size (revenue estimates)
python3 build.py              # all states in config.STATES (PA and FL); writes ../data/live/
python3 build.py --states PA  # or just Pennsylvania
```

**Form 5500 (required).** `fetch_dol.py` downloads the DOL EFAST2 bulk
datasets from `askebsa.dol.gov`. Re-run it with `--force` to pick up new filings;
the DOL refreshes the "Latest" files regularly.

**Pennsylvania business registry (recommended for PA).** Pennsylvania has no
free bulk download like Florida's Sunbiz, so the pipeline reads any CSV export
of Pennsylvania business entities placed in `pipeline/raw/registry/PA/`. Good
sources are a data request to the Pennsylvania Department of State, Bureau of
Corporations, or a business-list vendor. Columns are matched by name, so most
exports work as is: entity name, EIN, entity number, type, status, formation
date, address, city, ZIP, and officer columns such as `Officer 1 Name` /
`Officer 1 Title`. Names in "LAST, FIRST" form are flipped. Leads are matched by
EIN, then by normalized name within the state, and unmatched active companies
with an EIN feed the "No plan yet" list. The same folder layout works for any
other state (`raw/registry/OH/`, and so on). Without a registry file,
Pennsylvania leads still work: the decision-maker is whoever signed the plan
filing, and the phone number comes from the filing.

**Sunbiz (recommended for FL).** Florida's Division of Corporations publishes a
quarterly corporate data file (`cordata*.txt`, fixed width) through its public
SFTP site. The credentials and paths are on the Sunbiz "Data Downloads" page
(dos.fl.gov → Sunbiz → Other Services → Data Downloads). Put the files, or their
zip, in `pipeline/raw/sunbiz/`. Leads are matched by EIN (FEI number) first,
then by normalized name. Without Sunbiz, the decision-maker is whoever signed the
plan filing, and the "No plan yet" list is empty.

**Census SUSB (optional).** One national file covers every state. From the Census Bureau's Statistics of U.S.
Businesses page, download the "U.S. & states, NAICS, detailed employment sizes"
table for the latest year and put it in `pipeline/raw/susb/`. Revenue estimate =
active participants × the state's receipts per employee for the industry, shown as a
range between the firm's size class and all sizes.

**Check the column report.** DOL and Sunbiz layouts drift between years. Every
file layout lives in `pipeline/config.py`, with a list of candidate column
names for each field. `build.py` prints each field it couldn't find, and
**Data & settings** shows the same warnings. If a field you rely on is missing,
check the layout file inside the DOL zip and add its column name to
`config.py`.

**Other states.** Change `STATES` in `config.py` or pass `--states`. Peer
rankings, fee benchmarks and revenue estimates are all computed within each
state. Sunbiz covers Florida only; use `raw/registry/<STATE>/` for anywhere else.

### Size

For a statewide run (about 50K sponsors) the list file is about 40 MB (about 6 MB
gzipped), and per-lead details are split into 64 shards that load only when you
open a lead or a report. `data/live/` is git-ignored.

## How the numbers are computed

* **Estimated return** = investment & other income ÷ (beginning net assets +
  ½ × (contributions − distributions − expenses)). This is a Modified Dietz
  estimate from Schedule H, Schedule I or 5500-SF totals, not audited performance.
* **Peer rank**: percentile among the same state's calendar-year plans of the same kind
  (DC vs DB) in the same year. Fiscal-year plans are not ranked.
* **Plan fees**: administrative expenses paid from plan assets ÷ average net
  assets. Fees paid by the employer and fund expense ratios are not included. The
  **High plan fees** signal fires at the 90th percentile of plans in the same
  state with the same form, kind and asset band.
* **Priority score (0–100)** = plan size (up to 30, log scale) + weighted
  signals (capped at 55) + 5 for a phone number + 5 for a named contact. You can
  change the weights in settings.
* Signal definitions are in `js/signals.js` (labels and wording) and in the
  `signals()` function of `pipeline/build.py` (rules).

## Compliance note

Prospect reports use public filings only, and the wording is deliberately
neutral ("the filing reports…", "a reported answer, not a confirmed violation").
Have your compliance team review the report template, your disclosure text
(Data & settings) and any outreach before you use them.

## Regenerating the demo

```bash
cd prospect/pipeline && python3 make_demo.py
```

This writes fictional FL and PA sponsors as raw files in the DOL, Sunbiz,
registry-CSV and Census formats to `demo_raw/`,
then runs the same `build.py`, so the demo also tests the pipeline end to end.
