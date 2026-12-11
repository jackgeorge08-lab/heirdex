#!/usr/bin/env python3
"""
Generate a FICTIONAL demo dataset in the raw DOL / Sunbiz / Census formats, then
run build.py on it. Every company, person and provider name is made up and every
phone number is in the reserved 555-01xx range. Used to show the app working and
to test the pipeline end to end without downloading the real files.

    python3 make_demo.py            # writes demo_raw/ and ../data/demo-*.json
"""
import csv, os, random, shutil
from datetime import date, timedelta

import config as C
import build

R = random.Random(5500)
HERE = os.path.dirname(os.path.abspath(__file__))
RAW = os.path.join(HERE, "demo_raw")
TODAY = date(2026, 12, 11)
N_SPONSORS = 2200
N_NOPLAN = 700
PA_SHARE = 0.45

WORDS = ["Coastal", "Gulf Breeze", "Palmetto", "Sawgrass", "Bayshore", "Cypress", "Manatee", "Tidewater",
         "Seagrape", "Mangrove", "Pelican", "Heron", "Osprey", "Sunfield", "Brightwater", "Keystone",
         "Harborview", "Sandpiper", "Banyan", "Live Oak", "Coquina", "Indigo", "Sabal", "Magnolia",
         "Riverbend", "Lakeside", "Silver Palm", "Anchor", "Compass", "Seabreeze", "Suncoast", "Emerald",
         "Twin Lakes", "Cedar Key", "Lighthouse", "Bluewater", "Driftwood", "Sea Oat", "Orange Grove",
         "Spanish Moss", "Sun Ray", "Everglade", "Turtle Bay", "Saltmarsh", "Peninsula", "Horizon",
         "Waterline", "Northstar", "Granite Bay", "Tamarind", "Kingfisher", "Ibis", "Marlin", "Tarpon",
         "Caloosa", "Wekiva", "Ocklawaha", "Hillsborough", "Matanzas", "Ponce", "Alafia", "Myakka"]
FIRST = ["James", "Maria", "Robert", "Linda", "Michael", "Patricia", "David", "Jennifer", "William",
         "Elizabeth", "Carlos", "Susan", "Richard", "Jessica", "Joseph", "Sarah", "Thomas", "Karen",
         "Daniel", "Nancy", "Anthony", "Lisa", "Mark", "Angela", "Steven", "Ana", "Paul", "Monica",
         "Andrew", "Rachel", "Kevin", "Teresa", "Brian", "Denise", "Luis", "Gloria", "Eric", "Diane",
         "Jorge", "Heather", "Raj", "Priya", "Wei", "Mei", "Samuel", "Yolanda", "Victor", "Renee"]
LAST = ["Alvarez", "Brennan", "Castillo", "Dempsey", "Ellison", "Fairbanks", "Gallagher", "Hartwell",
        "Iverson", "Jablonski", "Kowalczyk", "Lindqvist", "Marchetti", "Nakamura", "Okafor", "Pemberton",
        "Quintero", "Rasmussen", "Sorensen", "Thibodeaux", "Underwood", "Valdivia", "Whitcomb", "Yarbrough",
        "Zielinski", "Abernathy", "Blackwood", "Calloway", "Delacroix", "Esposito", "Fitzwater",
        "Grimaldi", "Holloway", "Ingersoll", "Jessup", "Kingsley", "Lockhart", "Montoya", "Northcutt",
        "Ostrowski", "Pacheco", "Ravenscroft", "Stroud", "Talbot", "Vanterpool", "Wexler", "Achebe",
        "Bustamante", "Cartwright", "Dunleavy"]
CITIES = [("Miami", "331"), ("Tampa", "336"), ("Orlando", "328"), ("Jacksonville", "322"),
          ("Fort Lauderdale", "333"), ("St. Petersburg", "337"), ("Sarasota", "342"), ("Naples", "341"),
          ("Boca Raton", "334"), ("Clearwater", "337"), ("Gainesville", "326"), ("Tallahassee", "323"),
          ("Lakeland", "338"), ("Fort Myers", "339"), ("Pensacola", "325"), ("Melbourne", "329"),
          ("West Palm Beach", "334"), ("Ocala", "344"), ("Bradenton", "342"), ("Kissimmee", "347"),
          ("Daytona Beach", "321"), ("Port St. Lucie", "349"), ("Winter Park", "327"), ("Doral", "331")]
PA_CITIES = [("Philadelphia", "191"), ("Pittsburgh", "152"), ("Allentown", "181"), ("Harrisburg", "171"),
             ("Lancaster", "176"), ("Erie", "165"), ("Reading", "196"), ("Scranton", "185"),
             ("King of Prussia", "194"), ("State College", "168"), ("Bethlehem", "180"), ("York", "174"),
             ("Wilkes-Barre", "187"), ("West Chester", "193"), ("Media", "190"), ("Cranberry Township", "160")]
PA_AREA = {"Philadelphia": "215", "Pittsburgh": "412", "Allentown": "610", "Harrisburg": "717", "Lancaster": "717",
           "Erie": "814", "Reading": "610", "Scranton": "570", "King of Prussia": "610", "State College": "814",
           "Bethlehem": "610", "York": "717", "Wilkes-Barre": "570", "West Chester": "484", "Media": "484",
           "Cranberry Township": "724"}
PA_WORDS = ["Keystone", "Allegheny", "Susquehanna", "Liberty Bell", "Brandywine", "Conestoga", "Lehigh Valley",
            "Poconos", "Three Rivers", "Monongahela", "Schuylkill", "Laurel Ridge", "Penn Valley", "Delaware Valley",
            "Juniata", "Nittany", "Blue Mountain", "Main Line", "Steel City", "Wyomissing", "Valley Forge",
            "Chestnut Hill", "Lackawanna", "Ohiopyle", "Cumberland", "Bucks County", "Tuscarora", "Penn Square"]
AREA = {"Miami": "305", "Doral": "305", "Tampa": "813", "Clearwater": "727", "St. Petersburg": "727",
        "Orlando": "407", "Winter Park": "407", "Kissimmee": "407", "Jacksonville": "904",
        "Fort Lauderdale": "954", "Sarasota": "941", "Bradenton": "941", "Naples": "239", "Fort Myers": "239",
        "Boca Raton": "561", "West Palm Beach": "561", "Gainesville": "352", "Ocala": "352",
        "Tallahassee": "850", "Pensacola": "850", "Lakeland": "863", "Melbourne": "321",
        "Daytona Beach": "386", "Port St. Lucie": "772"}
STREETS = ["Palm Ave", "Bay St", "Ocean Blvd", "Main St", "Gulf Dr", "Magnolia Ln", "Cypress Way",
           "Harbor Blvd", "Orange Ave", "Seminole Rd", "Lake Shore Dr", "Commerce Pkwy", "Corporate Center Dr"]

# industry: (naics, name patterns, receipts per employee (all sizes), weight, avg balance, pay level)
INDUSTRIES = [
    ("621210", ["{w} Dental Group, P.A.", "{w} Family Dentistry, P.A.", "{l} Dental Arts, P.A."], 165e3, 9, 1.3, 1.2),
    ("621111", ["{w} Medical Associates, P.A.", "{w} Orthopedic Center, P.A.", "{l} Internal Medicine, P.A."], 240e3, 9, 1.6, 1.5),
    ("621320", ["{w} Eye Associates, P.A.", "{l} Vision Center, P.A."], 150e3, 3, 1.1, 1.1),
    ("541110", ["{l} & {l2}, P.A.", "{l} Law Group, PLLC", "{w} Legal Partners, P.A."], 230e3, 8, 1.7, 1.6),
    ("541211", ["{l} & Company, CPAs, P.A.", "{l} {l2} CPA Group, LLC"], 150e3, 6, 1.4, 1.3),
    ("236220", ["{w} Builders, INC.", "{w} Construction Group, LLC"], 520e3, 8, 1.0, 1.0),
    ("238220", ["{w} Air & Plumbing, LLC", "{w} Mechanical, INC."], 210e3, 7, 0.7, 0.8),
    ("424210", ["{w} Pharmaceutical Supply, INC.", "{w} Distributors, INC."], 2.9e6, 3, 1.2, 1.2),
    ("722511", ["{w} Grill, LLC", "{w} Hospitality Group, INC."], 62e3, 7, 0.3, 0.4),
    ("531210", ["{w} Realty Group, INC.", "{w} Properties, LLC"], 210e3, 5, 1.1, 1.2),
    ("541330", ["{w} Engineering, INC.", "{l} {l2} Engineers, INC."], 185e3, 6, 1.3, 1.3),
    ("541511", ["{w} Software, LLC", "{w} Digital Systems, INC."], 260e3, 5, 1.2, 1.4),
    ("332710", ["{w} Precision Machining, INC.", "{w} Manufacturing Co."], 280e3, 5, 0.9, 0.9),
    ("524210", ["{w} Insurance Agency, INC.", "{l} Insurance Group, LLC"], 195e3, 5, 1.0, 1.1),
    ("441110", ["{w} Motors, INC.", "{w} Auto Group, LLC"], 900e3, 3, 0.8, 0.9),
    ("484121", ["{w} Logistics, INC.", "{w} Freight Lines, LLC"], 210e3, 4, 0.6, 0.8),
    ("561730", ["{w} Landscape Services, INC.", "{w} Lawn & Garden, LLC"], 90e3, 4, 0.4, 0.5),
    ("561320", ["{w} Staffing Solutions, INC."], 48e3, 3, 0.4, 0.5),
    ("523900", ["{w} Capital Advisors, LLC", "{w} Investment Partners, INC."], 600e3, 3, 2.0, 1.8),
    ("813110", ["{w} Community Church, INC.", "{w} Christian Academy, INC."], 70e3, 2, 0.6, 0.6),
]
RKS = ["Atlas Retirement Services", "Meridian Plan Administration", "Bluewater Recordkeeping",
       "Lantern Benefit Services", "Fairwind Retirement Solutions", "Coastline Plan Services",
       "Keystone Retirement Partners", "Saltwater Benefits Group"]
ADVISORS = ["Summit Ridge Wealth Partners", "Keel Advisory Group", "Lodestar Fiduciary Advisors",
            "Bright Harbor Investment Counsel", "Trellis Retirement Advisors", "North Fork Capital Advisors",
            "Wayfinder Financial Group", "Palisade Plan Consulting"]
TPAS = ["Gulfstream Pension Consultants", "Sunline TPA Services", "Bayside Actuarial Group",
        "Pinecrest Pension Administrators", "Tidal Plan Administration"]
TRUSTEES = ["Harbor Trust Company", "Granite State Trust Co"]


def ein():
    return f"{R.choice(['59', '65', '20', '46', '81', '83'])}{R.randint(1000000, 9999999)}"


def phone(city):
    return f"{AREA.get(city) or PA_AREA.get(city, '305')}5550{R.randint(100, 199)}"


def person():
    return R.choice(FIRST), R.choice("ABCDEFGHJKLMNPRSTW"), R.choice(LAST)


def lognorm(mu, sigma):
    return R.lognormvariate(mu, sigma)


def make_sponsors():
    used, sponsors = set(), []
    weights = [i[3] for i in INDUSTRIES]
    while len(sponsors) < N_SPONSORS:
        ind = R.choices(INDUSTRIES, weights)[0]
        st = "PA" if R.random() < PA_SHARE else "FL"
        name = R.choice(ind[1]).format(w=R.choice(PA_WORDS if st == "PA" else WORDS), l=R.choice(LAST), l2=R.choice(LAST))
        if st == "PA":
            name = name.replace("P.A.", "P.C.")
        if name.upper() in used:
            continue
        used.add(name.upper())
        city, zp = R.choice(PA_CITIES if st == "PA" else CITIES)
        f, m, l = person()
        sponsors.append({
            "state": st, "ein": ein(), "name": name.upper() if R.random() < 0.55 else name, "ind": ind, "city": city,
            "zip": zp + f"{R.randint(1, 99):02d}", "addr": f"{R.randint(100, 9999)} {R.choice(STREETS)}".upper(),
            "phone": phone(city) if R.random() < 0.985 else "", "owner": (f, m, l),
            "founded": TODAY - timedelta(days=int(365 * R.choice([R.uniform(2, 8), R.uniform(8, 25), R.uniform(25, 45)]))),
        })
    return sponsors


def plan_specs(s):
    """Decide a sponsor's plans."""
    ind = s["ind"]
    r = R.random()
    size = int(max(1, lognorm(2.7, 1.25)))
    if r < 0.14:
        size = R.choice([1, 1, 2, 2])
    size = min(size, 4000)
    plans = []
    nonprofit = ind[0] == "813110"
    primary = "403b" if nonprofit and R.random() < 0.7 else ("401k" if R.random() < 0.9 else R.choice(["ps", "mp"]))
    plans.append({"pn": "001", "type": primary, "size": size})
    if not nonprofit and R.random() < (0.22 if ind[5] > 1.25 else 0.07) and size <= 60:
        plans.append({"pn": "002", "type": "cb" if R.random() < 0.75 else "db", "size": max(1, int(size * R.uniform(0.6, 1)))})
    if size > 300 and R.random() < 0.25:
        plans.append({"pn": f"00{len(plans) + 1}", "type": R.choice(["esop", "db", "ps"]), "size": int(size * R.uniform(0.5, 1))})
    return plans


CODES = {"401k": "2E2F2G2J2K2T3D", "ps": "2E2G3D", "mp": "2C2G", "cb": "1A1C3D", "db": "1A1B3D",
         "403b": "2L2M2F2G", "esop": "2O2P"}


def gen():
    if os.path.exists(RAW):
        shutil.rmtree(RAW)
    rows = {y: {"main": [], "sf": [], "sch_h": [], "sch_i": [], "sch_r": [], "sch_c": [], "sch_c_codes": []}
            for y in C.PLAN_YEARS}
    sponsors = make_sponsors()
    ack_n = [0]

    def ack():
        ack_n[0] += 1
        return f"2024{ack_n[0]:011d}NAL{ack_n[0] % 9999:04d}001"

    for s in sponsors:
        ind = s["ind"]
        fy_month = 1 if R.random() < 0.88 else R.choice([4, 7, 10])
        rk = R.choice(RKS)
        advisor = R.choice(ADVISORS) if R.random() < 0.7 else None
        tpa = R.choice(TPAS) if R.random() < 0.45 else None
        quirks = {
            "late": R.random() < 0.06, "late_repeat": R.random() < 0.4, "nobond": R.random() < 0.05,
            "pii": R.random() < 0.01, "terminate": R.random() < 0.025, "broker": R.random() < 0.1,
            "late_filing": R.random() < 0.035, "highsaver": R.random() < (0.2 * ind[5]),
            "lagging": R.random() < 0.18, "highfee": R.random() < 0.12, "growth": R.random() < 0.12,
            "shrink": R.random() < 0.06, "payout": R.random() < 0.07, "loans": R.random() < 0.06,
            "lowpart": R.random() < 0.15, "switch": R.random() < 0.06, "adp": R.random() < 0.45,
        }
        signer = s["owner"]
        for p in plan_specs(s):
            typ = p["type"]
            kind = "DB" if typ in ("cb", "db") else "DC"
            eff_year = max(s["founded"].year + R.randint(0, 6), 1975)
            if R.random() < 0.06:
                eff_year = R.choice([2023, 2024])
            eff_year = min(eff_year, 2024)
            eff = date(eff_year, fy_month, 1)
            active = p["size"]
            avg_bal = 55000 * ind[4] * R.uniform(0.4, 1.8) * (3 if active <= 2 else 1)
            boy = 0 if eff_year >= 2023 else active * avg_bal * min(1, (2023 - eff_year + 1) / 8)
            if kind == "DB":
                boy *= 1.4
            per_contrib = (R.uniform(26000, 70000) if quirks["highsaver"] and active <= 30
                           else 5200 * ind[5] * R.uniform(0.5, 1.6))
            if kind == "DB":
                per_contrib = R.uniform(30000, 140000) if active <= 10 else R.uniform(4000, 12000)
            fee_rate = (0.004 + 0.012 / (1 + boy / 2e6)) * R.uniform(0.6, 1.3)
            if quirks["highfee"]:
                fee_rate *= R.uniform(1.8, 2.6)
            terminate_year = R.choice(C.PLAN_YEARS) if quirks["terminate"] else None
            prev_rk = rk
            for yi, y in enumerate(C.PLAN_YEARS):
                if y < eff_year:
                    continue
                begin = date(y, fy_month, 1)
                end = date(y + (1 if fy_month > 1 else 0), (fy_month - 2) % 12 + 1, 1)
                end = (date(end.year + (end.month // 12), end.month % 12 + 1, 1) - timedelta(days=1)) if fy_month > 1 else date(y, 12, 31)
                if end > TODAY - timedelta(days=60):
                    continue
                act_boy = active
                if quirks["growth"]:
                    active = int(active * R.uniform(1.15, 1.45)) + 1
                elif quirks["shrink"] and active >= 10:
                    active = int(active * R.uniform(0.65, 0.8))
                else:
                    active = max(1, int(active * R.uniform(0.94, 1.08)))
                if p["size"] <= 2:
                    active = p["size"]
                sep = 0 if active <= 2 else int(active * R.uniform(0.08, 0.45))
                partic = active + sep
                with_bal = int(partic * (R.uniform(0.35, 0.58) if quirks["lowpart"] and typ in ("401k", "403b") else R.uniform(0.75, 1.0)))
                with_bal = max(with_bal, 1) if active <= 2 else with_bal
                contrib = active * per_contrib * R.uniform(0.85, 1.15)
                er = contrib if kind == "DB" or typ in ("ps", "mp", "cb", "esop") else contrib * R.uniform(0.25, 0.5)
                ee = contrib - er
                if typ == "solo" or (typ == "401k" and active <= 2):
                    er = contrib * R.uniform(0.3, 0.6)
                    ee = contrib - er
                market = {2023: 0.145, 2024: 0.118, 2025: 0.098}[y] + (0.01 if fy_month > 1 else 0)
                ret = market + R.gauss(0, 0.025) - (R.uniform(0.04, 0.08) if quirks["lagging"] else 0)
                if kind == "DB":
                    ret = 0.055 + R.gauss(0, 0.02)
                pay = boy * (R.uniform(0.2, 0.4) if quirks["payout"] else R.uniform(0.0, 0.07))
                if active <= 2 and kind == "DC":
                    pay = 0 if R.random() < 0.8 else pay
                fees = max(0.0, (boy + contrib / 2) * fee_rate)
                if boy < 5000:
                    fees = R.uniform(0, 1500)
                terminating = terminate_year == y
                if terminating:
                    pay += boy * R.uniform(0.0, 0.3)
                inv = ret * (boy + 0.5 * (contrib - pay - fees))
                eoy = max(0.0, boy + contrib + inv - pay - fees)
                large = partic >= 100 or p.get("force_large")
                form_sf = not large and (R.random() < 0.9)
                a = ack()
                late_dep = quirks["late"] and (yi == len(C.PLAN_YEARS) - 1 or quirks["late_repeat"]) and kind == "DC" and active > 2
                late_amt = int(contrib * R.uniform(0.005, 0.03)) if late_dep else 0
                due = date(end.year + (end.month + 7 - 1) // 12, (end.month + 7 - 1) % 12 + 1, 1) + timedelta(days=27)
                ext = R.random() < 0.55
                received = (due + timedelta(days=R.randint(1, 60)) if ext else due - timedelta(days=R.randint(5, 90)))
                if quirks["late_filing"] and y == C.PLAN_YEARS[-2]:
                    received = due + timedelta(days=R.randint(120, 300))
                    ext = False
                received = min(received, TODAY - timedelta(days=R.randint(5, 40)))
                if received <= end:
                    continue
                bond = not (quirks["nobond"] and active > 2)
                if active <= 2 and R.random() < 0.5:
                    bond = False
                loans = eoy * (R.uniform(0.1, 0.2) if quirks["loans"] else R.uniform(0, 0.03)) if kind == "DC" and active > 5 else 0
                cur_rk = R.choice(RKS) if quirks["switch"] and yi == len(C.PLAN_YEARS) - 1 else prev_rk
                admin_same = tpa is None
                ds = "ADP" if quirks["adp"] else "SH"
                s_f, s_m, s_l = signer
                common = dict(
                    ack=a, py_begin=begin.isoformat(), py_end=end.isoformat(),
                    initial="1" if y == eff_year else "", final="1" if terminating and R.random() < 0.6 else "",
                    amended="", ext_5558="1" if ext else "", ext_auto="", dfvc="1" if (quirks["late_filing"] and y == C.PLAN_YEARS[-2] and R.random() < 0.5) else "",
                    plan_name=(s["name"].upper() + {"401k": " 401(K) PLAN", "ps": " PROFIT SHARING PLAN", "mp": " MONEY PURCHASE PENSION PLAN",
                                                    "cb": " CASH BALANCE PLAN", "db": " DEFINED BENEFIT PLAN", "403b": " 403(B) PLAN",
                                                    "esop": " EMPLOYEE STOCK OWNERSHIP PLAN"}[typ]),
                    pn=p["pn"], eff_date=eff.isoformat(), sponsor=s["name"], dba="",
                    addr1=s["addr"], addr2="", city=s["city"].upper(), state=s["state"], zip=s["zip"],
                    ein=s["ein"], phone=s["phone"], naics=ind[0],
                    admin="" if admin_same else tpa.upper(), admin_ein="" if admin_same else "59" + str(abs(hash(tpa)) % 10**7).zfill(7),
                    admin_same="1" if admin_same else "",
                    partic_boy=str(act_boy + sep), active_boy=str(act_boy), active_eoy=str(active),
                    partic_eoy=str(partic), with_bal=str(with_bal), pension_codes=CODES[typ],
                    received=received.isoformat(), signer=f"{s_f} {s_m} {s_l}".upper() if R.random() < 0.5 else f"{s_f} {s_l}",
                    signed_date=(received - timedelta(days=2)).isoformat(), admin_signer="",
                )
                fin = dict(
                    boy=f"{boy:.0f}", eoy=f"{eoy:.0f}", contrib_er=f"{er:.0f}", contrib_ee=f"{ee:.0f}", contrib_oth="0",
                    income_tot=f"{contrib + inv:.0f}", payouts=f"{pay:.0f}", deemed="0",
                    loans_eoy=f"{loans:.0f}", late_dep="1" if late_dep else "2", late_dep_amt=str(late_amt) if late_dep else "",
                    pii="1" if quirks["pii"] else "2", bond="1" if bond else "2",
                    bond_amt=str(int(max(eoy * 0.1, 1000))) if bond else "", loss="2",
                    fail_benef="2", terminate="1" if terminating else "2",
                )
                if form_sf:
                    row = {C.SF_COLS[k][0]: v for k, v in common.items() if k in C.SF_COLS}
                    row.update({C.SF_COLS[k][0]: v for k, v in fin.items() if k in C.SF_COLS})
                    row[C.SF_COLS["fees_admin"][0]] = f"{fees * 0.8:.0f}"
                    row[C.SF_COLS["fees_oth"][0]] = f"{fees * 0.2:.0f}"
                    row[C.SF_COLS["expenses_tot"][0]] = f"{pay + fees:.0f}"
                    row[C.SF_COLS["broker"][0]] = "1" if quirks["broker"] else "2"
                    row[C.SF_COLS["broker_amt"][0]] = f"{fees * 0.3:.0f}" if quirks["broker"] else ""
                    if typ == "401k":
                        row[C.SF_COLS["k_design_sh"][0]] = "" if ds == "ADP" else "1"
                        row[C.SF_COLS["k_curr_adp"][0]] = "1" if ds == "ADP" else ""
                    rows[y]["sf"].append(row)
                    continue
                row = {C.MAIN_COLS[k][0]: v for k, v in common.items() if k in C.MAIN_COLS}
                row[C.MAIN_COLS["sch_h"][0]] = "1" if large else ""
                row[C.MAIN_COLS["sch_i"][0]] = "" if large else "1"
                row[C.MAIN_COLS["sch_c"][0]] = "1" if large else ""
                row[C.MAIN_COLS["sch_a_cnt"][0]] = "1" if quirks["broker"] else "0"
                rows[y]["main"].append(row)
                if large:
                    h = {C.SCH_H_COLS[k][0]: v for k, v in fin.items() if k in C.SCH_H_COLS}
                    h.update({"ACK_ID": a, C.SCH_H_COLS["fees_admin"][0]: f"{fees:.0f}",
                              C.SCH_H_COLS["expenses_tot"][0]: f"{pay + fees:.0f}",
                              C.SCH_H_COLS["loans_default"][0]: "2",
                              C.SCH_H_COLS["opinion"][0]: "1" if R.random() < 0.97 else "2"})
                    rows[y]["sch_h"].append(h)
                    provs = [(cur_rk, ["15", "64"], fees * 0.55), (R.choice(TRUSTEES), ["21"], fees * 0.08)]
                    if advisor:
                        provs.append((advisor, ["27", "26"], fees * 0.35))
                    if tpa:
                        provs.append((tpa, ["13", "11"], fees * 0.1))
                    for i, (nm, codes, comp) in enumerate(provs, 1):
                        rows[y]["sch_c"].append({"ACK_ID": a, "ROW_ORDER": str(i), "PROVIDER_OTHER_NAME": nm.upper(),
                                                 "PROVIDER_OTHER_EIN": "", "PROVIDER_OTHER_DIRECT_COMP_AMT": f"{comp:.0f}",
                                                 "PROV_OTHER_TOT_IND_COMP_AMT": ""})
                        for c in codes:
                            rows[y]["sch_c_codes"].append({"ACK_ID": a, "ROW_ORDER": str(i), "SERVICE_CODE": c})
                else:
                    i_ = {C.SCH_I_COLS[k][0]: v for k, v in fin.items() if k in C.SCH_I_COLS}
                    i_.update({"ACK_ID": a, C.SCH_I_COLS["expenses_tot"][0]: f"{pay + fees:.0f}",
                               C.SCH_I_COLS["fees_admin"][0]: f"{fees:.0f}",
                               C.SCH_I_COLS["broker"][0]: "1" if quirks["broker"] else "2"})
                    rows[y]["sch_i"].append(i_)
                if typ == "401k":
                    rows[y]["sch_r"].append({"ACK_ID": a, C.SCH_R_COLS["k_design_sh"][0]: "" if ds == "ADP" else "1",
                                             C.SCH_R_COLS["k_curr_adp"][0]: "1" if ds == "ADP" else ""})
                boy = eoy
                prev_rk = cur_rk
                if terminating:
                    break

    for y, sets in rows.items():
        os.makedirs(os.path.join(RAW, str(y)), exist_ok=True)
        for key, rs in sets.items():
            if not rs:
                continue
            fn = C.DOL_DATASETS[key].format(y=y).replace(".zip", ".csv")
            cols = sorted({k for r in rs for k in r})
            with open(os.path.join(RAW, str(y), fn), "w", newline="") as fh:
                w = csv.DictWriter(fh, cols)
                w.writeheader()
                w.writerows(rs)
    write_sunbiz([s for s in sponsors if s["state"] == "FL"])
    write_pa_registry([s for s in sponsors if s["state"] == "PA"])
    write_susb()
    print(f"Demo raw files written to {RAW}")


def fw(rec):
    out = []
    for name, width in C.SUNBIZ_FIELDS:
        out.append(str(rec.get(name, ""))[:width].ljust(width))
    return "".join(out).ljust(1440)


TITLES = ["P", "VP", "S", "T", "D", "CEO", "MGR", "AMBR", "MGRM"]


def sunbiz_rec(name, ftype, filed, fei, city, zp, addr, officers, status="A"):
    rec = {"doc_no": f"{R.choice('PLN')}{R.randint(10, 26)}{R.randint(10**7, 10**8 - 1)}", "name": name.upper(),
           "status": status, "filing_type": ftype, "addr1": addr, "city": city.upper(), "state": "FL",
           "zip": zp, "country": "US", "file_date": filed.strftime("%m%d%Y"), "fei": fei}
    for i, (title, (f, m, l)) in enumerate(officers[:6], 1):
        rec.update({f"o{i}_title": title, f"o{i}_type": "P", f"o{i}_name": f"{l} {f} {m}".upper(),
                    f"o{i}_city": city.upper(), f"o{i}_state": "FL", f"o{i}_zip5": zp})
    return fw(rec)


def write_sunbiz(sponsors):
    lines = []
    for s in sponsors:
        if R.random() < 0.12:
            continue  # not found in Sunbiz (e.g. name changed, out-of-state entity)
        llc = "LLC" in s["name"].upper() or "PLLC" in s["name"].upper()
        ftype = "FLAL" if llc else ("DOMNP" if s["ind"][0] == "813110" else "DOMP")
        titles = ["MGR", "AMBR"] if llc else (["P", "VP", "S", "T"] if R.random() < 0.6 else ["CEO", "P", "D"])
        officers = [(titles[0], s["owner"])] + [(t, person()) for t in titles[1:R.randint(1, len(titles))]]
        fei = s["ein"] if R.random() < 0.85 else ""   # some match on name only
        lines.append(sunbiz_rec(s["name"], ftype, s["founded"], fei, s["city"], s["zip"], s["addr"], officers))
    used = set()
    for _ in range(N_NOPLAN):
        ind = R.choice(INDUSTRIES)
        name = R.choice(ind[1]).format(w=R.choice(WORDS), l=R.choice(LAST), l2=R.choice(LAST))
        if name in used or ind[0] == "813110":
            continue
        used.add(name)
        city, zp = R.choice(CITIES)
        llc = "LLC" in name.upper()
        filed = TODAY - timedelta(days=int(365 * R.uniform(1, 30)))
        officers = [("MGR" if llc else "P", person())] + [(R.choice(TITLES), person()) for _ in range(R.randint(0, 3))]
        lines.append(sunbiz_rec(name, "FLAL" if llc else "DOMP", filed, ein() if R.random() < 0.85 else "",
                                city, zp + f"{R.randint(1, 99):02d}", f"{R.randint(100, 9999)} {R.choice(STREETS)}".upper(),
                                officers, status="A" if R.random() < 0.9 else "I"))
    os.makedirs(os.path.join(RAW, "sunbiz"), exist_ok=True)
    with open(os.path.join(RAW, "sunbiz", "cordata_demo.txt"), "w", encoding="latin-1") as fh:
        fh.write("\n".join(lines) + "\n")


PA_TYPES = {"llc": "Domestic Limited Liability Company", "corp": "Domestic Business Corporation",
            "np": "Domestic Nonprofit Corporation", "pc": "Domestic Professional Corporation"}


def write_pa_registry(sponsors):
    """A generic registry CSV like a Pennsylvania Department of State export (columns vary by source)."""
    head = ["Entity Name", "Entity Number", "Entity Type", "Status", "Formation Date", "EIN", "Address", "City",
            "Zip", "Officer 1 Name", "Officer 1 Title", "Officer 2 Name", "Officer 2 Title", "Officer 3 Name", "Officer 3 Title"]
    rows = []

    def rec(name, kind, filed, fei, city, zp, addr, officers, status="Active"):
        r = [name.upper(), str(R.randint(2000000, 7999999)), PA_TYPES[kind], status, filed.strftime("%m/%d/%Y"),
             (fei[:2] + "-" + fei[2:]) if fei else "", addr, city.upper(), zp]
        for title, (f, m, l) in officers[:3]:
            r += [f"{l}, {f} {m}".upper(), title]
        return r + [""] * (len(head) - len(r))

    for s in sponsors:
        if R.random() < 0.15:
            continue
        kind = "llc" if "LLC" in s["name"].upper() else ("np" if s["ind"][0] == "813110" else ("pc" if "P.C." in s["name"].upper() else "corp"))
        titles = ["Managing Member", "Member"] if kind == "llc" else ["President", "Secretary", "Treasurer"]
        offs = [(titles[0], s["owner"])] + [(t, person()) for t in titles[1:R.randint(1, len(titles))]]
        rows.append(rec(s["name"], kind, s["founded"], s["ein"] if R.random() < 0.6 else "", s["city"], s["zip"], s["addr"].title(), offs))
    used = set()
    for _ in range(N_NOPLAN // 2):
        ind = R.choice(INDUSTRIES)
        name = R.choice(ind[1]).format(w=R.choice(PA_WORDS), l=R.choice(LAST), l2=R.choice(LAST)).replace("P.A.", "P.C.")
        if name in used or ind[0] == "813110":
            continue
        used.add(name)
        city, zp = R.choice(PA_CITIES)
        kind = "llc" if "LLC" in name.upper() else "corp"
        offs = [("Managing Member" if kind == "llc" else "President", person())] + [(R.choice(["Vice President", "Secretary", "Treasurer", "Member"]), person()) for _ in range(R.randint(0, 2))]
        rows.append(rec(name, kind, TODAY - timedelta(days=int(365 * R.uniform(1, 30))), ein() if R.random() < 0.85 else "",
                        city, zp + f"{R.randint(1, 99):02d}", f"{R.randint(100, 9999)} {R.choice(STREETS)}",
                        offs, status="Active" if R.random() < 0.9 else "Inactive"))
    os.makedirs(os.path.join(RAW, "registry", "PA"), exist_ok=True)
    with open(os.path.join(RAW, "registry", "PA", "pa_entities_demo.csv"), "w", newline="") as fh:
        w = csv.writer(fh)
        w.writerow(head)
        w.writerows(rows)


NAICS_DESC = {
    "621210": "Offices of dentists", "621111": "Offices of physicians (except mental health specialists)",
    "621320": "Offices of optometrists", "541110": "Offices of lawyers",
    "541211": "Offices of certified public accountants", "236220": "Commercial and institutional building construction",
    "238220": "Plumbing, heating, and air-conditioning contractors",
    "424210": "Drugs and druggists' sundries merchant wholesalers", "722511": "Full-service restaurants",
    "531210": "Offices of real estate agents and brokers", "541330": "Engineering services",
    "541511": "Custom computer programming services", "332710": "Machine shops",
    "524210": "Insurance agencies and brokerages", "441110": "New car dealers",
    "484121": "General freight trucking, long-distance, truckload", "561730": "Landscaping services",
    "561320": "Temporary help services", "523900": "Other financial investment activities",
    "813110": "Religious organizations",
}


def write_susb():
    rows = []
    size_mult = {"2": 0.35, "3": 0.6, "4": 0.8, "6": 1.0, "7": 1.15, "9": 1.3}
    for st, (fips, sname) in (("FL", C.STATE_INFO["FL"]), ("PA", C.STATE_INFO["PA"])):
      for naics, _, rpe, *_ in INDUSTRIES:
        rpe = rpe * (1.06 if st == "PA" else 1.0)
        total_firms, total_emp, total_rcpt = 0, 0, 0
        for code, mult in size_mult.items():
            lo, hi, _lab = C.SUSB_SIZES[code]
            firms = int(R.uniform(80, 2500) / (1 + int(code) * 0.6))
            avg_emp = {"2": 1.8, "3": 6.5, "4": 13.5, "6": 42, "7": 210, "9": 1400}[code]
            emp = int(firms * avg_emp)
            rc = emp * rpe * mult * R.uniform(0.9, 1.1)
            total_firms += firms; total_emp += emp; total_rcpt += rc
            rows.append([fips, sname, naics, NAICS_DESC[naics], code, _lab, firms, emp, int(rc / 1000)])
        rows.append([fips, sname, naics, NAICS_DESC[naics], "1", "Total", total_firms, total_emp, int(total_rcpt / 1000)])
    os.makedirs(os.path.join(RAW, "susb"), exist_ok=True)
    with open(os.path.join(RAW, "susb", "susb_demo.csv"), "w", newline="") as fh:
        w = csv.writer(fh)
        w.writerow(["STATE", "STATEDSCR", "NAICS", "NAICSDSCR", "ENTRSIZE", "ENTRSIZEDSCR", "FIRM", "EMPL_N", "RCPT_N"])
        w.writerows(rows)


if __name__ == "__main__":
    gen()
    build.build(RAW, os.path.join(HERE, "..", "data", "demo"), demo=True, today=TODAY)
