#!/usr/bin/env python3
"""
Build the Prospect Finder lead file from public data.

Inputs (see README.md for where each comes from):
  raw/<year>/F_5500_<year>_Latest.zip ...  DOL Form 5500 / 5500-SF + schedules
  raw/sunbiz/cordata*.txt (or .zip)        Florida Sunbiz quarterly corporate file   (optional, FL)
  raw/registry/<STATE>/*.csv               any state's business-registry export      (optional, e.g. PA)
  raw/susb/*.csv|*.txt                     Census SUSB state x NAICS x size table   (optional)

Outputs:
  ../data/leads.json    one record per plan sponsor (EIN), with plans, years, signals
  ../data/noplan.json   active registered companies with no retirement-plan filing

Standard library only. Usage:  python3 build.py [--raw DIR] [--out DIR] [--demo]
"""
import argparse, bisect, csv, glob, heapq, io, json, math, os, re, sys, zipfile
from collections import defaultdict, Counter
from datetime import date, datetime, timedelta

import config as C

csv.field_size_limit(10**8)
WARNINGS = []


_WARNED = set()


def warn(msg):
    key = re.sub(r"(?<=_)\d{4}(?=_)", "YYYY", msg)
    if key in _WARNED:
        return
    _WARNED.add(key)
    WARNINGS.append(key)
    print("  ! " + key, file=sys.stderr)


# ---------------------------------------------------------------------------
# Low-level helpers
# ---------------------------------------------------------------------------
def _open_text(path):
    if path.lower().endswith(".zip"):
        z = zipfile.ZipFile(path)
        names = [n for n in z.namelist() if n.lower().endswith((".csv", ".txt"))]
        if not names:
            raise ValueError(f"no csv in {path}")
        return io.TextIOWrapper(z.open(names[0]), encoding="latin-1", newline="")
    return open(path, encoding="latin-1", newline="")


def open_table(path):
    """Return (header, row-iterator) for a .csv/.txt or a .zip holding one."""
    with _open_text(path) as fh:
        sample = fh.read(4096)
    fh = _open_text(path)
    delim = "|" if sample.count("|") > sample.count(",") else ","
    rdr = csv.reader(fh, delimiter=delim)
    header = [h.strip().strip('"').upper() for h in next(rdr)]
    return header, rdr


def resolve(header, spec, label):
    idx, missing = {}, []
    pos = {h: i for i, h in enumerate(header)}
    for key, cands in spec.items():
        for c in cands:
            if c.upper() in pos:
                idx[key] = pos[c.upper()]
                break
        else:
            missing.append(key)
    if missing:
        warn(f"{label}: columns not found for {', '.join(missing)} (see config.py)")
    return idx


def getter(idx):
    def g(row, key):
        i = idx.get(key)
        if i is None or i >= len(row):
            return ""
        return row[i].strip()
    return g


def num(s):
    if s is None or s == "":
        return None
    try:
        return float(str(s).replace(",", "").replace("$", ""))
    except ValueError:
        return None


def yes(s):
    s = (s or "").strip().upper()
    if s in ("1", "Y", "YES", "T", "TRUE", "X"):
        return True
    if s in ("2", "N", "NO", "F", "FALSE", "0"):
        return False
    return None


def pdate(s):
    s = (s or "").strip()
    if not s:
        return None
    for fmt in ("%Y-%m-%d", "%m/%d/%Y", "%Y%m%d", "%m%d%Y", "%Y-%m-%d %H:%M:%S", "%d-%b-%y"):
        try:
            return datetime.strptime(s[:19] if "%H" in fmt else s[:10], fmt).date()
        except ValueError:
            continue
    return None


def ein9(s):
    d = re.sub(r"\D", "", s or "")
    if not d or set(d) == {"0"}:
        return ""
    return d[-9:].zfill(9)


def phone_fmt(s):
    d = re.sub(r"\D", "", s or "")
    if len(d) == 11 and d[0] == "1":
        d = d[1:]
    if len(d) != 10 or d[:3] in ("000", "999") or len(set(d)) == 1:
        return ""
    return f"({d[:3]}) {d[3:6]}-{d[6:]}"


_SUFFIX = re.compile(r"\b(INC|INCORPORATED|LLC|L L C|CORP|CORPORATION|CO|COMPANY|PA|P A|PLLC|PL|LTD|LP|LLP|THE|OF)\b")


def norm_name(s):
    s = (s or "").upper().replace("&", " AND ")
    s = re.sub(r"[^A-Z0-9 ]", " ", s)
    s = _SUFFIX.sub(" ", s)
    return re.sub(r"\s+", " ", s).strip()


_SMALL = {"of", "and", "the", "for", "in", "at", "on", "to", "a"}
_UPPER = {"LLC", "PA", "P.A", "P.C", "PLLC", "LLP", "LP", "PC", "MD", "DDS", "DMD", "CPA", "USA", "II", "III",
          "IV", "INC", "P.L", "DBA", "ESOP", "NA", "N.A", "FL", "HVAC", "IT", "TPA", "401K", "403B", "PL"}


def title_case(s):
    """Title-case ALL-CAPS names, keeping legal suffixes (LLC, P.A., INC) upper case."""
    s = re.sub(r"\s+", " ", (s or "").strip())
    if not s or not (s.isupper() or s.islower()):
        return s
    out = []
    for i, w in enumerate(s.split(" ")):
        core = w.strip(",.()").upper()
        if core == "CPAS":
            out.append(w.upper().replace("CPAS", "CPAs"))
        elif core in _UPPER:
            out.append(w.upper())
        elif i and w.lower() in _SMALL:
            out.append(w.lower())
        else:
            out.append("-".join(p[:1].upper() + p[1:].lower() for p in w.split("-")))
    return " ".join(out)


def person_name(s, last_first=False):
    s = re.sub(r"\s+", " ", (s or "").replace(",", ", ").strip()).strip(", ")
    if not s:
        return ""
    if "," in s:
        last, _, rest = s.partition(",")
        s = f"{rest.strip()} {last.strip()}"
    elif last_first:
        parts = s.split(" ")
        if len(parts) >= 2:
            s = " ".join(parts[1:] + parts[:1])
    return " ".join(p[:1].upper() + p[1:].lower() if len(p) > 1 else p.upper() for p in s.split(" "))


def files_for(raw, year, pattern):
    stem = pattern.replace("{y}", str(year)).replace("_Latest.zip", "")
    hits = []
    for ext in ("zip", "csv", "txt"):
        hits += glob.glob(os.path.join(raw, str(year), f"{stem}*.{ext}"))
    # F_SCH_C_PART1_ITEM2_2024 must not also match ..._ITEM2_CODES_2024
    return [h for h in hits if os.path.basename(h).upper().startswith(stem.upper())
            and not os.path.basename(h).upper()[len(stem):].lstrip("_").startswith("CODES")]


def pctile_rank(sorted_vals, v):
    """Percent of peers with a lower value (0..100)."""
    if not sorted_vals:
        return None
    lo = bisect.bisect_left(sorted_vals, v)
    hi = bisect.bisect_right(sorted_vals, v)
    return round(100.0 * (lo + (hi - lo) / 2.0) / len(sorted_vals), 1)


def quantile(sorted_vals, q):
    if not sorted_vals:
        return None
    k = (len(sorted_vals) - 1) * q
    f, c = math.floor(k), math.ceil(k)
    return sorted_vals[f] if f == c else sorted_vals[f] + (sorted_vals[c] - sorted_vals[f]) * (k - f)


def r0(v):
    return None if v is None else int(round(v))


# ---------------------------------------------------------------------------
# 1. Form 5500 and 5500-SF filings
# ---------------------------------------------------------------------------
def read_filings(raw):
    filings, acks = [], set()
    for year in C.PLAN_YEARS:
        for kind, spec, pat in (("5500", C.MAIN_COLS, C.DOL_DATASETS["main"]),
                                ("5500-SF", C.SF_COLS, C.DOL_DATASETS["sf"])):
            for path in files_for(raw, year, pat):
                header, rows = open_table(path)
                g = getter(resolve(header, spec, os.path.basename(path)))
                n = kept = 0
                for row in rows:
                    n += 1
                    st = g(row, "state").upper()
                    lst = g(row, "loc_state").upper()
                    if st not in C.STATES and lst not in C.STATES:
                        continue
                    codes = g(row, "pension_codes").upper().replace(" ", "")
                    if not codes:
                        continue  # welfare-only filing
                    ein = ein9(g(row, "ein"))
                    if not ein:
                        continue
                    f = {
                        "form": kind, "ack": g(row, "ack"), "ein": ein,
                        "pn": (g(row, "pn") or "001").zfill(3),
                        "plan_name": g(row, "plan_name"), "sponsor": g(row, "sponsor"),
                        "dba": g(row, "dba"),
                        "addr": " ".join(x for x in (g(row, "addr1"), g(row, "addr2")) if x),
                        "city": g(row, "city") or g(row, "loc_city"),
                        "state": st or lst, "zip": (g(row, "zip") or g(row, "loc_zip"))[:5],
                        "phone": g(row, "phone"), "naics": re.sub(r"\D", "", g(row, "naics"))[:6],
                        "admin": g(row, "admin"), "admin_ein": ein9(g(row, "admin_ein")),
                        "admin_same": yes(g(row, "admin_same")),
                        "begin": pdate(g(row, "py_begin")), "end": pdate(g(row, "py_end")),
                        "eff": pdate(g(row, "eff_date")), "received": pdate(g(row, "received")),
                        "initial": yes(g(row, "initial")), "final": yes(g(row, "final")),
                        "amended": yes(g(row, "amended")),
                        "ext": bool(yes(g(row, "ext_5558")) or yes(g(row, "ext_auto"))),
                        "dfvc": yes(g(row, "dfvc")),
                        "signer": g(row, "signer") or g(row, "admin_signer"),
                        "codes": [codes[i:i + 2] for i in range(0, len(codes), 2)],
                        "partic_boy": num(g(row, "partic_boy")), "active_boy": num(g(row, "active_boy")),
                        "active_eoy": num(g(row, "active_eoy")), "partic_eoy": num(g(row, "partic_eoy")),
                        "with_bal": num(g(row, "with_bal")),
                        "sch_c": yes(g(row, "sch_c")), "sch_a": num(g(row, "sch_a_cnt")),
                        "fin": {},
                    }
                    if f["end"] is None and f["begin"] is not None:
                        b = f["begin"]
                        f["end"] = date(b.year + 1, b.month, b.day) - timedelta(days=1)
                    if f["end"] is None:
                        continue
                    if kind == "5500-SF":
                        f["fin"] = fin_from(g, row, C.SF_COLS)
                    filings.append(f)
                    acks.add(f["ack"])
                    kept += 1
                print(f"  {os.path.basename(path)}: {n:,} rows, {kept:,} kept")
    return filings, acks


FIN_KEYS_NUM = ["boy", "eoy", "contrib_er", "contrib_ee", "contrib_oth", "income_oth", "income_tot",
                "payouts", "deemed", "fees_admin", "fees_oth", "expenses_tot", "transfers", "loans_eoy",
                "late_dep_amt", "bond_amt", "broker_amt"]
FIN_KEYS_BOOL = ["late_dep", "pii", "bond", "loss", "broker", "fail_benef", "terminate",
                 "loans_default", "k_design_sh", "k_prior_adp", "k_curr_adp"]


def fin_from(g, row, spec):
    d = {}
    for k in FIN_KEYS_NUM:
        if k in spec:
            d[k] = num(g(row, k))
    for k in FIN_KEYS_BOOL:
        if k in spec:
            d[k] = yes(g(row, k))
    if "opinion" in spec:
        d["opinion"] = g(row, "opinion")
    return d


def read_schedule(raw, key, spec, acks):
    out = {}
    for year in C.PLAN_YEARS:
        for path in files_for(raw, year, C.DOL_DATASETS[key]):
            header, rows = open_table(path)
            idx = resolve(header, spec, os.path.basename(path))
            g = getter(idx)
            for row in rows:
                ack = g(row, "ack")
                if ack in acks:
                    out[ack] = fin_from(g, row, spec)
    return out


def read_sched_c(raw, acks):
    prov = defaultdict(dict)   # ack -> row -> provider
    for year in C.PLAN_YEARS:
        for path in files_for(raw, year, C.DOL_DATASETS["sch_c"]):
            header, rows = open_table(path)
            g = getter(resolve(header, C.SCH_C_COLS, os.path.basename(path)))
            for row in rows:
                ack = g(row, "ack")
                if ack in acks and g(row, "name"):
                    prov[ack][g(row, "row")] = {
                        "name": g(row, "name"), "ein": ein9(g(row, "ein")),
                        "comp": (num(g(row, "comp")) or 0) + (num(g(row, "indirect")) or 0),
                        "codes": set()}
        for path in files_for(raw, year, C.DOL_DATASETS["sch_c_codes"]):
            header, rows = open_table(path)
            g = getter(resolve(header, C.SCH_C_CODE_COLS, os.path.basename(path)))
            for row in rows:
                ack = g(row, "ack")
                p = prov.get(ack, {}).get(g(row, "row"))
                if p is not None:
                    p["codes"].add(g(row, "code").zfill(2))
    return prov


# ---------------------------------------------------------------------------
# 2. Sunbiz
# ---------------------------------------------------------------------------
def sunbiz_lines(raw):
    paths = sorted(glob.glob(os.path.join(raw, "sunbiz", "*")))
    for p in paths:
        if p.lower().endswith(".zip"):
            z = zipfile.ZipFile(p)
            for n in z.namelist():
                if n.lower().endswith(".txt"):
                    yield from io.TextIOWrapper(z.open(n), encoding="latin-1")
        elif p.lower().endswith(".txt"):
            with open(p, encoding="latin-1") as fh:
                yield from fh


def parse_sunbiz(line):
    d, pos = {}, 0
    for name, w in C.SUNBIZ_FIELDS:
        d[name] = line[pos:pos + w].strip()
        pos += w
    return d


def sunbiz_record(d, today):
    filed = pdate(d["file_date"])
    officers = []
    for i in range(1, 7):
        n = d.get(f"o{i}_name", "")
        if not n:
            continue
        is_person = d.get(f"o{i}_type", "P") != "C"
        t = d.get(f"o{i}_title", "").upper().strip()
        officers.append({
            "n": person_name(n, C.SUNBIZ_NAME_LAST_FIRST) if is_person else title_case(n),
            "t": C.OFFICER_TITLES.get(t, t.title() if t else "Officer"), "c": t})
    officers.sort(key=lambda o: C.OFFICER_RANK.index(o["c"]) if o["c"] in C.OFFICER_RANK else 99)
    return {
        "doc": d["doc_no"], "name": title_case(d["name"]), "status": d["status"],
        "ftype": d["filing_type"], "type": C.SUNBIZ_FILING_TYPES.get(d["filing_type"], d["filing_type"].title()),
        "filed": filed.isoformat() if filed else None,
        "years": (today.year - filed.year - ((today.month, today.day) < (filed.month, filed.day))) if filed else None,
        "addr": title_case(" ".join(x for x in (d["addr1"], d["addr2"]) if x)),
        "city": title_case(d["city"]), "state": d["state"], "zip": d["zip"][:5],
        "fei": ein9(d["fei"]), "off": [{"n": o["n"], "t": o["t"]} for o in officers],
        "src": C.REGISTRY_LABELS["FL"],
    }


def read_sunbiz(raw, eins, names, today):
    by_ein, by_name = {}, {}
    noplan_heap = []
    n = 0
    seen_any = False
    for line in sunbiz_lines(raw):
        seen_any = True
        n += 1
        d = parse_sunbiz(line.rstrip("\r\n"))
        fei = ein9(d["fei"])
        nn = norm_name(d["name"])
        hit = (fei and fei in eins) or (nn in names)
        if hit:
            rec = sunbiz_record(d, today)
            if fei and fei in eins:
                # prefer active records when an EIN appears on several filings
                if fei not in by_ein or (rec["status"] == "A" and by_ein[fei]["status"] != "A"):
                    by_ein[fei] = rec
            if nn in names and (nn not in by_name or rec["status"] == "A"):
                by_name[nn] = rec
            continue
        if ("FL" in C.STATES and d["status"] == "A" and d["filing_type"] in C.NOPLAN_TYPES and d["state"] == "FL"
                and (d["fei"] or not C.NOPLAN_REQUIRE_FEI) and d["o1_name"]):
            filed = pdate(d["file_date"])
            if not filed or (today - filed).days < C.NOPLAN_MIN_YEARS * 365.25:
                continue
            nof = sum(1 for i in range(1, 7) if d[f"o{i}_name"])
            key = (nof, -filed.toordinal(), d["doc_no"])
            item = (key, line)
            if len(noplan_heap) < C.NOPLAN_MAX:
                heapq.heappush(noplan_heap, item)
            elif item > noplan_heap[0]:
                heapq.heapreplace(noplan_heap, item)
    if seen_any:
        print(f"  sunbiz: {n:,} records, {len(by_ein):,} EIN matches, {len(by_name):,} name matches")
    noplan = [sunbiz_record(parse_sunbiz(l.rstrip("\r\n")), today) for _, l in noplan_heap]
    return by_ein, by_name, noplan, seen_any


_INACTIVE = ("INACT", "DISSOLV", "CANCEL", "WITHDR", "REVOK", "EXPIR", "MERGED", "TERMINAT", "ADMIN DISS", "DELINQ")
_OFFICER_WORDS = ("OFFICER", "PRINCIPAL", "CONTACT", "MEMBER", "MANAGER", "OWNER", "PRESIDENT", "DIRECTOR", "PARTNER")


def read_registry(raw, eins, names, today):
    """Any state's registry export in raw/registry/<STATE>/. names = {(state, normname)}."""
    by_ein, by_name, noplan, seen = {}, {}, [], set()
    for d in sorted(glob.glob(os.path.join(raw, "registry", "*"))):
        st = os.path.basename(d).upper()
        if not os.path.isdir(d):
            continue
        if st not in C.STATES:
            warn(f"registry/{st}: state not in STATES, skipped")
            continue
        heap, n, k = [], 0, 0
        for path in sorted(glob.glob(os.path.join(d, "*"))):
            if not path.lower().endswith((".csv", ".txt", ".zip")):
                continue
            header, rows = open_table(path)
            g = getter(resolve(header, C.REGISTRY_COLS, f"registry/{st}/{os.path.basename(path)}"))
            pos = {h: i for i, h in enumerate(header)}
            pairs = []
            for i, h in enumerate(header):
                if "NAME" in h and any(w in h for w in _OFFICER_WORDS) and "AGENT" not in h:
                    t = pos.get(h.replace("NAME", "TITLE"))
                    pairs.append((i, t, h))
            if not pairs:
                warn(f"registry/{st}/{os.path.basename(path)}: no officer/contact name columns found")
            seen.add(st)
            for row in rows:
                n += 1
                name = g(row, "name")
                if not name:
                    continue
                status = g(row, "status").upper()
                active = not status or status in ("A", "ACT") or not status.startswith(_INACTIVE)
                offs = []
                for i, t, h in pairs:
                    nm = row[i].strip() if i < len(row) else ""
                    if not nm:
                        continue
                    title = (row[t].strip() if t is not None and t < len(row) else "") or \
                        next((w.title() for w in _OFFICER_WORDS if w in h and w not in ("OFFICER", "CONTACT")), "Officer")
                    offs.append({"n": person_name(nm), "t": title_case(title) if title.isupper() else title})
                filed = pdate(g(row, "filed"))
                rec = {
                    "doc": g(row, "id"), "name": title_case(name), "status": "A" if active else "I",
                    "type": re.sub(r"^Domestic\s+", "", title_case(g(row, "type"))) or "Registered entity",
                    "filed": filed.isoformat() if filed else None,
                    "years": (today.year - filed.year - ((today.month, today.day) < (filed.month, filed.day))) if filed else None,
                    "addr": title_case(g(row, "addr")), "city": title_case(g(row, "city")), "state": st,
                    "zip": g(row, "zip")[:5], "fei": ein9(g(row, "ein")), "off": offs,
                    "src": C.REGISTRY_LABELS.get(st, f"{C.STATE_INFO.get(st, ('', st))[1]} business registry"),
                }
                if not rec["doc"]:
                    rec["doc"] = f"{st}-{norm_name(name).replace(' ', '')[:20]}-{rec['zip']}"
                nn = (st, norm_name(name))
                if (rec["fei"] and rec["fei"] in eins) or nn in names:
                    if rec["fei"] in eins and (rec["fei"] not in by_ein or active):
                        by_ein[rec["fei"]] = rec
                    if nn in names and (nn not in by_name or active):
                        by_name[nn] = rec
                    continue
                if active and offs and (rec["fei"] or not C.NOPLAN_REQUIRE_FEI) and filed \
                        and (today - filed).days >= C.NOPLAN_MIN_YEARS * 365.25:
                    k += 1
                    item = ((len(offs), -filed.toordinal()), k, rec)
                    if len(heap) < C.NOPLAN_MAX:
                        heapq.heappush(heap, item)
                    elif item[0] > heap[0][0]:
                        heapq.heapreplace(heap, item)
        noplan += [r for _, _, r in heap]
        print(f"  registry {st}: {n:,} records")
    return by_ein, by_name, noplan, seen


# ---------------------------------------------------------------------------
# 3. Census SUSB receipts per employee
# ---------------------------------------------------------------------------
def _xlsx_rows(path):
    """Header + rows from the Census .xlsx (header row is the first one containing 'NAICS')."""
    try:
        import openpyxl
    except ImportError:
        warn(f"{os.path.basename(path)}: install openpyxl (pip install openpyxl) or save the sheet as CSV")
        return None, []
    ws = openpyxl.load_workbook(path, read_only=True, data_only=True).worksheets[0]
    it = ws.iter_rows(values_only=True)
    for row in it:
        cells = [str(c).strip() if c is not None else "" for c in row]
        if any(c.upper() == "NAICS" for c in cells):
            header = [re.sub(r"\s+", " ", c).upper() for c in cells]
            return header, ([("" if c is None else str(c)) for c in r] for r in it)
    return None, []


def read_susb(raw):
    table = {}   # (state, naics, size) -> (firms, empl, rcpt$)
    by_fips = {v[0]: k for k, v in C.STATE_INFO.items()}
    by_name = {v[1].upper(): k for k, v in C.STATE_INFO.items()}
    desc = {}
    paths = sorted(glob.glob(os.path.join(raw, "susb", "*")))
    for path in paths:
        ext = path.lower().rsplit(".", 1)[-1]
        if ext == "xlsx":
            header, rows = _xlsx_rows(path)
            if not header:
                continue
        elif ext in ("csv", "txt"):
            header, rows = open_table(path)
        else:
            continue
        g = getter(resolve(header, C.SUSB_COLS, os.path.basename(path)))
        for row in rows:
            raw_st = g(row, "state").split(".")[0].strip()
            st = by_fips.get(raw_st.zfill(2)) if raw_st.isdigit() else by_name.get(raw_st.upper(), raw_st.upper())
            if st not in C.STATES:
                continue
            code = g(row, "naics").replace("--", "").split(".")[0]
            m = re.match(r"\s*0*(\d+)", g(row, "size"))
            size = m.group(1) if m else "1"
            firms, empl, rcpt = num(g(row, "firms")), num(g(row, "empl")), num(g(row, "rcpt"))
            if not empl or not rcpt:
                continue
            if C.SUSB_RCPT_IN_THOUSANDS:
                rcpt *= 1000
            table[(st, code, size)] = (firms or 0, empl, rcpt)
            if g(row, "naics_desc"):
                desc[code] = g(row, "naics_desc")
    if table:
        print(f"  susb: {len(table):,} rows for {', '.join(sorted({k[0] for k in table}))}")
    return table, desc


def naics_keys(code):
    keys = [code[:n] for n in (6, 5, 4, 3, 2) if len(code) >= n]
    sector = code[:2]
    for rng in ("31-33", "44-45", "48-49"):
        a, b = rng.split("-")
        if a <= sector <= b:
            keys.append(rng)
    return keys


def size_code(emp):
    for k in ("2", "3", "4", "6", "7", "9"):
        lo, hi, _ = C.SUSB_SIZES[k]
        if lo <= emp <= hi:
            return k
    return "9"


def revenue_estimate(susb, desc, state, naics, emp):
    if not susb or not naics or not emp:
        return None
    sc = size_code(emp)
    for k in naics_keys(naics):
        all_ = susb.get((state, k, "1"))
        sz = susb.get((state, k, sc))
        if not all_:
            continue
        rpe_all = all_[2] / all_[1]
        rpe_size = sz[2] / sz[1] if sz else rpe_all
        lo, hi = sorted((rpe_size, rpe_all))
        return {
            "lo": r0(lo * emp), "hi": r0(hi * emp), "emp": int(emp),
            "rpeSize": r0(rpe_size), "rpeAll": r0(rpe_all), "sizeLabel": C.SUSB_SIZES[sc][2],
            "peerRev": r0(sz[2] / sz[0]) if sz and sz[0] else None,
            "peerFirms": int(sz[0]) if sz else None, "naics": k, "desc": desc.get(k, ""),
        }
    return None


# ---------------------------------------------------------------------------
# 4. Assemble plans / sponsors
# ---------------------------------------------------------------------------
def plan_type(codes, active):
    t = "ps"
    for code, typ in C.PLAN_CODE_TYPES:
        if code in codes:
            t = typ
            break
    if active is not None and active <= 2:
        if t == "401k":
            return "solo"
        if t in ("ps", "mp"):
            return "owner"
    return t


def due_date(end, ext):
    m = end.month + (10 if ext else 7)
    y = end.year + (m - 1) // 12
    m = (m - 1) % 12 + 1
    if ext:
        return date(y, m, 15)
    nxt = date(y + (m // 12), m % 12 + 1, 1)
    return nxt - timedelta(days=1)


def year_metrics(f):
    fin = f["fin"]
    boy, eoy = fin.get("boy"), fin.get("eoy")
    er, ee, oth = (fin.get("contrib_er") or 0), (fin.get("contrib_ee") or 0), (fin.get("contrib_oth") or 0)
    contrib = er + ee + oth
    pay = (fin.get("payouts") or 0) + (fin.get("deemed") or 0)
    if fin.get("fees_admin") is not None:
        fees = (fin.get("fees_admin") or 0) + (fin.get("fees_oth") or 0)
    elif fin.get("expenses_tot") is not None:
        fees = max(0.0, fin["expenses_tot"] - pay)
    else:
        fees = None
    inc = fin.get("income_tot")
    inv = None if inc is None else inc - contrib
    ret = None
    if inv is not None and boy is not None:
        denom = boy + 0.5 * (contrib - pay - (fees or 0))
        if denom >= 25000:
            ret = inv / denom
            if abs(ret) > 0.6:
                ret = None
    avg = None if boy is None or eoy is None else (boy + eoy) / 2
    fee_pct = fees / avg if fees is not None and avg and avg >= 25000 else None
    cal = f["begin"] is not None and f["begin"].month == 1 and f["begin"].day == 1 and f["end"].month == 12
    lbl = str(f["end"].year) if cal else f"FY {f['end'].month:02d}/{f['end'].year}"
    received = f["received"]
    late_filing = bool(f["dfvc"]) or (received is not None and received > due_date(f["end"], f["ext"]) + timedelta(days=3))
    active = f["active_eoy"] if f["active_eoy"] is not None else f["active_boy"]
    return {
        "y": f["end"].year, "lbl": lbl, "cal": cal,
        "boy": r0(boy), "eoy": r0(eoy), "er": r0(er), "ee": r0(ee), "oth": r0(oth), "contrib": r0(contrib),
        "pay": r0(pay), "fees": r0(fees), "inv": r0(inv),
        "ret": None if ret is None else round(ret, 4),
        "feePct": None if fee_pct is None else round(fee_pct, 5),
        "active": r0(active), "partic": r0(f["partic_eoy"] if f["partic_eoy"] is not None else f["partic_boy"]),
        "particBoy": r0(f["partic_boy"]), "withBal": r0(f["with_bal"]),
        "loans": r0(fin.get("loans_eoy")),
        "lateDep": fin.get("late_dep"), "lateDepAmt": r0(fin.get("late_dep_amt")),
        "lateFiling": late_filing, "received": received.isoformat() if received else None,
        "form": f["form"], "avg": avg,
    }


def size_bucket(a):
    for lim, lab in ((250e3, "<250K"), (1e6, "250K-1M"), (5e6, "1M-5M"), (25e6, "5M-25M"), (1e14, "25M+")):
        if a < lim:
            return lab


def build(raw, out_dir, demo=False, today=None):
    today = today or date.today()
    print("Reading Form 5500 / 5500-SF filings ...")
    filings, acks = read_filings(raw)
    if not filings:
        sys.exit(f"No filings found under {raw}/<year>/. Run fetch_dol.py first (see README).")

    print("Reading schedules ...")
    sch_h = read_schedule(raw, "sch_h", C.SCH_H_COLS, acks)
    sch_i = read_schedule(raw, "sch_i", C.SCH_I_COLS, acks)
    sch_r = read_schedule(raw, "sch_r", C.SCH_R_COLS, acks)
    sch_c = read_sched_c(raw, acks)
    print(f"  H {len(sch_h):,}  I {len(sch_i):,}  R {len(sch_r):,}  C {len(sch_c):,}")
    for f in filings:
        if f["form"] == "5500":
            f["fin"] = dict(sch_h.get(f["ack"]) or sch_i.get(f["ack"]) or {})
            f["large"] = f["ack"] in sch_h
            for k, v in (sch_r.get(f["ack"]) or {}).items():
                f["fin"].setdefault(k, v)
        else:
            f["large"] = False

    # dedupe: one filing per (EIN, plan number, plan-year end), latest received wins
    best = {}
    for f in filings:
        k = (f["ein"], f["pn"], f["end"])
        o = best.get(k)
        if o is None or (f["received"] or date.min, bool(f["amended"])) >= (o["received"] or date.min, bool(o["amended"])):
            best[k] = f
    by_sponsor = defaultdict(lambda: defaultdict(list))
    for f in best.values():
        by_sponsor[f["ein"]][f["pn"]].append(f)
    print(f"  {len(best):,} plan-years, {len(by_sponsor):,} sponsors")

    # --- plans ------------------------------------------------------------
    plans_by_ein = {}
    for ein, pns in by_sponsor.items():
        plans = []
        for pn, fs in pns.items():
            fs.sort(key=lambda f: f["end"])
            last = fs[-1]
            yrs = [year_metrics(f) for f in fs]
            ly = yrs[-1]
            typ = plan_type(last["codes"], ly["active"])
            fin = last["fin"]
            prov = []
            for p in (sch_c.get(last["ack"]) or {}).values():
                roles = sorted({C.SERVICE_ROLES.get(c, "Other") for c in p["codes"]} or {"Other"})
                prov.append({"n": title_case(p["name"]), "roles": roles, "comp": r0(p["comp"]),
                             "adv": bool(p["codes"] & C.ADVISOR_CODES), "rk": bool(p["codes"] & C.RECORDKEEPER_CODES)})
            prov.sort(key=lambda p: -(p["comp"] or 0))
            prev_prov = None
            if len(fs) >= 2:
                prev_prov = {norm_name(p["name"]) for p in (sch_c.get(fs[-2]["ack"]) or {}).values()}
            admin_self = bool(last["admin_same"]) or not last["admin"] or ein9(last["admin_ein"]) == ein \
                or norm_name(last["admin"]) == norm_name(last["sponsor"])
            sh = None
            if typ in ("401k", "solo"):
                if fin.get("k_design_sh"):
                    sh = "design"
                elif fin.get("k_prior_adp") or fin.get("k_curr_adp"):
                    sh = "adp"
            owner_only = typ in ("solo", "owner") or (ly["active"] is not None and ly["active"] <= 2)
            plans.append({
                "_state": last["state"], "pn": pn, "name": title_case(last["plan_name"]), "type": typ,
                "kind": "DB" if typ in ("db", "cb") else "DC", "form": last["form"],
                "large": last["large"], "preapproved": C.PREAPPROVED_CODE in last["codes"],
                "eff": last["eff"].isoformat() if last["eff"] else None,
                "end": last["end"].isoformat(), "received": ly["received"],
                "admin": title_case(last["admin"]) if not admin_self else None, "adminSelf": admin_self,
                "signer": person_name(last["signer"]),
                "initial": bool(last["initial"]), "final": bool(last["final"]),
                "active": ly["active"], "partic": ly["partic"], "withBal": ly["withBal"],
                "particBoy": ly["particBoy"],
                "checks": {
                    "lateDep": fin.get("late_dep"), "lateDepAmt": r0(fin.get("late_dep_amt")),
                    "bond": fin.get("bond"), "bondAmt": r0(fin.get("bond_amt")), "ownerOnly": owner_only,
                    "onTime": not ly["lateFiling"], "dfvc": bool(last["dfvc"]),
                    "broker": fin.get("broker"), "brokerAmt": r0(fin.get("broker_amt")),
                    "terminate": fin.get("terminate"), "pii": fin.get("pii"),
                    "loansDefault": fin.get("loans_default"), "failBenef": fin.get("fail_benef"),
                    "loss": fin.get("loss"), "opinion": fin.get("opinion") or None,
                    "schA": r0(last.get("sch_a")),
                },
                "sh": sh, "yrs": yrs, "prov": prov,
                "provChanged": bool(prev_prov is not None and prov and prev_prov and
                                    prev_prov != {norm_name(p["n"]) for p in prov}),
                "_last": last,
            })
        plans.sort(key=lambda p: -((p["yrs"][-1]["eoy"] or 0)))
        plans_by_ein[ein] = plans

    # --- peer groups ------------------------------------------------------
    ret_peers = defaultdict(list)    # (kind, year) -> returns of calendar-year plans
    fee_peers = defaultdict(list)    # (form, kind, bucket, year) -> fee pct
    for plans in plans_by_ein.values():
        for p in plans:
            for y in p["yrs"]:
                if y["ret"] is not None and y["cal"]:
                    ret_peers[(p["_state"], p["kind"], y["y"])].append(y["ret"])
                if y["feePct"] is not None and y["avg"]:
                    fee_peers[(p["_state"], y["form"], p["kind"], size_bucket(y["avg"]), y["y"])].append(y["feePct"])
    for v in list(ret_peers.values()) + list(fee_peers.values()):
        v.sort()
    min_peers = 8 if demo else 30
    for plans in plans_by_ein.values():
        for p in plans:
            for y in p["yrs"]:
                peers = ret_peers.get((p["_state"], p["kind"], y["y"]), [])
                y["retPct"] = pctile_rank(peers, y["ret"]) if (y["ret"] is not None and y["cal"]
                                                                and len(peers) >= min_peers) else None
                fp = fee_peers.get((p["_state"], y["form"], p["kind"], size_bucket(y["avg"]), y["y"]), []) if y["avg"] else []
                if y["feePct"] is not None and len(fp) >= min_peers:
                    y["feeP90"] = round(quantile(fp, 0.9), 5)
                    y["feeRank"] = pctile_rank(fp, y["feePct"])
                    y["feeN"] = len(fp)
                else:
                    y["feeP90"] = y["feeRank"] = y["feeN"] = None
                y["bucket"] = size_bucket(y["avg"]) if y["avg"] else None
                y.pop("avg", None)

    # --- Sunbiz, SUSB -----------------------------------------------------
    print("Reading business registries ...")
    names = {norm_name(plans[0]["_last"]["sponsor"]) for plans in plans_by_ein.values()
             if plans[0]["_last"]["state"] == "FL"}
    sb_ein, sb_name, noplan, have_sb = read_sunbiz(raw, set(plans_by_ein), names, today)
    st_names = {(plans[0]["_last"]["state"], norm_name(plans[0]["_last"]["sponsor"])) for plans in plans_by_ein.values()}
    rg_ein, rg_name, rg_noplan, rg_states = read_registry(raw, set(plans_by_ein), st_names, today)
    noplan += rg_noplan
    registries = {st: C.REGISTRY_LABELS.get(st, st) for st in rg_states}
    if have_sb:
        registries["FL"] = C.REGISTRY_LABELS["FL"]
    print("Reading Census SUSB ...")
    susb, susb_desc = read_susb(raw)

    # --- leads ------------------------------------------------------------
    leads = []
    for ein, plans in plans_by_ein.items():
        last = max((p["_last"] for p in plans), key=lambda f: (f["end"], f["received"] or date.min))
        nn = norm_name(last["sponsor"])
        ent = (rg_ein.get(ein) or rg_name.get((last["state"], nn)) or sb_ein.get(ein)
               or (sb_name.get(nn) if last["state"] == "FL" else None))
        signer = next((p["signer"] for p in plans if p["signer"]), "")
        if ent and ent["off"]:
            dm = {"name": ent["off"][0]["n"], "title": ent["off"][0]["t"], "src": "registry"}
        elif signer:
            dm = {"name": signer, "title": "Signed the plan filing", "src": "filing"}
        else:
            dm = None
        if dm and ent and signer and dm["src"] == "registry":
            dm["signedFiling"] = norm_name(signer) == norm_name(dm["name"]) or \
                signer.split(" ")[-1].upper() == dm["name"].split(" ")[-1].upper()
        active = max((p["active"] or 0) for p in plans)
        partic = max((p["partic"] or 0) for p in plans)
        naics = last["naics"]
        rev = revenue_estimate(susb, susb_desc, last["state"], naics, active) if active else None
        ind = (susb_desc.get(naics) or (rev or {}).get("desc") or
               C.NAICS_SECTORS.get(naics[:2], "") if naics else "")

        # aggregates over latest year of each plan
        lys = [p["yrs"][-1] for p in plans]
        assets = sum((y["eoy"] or 0) for y in lys)
        hist = defaultdict(float)
        for p in plans:
            for y in p["yrs"]:
                hist[y["y"]] += (y["eoy"] or 0)
        contrib = sum((y["contrib"] or 0) for y in lys)
        er = sum((y["er"] or 0) for y in lys)
        ee = sum((y["ee"] or 0) for y in lys)
        fees = sum((y["fees"] or 0) for y in lys)
        avg_assets = sum(((y["boy"] or 0) + (y["eoy"] or 0)) / 2 for y in lys)
        primary = next((p for p in plans if p["kind"] == "DC" and p["yrs"][-1]["ret"] is not None),
                       next((p for p in plans if p["yrs"][-1]["ret"] is not None), plans[0]))
        py = primary["yrs"][-1]
        effs = [p["eff"] for p in plans if p["eff"]]
        hy = sorted(hist.items())
        lead = {
            "id": ein, "name": title_case(last["sponsor"]), "dba": title_case(last["dba"]),
            "addr": title_case(last["addr"]), "city": title_case(last["city"]), "state": last["state"],
            "zip": last["zip"], "phone": phone_fmt(last["phone"]),
            "ent": ({k: ent[k] for k in ("doc", "type", "filed", "years", "status", "src")} if ent else None),
            "dm": dm, "off": (ent["off"][1:] if ent else []), "signer": signer,
            "naics": naics, "ind": ind, "rev": rev,
            "plans": [{k: v for k, v in p.items() if not k.startswith("_")} for p in plans],
            "a": {
                "assets": r0(assets), "hist": [[y, r0(v)] for y, v in hy], "partic": partic, "active": active,
                "contrib": r0(contrib), "er": r0(er), "ee": r0(ee), "fees": r0(fees),
                "feePct": round(fees / avg_assets, 5) if avg_assets >= 25000 else None,
                "ret": py["ret"], "retLbl": py["lbl"], "retPct": py["retPct"], "retCal": py["cal"],
                "since": min(effs)[:4] if effs else None, "n": len(plans),
                "growth": round(hy[-1][1] / hy[0][1] - 1, 4) if len(hy) >= 2 and hy[0][1] > 0 else None,
                "growthFrom": hy[0][0] if len(hy) >= 2 else None, "growthTo": hy[-1][0] if hy else None,
                "type": plans[0]["type"], "kinds": sorted({p["type"] for p in plans}),
                "latest": max((p["received"] or "") for p in plans) or None,
            },
        }
        lead["sig"], lead["sigd"] = signals(lead, today)
        prov = {}
        for p in plans:
            for pr in p["prov"]:
                key = norm_name(pr["n"])
                if key not in prov:
                    prov[key] = {"n": pr["n"], "r": "Advisor" if pr["adv"] else ("Recordkeeper" if pr["rk"] else pr["roles"][0])}
            if p["admin"] and norm_name(p["admin"]) not in prov:
                prov[norm_name(p["admin"])] = {"n": p["admin"], "r": "Administrator"}
        lead["prov"] = list(prov.values())
        leads.append(lead)

    leads.sort(key=lambda l: -(l["a"]["assets"] or 0))
    received = [l["a"]["latest"] for l in leads if l["a"]["latest"]]
    meta = {
        "generated": today.isoformat(), "states": sorted({l["state"] for l in leads}), "years": C.PLAN_YEARS,
        "stateNames": {st: C.STATE_INFO.get(st, ("", st))[1] for st in C.STATES},
        "filingsThrough": max(received) if received else None, "leads": len(leads),
        "sources": {"dol": True, "registry": registries, "susb": sorted({k[0] for k in susb})},
        "demo": demo, "warnings": WARNINGS[:50], "shards": SHARDS,
    }
    write_outputs(out_dir, meta, leads, noplan)
    sc = Counter(s for l in leads for s in l["sig"])
    print(f"\nWrote {len(leads):,} leads and {len(noplan):,} no-plan companies -> {out_dir}")
    print("Signals: " + ", ".join(f"{k} {v:,}" for k, v in sc.most_common()))
    if WARNINGS:
        print(f"\n{len(WARNINGS)} column warning(s) — fields the files did not have; check config.py "
              "if any of them matter for your data.")


SHARDS = 64
LIST_KEYS = ("id", "name", "dba", "city", "state", "zip", "phone", "naics", "sig", "prov")
DETAIL_KEYS = ("addr", "state", "off", "signer", "plans", "sigd")


def strip(o):
    if isinstance(o, dict):
        return {k: strip(v) for k, v in o.items() if v is not None and v != "" and v != []}
    if isinstance(o, list):
        return [strip(v) for v in o]
    return o


def shard_of(lead_id):
    return int(lead_id[-4:]) % SHARDS


def write_outputs(out_dir, meta, leads, noplan):
    """leads.json holds what the list view filters on; detail/NN.json the rest (loaded on demand)."""
    os.makedirs(os.path.join(out_dir, "detail"), exist_ok=True)
    for old in glob.glob(os.path.join(out_dir, "detail", "*.json")):
        os.remove(old)
    industries, rows, shards = {}, [], defaultdict(dict)
    for l in leads:
        if l["naics"] and l["ind"]:
            industries[l["naics"]] = l["ind"]
        row = {k: l[k] for k in LIST_KEYS}
        row["ent"] = {k: l["ent"][k] for k in ("type", "years")} if l["ent"] else None
        row["dm"] = l["dm"]
        row["rev"] = [l["rev"]["lo"], l["rev"]["hi"]] if l["rev"] else None
        a = dict(l["a"])
        p0 = l["plans"][0]
        y0 = p0["yrs"][-1]
        a["pPartic"] = y0["partic"]
        row["a"] = a
        rows.append(strip(row))
        det = {k: l[k] for k in DETAIL_KEYS}
        det["ent"], det["rev"] = l["ent"], l["rev"]
        shards[shard_of(l["id"])][l["id"]] = strip(det)
    with open(os.path.join(out_dir, "leads.json"), "w") as fh:
        json.dump({"meta": meta, "industries": industries, "leads": rows}, fh, separators=(",", ":"))
    for n, d in shards.items():
        with open(os.path.join(out_dir, "detail", f"{n:02d}.json"), "w") as fh:
            json.dump(d, fh, separators=(",", ":"))
    with open(os.path.join(out_dir, "noplan.json"), "w") as fh:
        json.dump({"meta": meta, "rows": [strip(r) for r in noplan]}, fh, separators=(",", ":"))


# ---------------------------------------------------------------------------
# 5. Signals. Each returns facts; the app turns facts into sentences.
# ---------------------------------------------------------------------------
def signals(l, today):
    s, d = [], {}
    plans = l["plans"]
    a = l["a"]

    def add(key, **facts):
        if key not in d:
            s.append(key)
            d[key] = facts

    for p in plans:
        ys = p["yrs"]
        y = ys[-1]
        ck = p["checks"]
        if ck["terminate"] or p["final"]:
            add("terminating", plan=p["name"], assets=y["eoy"], final=p["final"], lbl=y["lbl"])
        sep = (y["partic"] or 0) - (y["active"] or 0)
        if (ck["terminate"] or p["final"]) and (y["eoy"] or 0) > 0:
            add("rollover", plan=p["name"], assets=y["eoy"], why="terminating")
        elif sep >= 5 and y["partic"] and sep / y["partic"] >= 0.2 and p["kind"] == "DC":
            add("rollover", plan=p["name"], sep=sep, partic=y["partic"], assets=y["eoy"], why="separated")
        if y["ret"] is not None and y["retPct"] is not None and y["retPct"] <= 25 and (y["boy"] or 0) >= 50000:
            add("lagging", plan=p["name"], ret=y["ret"], pct=y["retPct"], lbl=y["lbl"], kind=p["kind"])
        if y.get("feeP90") is not None and y["feePct"] is not None and y["feePct"] >= y["feeP90"] \
                and (y["fees"] or 0) >= 1000 and y["feePct"] >= 0.004:
            add("fees", plan=p["name"], fees=y["fees"], pct=y["feePct"], p90=y["feeP90"], form=p["form"],
                bucket=y["bucket"], n=y["feeN"])
        if p["large"] and p["prov"] and not any(pr["adv"] for pr in p["prov"]):
            add("noadvisor", plan=p["name"], providers=len(p["prov"]))
        lates = [yy["lbl"] for yy in ys if yy["lateDep"]]
        if lates:
            add("compliance", plan=p["name"], item="lateDep", years=lates, amt=ck["lateDepAmt"])
            if len(lates) >= 2:
                add("latedep_repeat", plan=p["name"], years=lates)
        if ck["bond"] is False and not ck["ownerOnly"]:
            add("nobond", plan=p["name"])
            add("compliance", plan=p["name"], item="nobond")
        for item in ("pii", "loansDefault", "failBenef", "loss"):
            if ck.get(item):
                add("compliance", plan=p["name"], item=item)
        if ck["opinion"] and ck["opinion"] not in ("1",):
            add("compliance", plan=p["name"], item="opinion", code=ck["opinion"])
        late_filed = [yy["lbl"] for yy in ys if yy["lateFiling"]]
        if late_filed:
            add("late_filing", plan=p["name"], years=late_filed, dfvc=ck["dfvc"])
            add("compliance", plan=p["name"], item="lateFiling", years=late_filed)
        if p["sh"] == "adp":
            add("notsh", plan=p["name"])
        if ck["broker"]:
            add("broker", plan=p["name"], amt=ck["brokerAmt"])
        elif (ck.get("schA") or 0) > 0:
            add("broker", plan=p["name"], schA=ck["schA"])
        if p["initial"] or (p["eff"] and (today - date.fromisoformat(p["eff"])).days < 3 * 365):
            add("newplan", plan=p["name"], eff=p["eff"])
        if p["eff"] and (today - date.fromisoformat(p["eff"])).days >= 15 * 365.25:
            add("mature", plan=p["name"], eff=p["eff"])
        if p["type"] in ("solo", "owner") and (y["eoy"] or 0) >= 500000:
            add("solo_large", plan=p["name"], assets=y["eoy"])
        if (y["boy"] or 0) >= 100000 and (y["pay"] or 0) >= 0.2 * y["boy"] and (y["pay"] or 0) >= 50000:
            add("payouts", plan=p["name"], pay=y["pay"], boy=y["boy"], lbl=y["lbl"])
        if y["loans"] and y["eoy"] and y["loans"] >= 0.1 * y["eoy"] and y["loans"] >= 25000:
            add("loans", plan=p["name"], loans=y["loans"], pct=y["loans"] / y["eoy"])
        bal = y["particBoy"] or y["withBal"]
        if p["kind"] == "DC" and bal and 80 <= bal <= 120 and not p["large"]:
            add("audit_threshold", plan=p["name"], n=bal)
        if p["provChanged"]:
            add("provider_change", plan=p["name"])
        if p["type"] in ("401k", "403b") and y["partic"] and y["withBal"] is not None and y["partic"] >= 10 \
                and y["withBal"] / y["partic"] < 0.6:
            add("lowpart", plan=p["name"], withBal=y["withBal"], partic=y["partic"])
        if len(ys) >= 2 and (ys[0]["active"] or 0) >= 10 and (y["active"] or 0) <= 0.8 * ys[0]["active"] \
                and ys[0]["active"] - (y["active"] or 0) >= 5:
            add("shrinking", plan=p["name"], frm=ys[0]["active"], to=y["active"])
        if p["kind"] == "DB":
            add("dbsponsor", plan=p["name"], type=p["type"], er=y["er"], assets=y["eoy"])

    # sponsor-level
    act = max(a["active"] or 0, 1)
    per = (a["contrib"] or 0) / act
    dc = [p for p in plans if p["kind"] == "DC"]
    hs_years = 0
    if dc:
        nyears = max(len(p["yrs"]) for p in dc)
        for i in range(1, nyears + 1):
            tot = sum((p["yrs"][-i]["contrib"] or 0) for p in plans if len(p["yrs"]) >= i)
            ac = max(max((p["yrs"][-i]["active"] or 0) for p in plans if len(p["yrs"]) >= i), 1)
            if tot / ac >= 25000:
                hs_years += 1
            else:
                break
    if per >= 25000 and a["contrib"]:
        add("highsaver", per=per, contrib=a["contrib"], active=a["active"])
        if hs_years >= 2:
            add("highsaver2", years=hs_years, per=per)
        if "dbsponsor" not in d and (a["active"] or 0) <= 25 and l["plans"][0]["kind"] == "DC":
            add("cb_candidate", per=per, active=a["active"])
    if a["growth"] is not None and a["growth"] >= 0.5 and (a["assets"] or 0) >= 250000:
        add("growing", growth=a["growth"], frm=a["growthFrom"], to=a["growthTo"])
    return s, d


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    here = os.path.dirname(os.path.abspath(__file__))
    ap.add_argument("--raw", default=os.path.join(here, "raw"))
    ap.add_argument("--out", default=os.path.join(here, "..", "data", "live"))
    ap.add_argument("--demo", action="store_true", help="mark output as demo data")
    ap.add_argument("--today", help="override today's date (YYYY-MM-DD)")
    ap.add_argument("--states", nargs="*", help="state abbreviations, e.g. --states PA (default: config.STATES)")
    a = ap.parse_args()
    if a.states:
        C.STATES = {s.upper() for s in a.states}
    build(a.raw, a.out, demo=a.demo, today=date.fromisoformat(a.today) if a.today else None)
