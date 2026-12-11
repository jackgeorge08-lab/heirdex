#!/usr/bin/env python3
"""
Download the DOL Form 5500 bulk datasets into raw/<year>/.

    python3 fetch_dol.py                    # years from config.PLAN_YEARS
    python3 fetch_dol.py --years 2024 2025  # specific years
    python3 fetch_dol.py --force            # re-download (the DOL refreshes "Latest" files often)

Files come from the DOL EFAST2 "FOIA" datasets page:
  https://www.dol.gov/agencies/ebsa/about-ebsa/our-activities/public-disclosure/foia/form-5500-datasets
Each zip holds one CSV plus a layout file. Full-year files are large (the main
5500-SF file is several hundred MB unzipped); build.py streams them.
"""
import argparse, os, sys, time, urllib.request

import config as C

HERE = os.path.dirname(os.path.abspath(__file__))


def fetch(url, dest, force=False):
    if os.path.exists(dest) and not force:
        print(f"  have {os.path.basename(dest)}")
        return True
    tmp = dest + ".part"
    for attempt in range(4):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "prospect-finder-pipeline/1.0"})
            with urllib.request.urlopen(req, timeout=120) as r, open(tmp, "wb") as fh:
                total = int(r.headers.get("Content-Length") or 0)
                got = 0
                while True:
                    chunk = r.read(1 << 20)
                    if not chunk:
                        break
                    fh.write(chunk)
                    got += len(chunk)
                    if total:
                        print(f"\r  {os.path.basename(dest)}: {got / 1e6:,.0f} / {total / 1e6:,.0f} MB", end="", flush=True)
            os.replace(tmp, dest)
            print(f"\r  got {os.path.basename(dest)} ({got / 1e6:,.1f} MB)" + " " * 20)
            return True
        except Exception as e:  # noqa: BLE001 — report and retry any network error
            wait = 2 ** (attempt + 1)
            print(f"\n  ! {os.path.basename(dest)}: {e} — retrying in {wait}s", file=sys.stderr)
            time.sleep(wait)
    if os.path.exists(tmp):
        os.remove(tmp)
    print(f"  ! gave up on {url}", file=sys.stderr)
    return False


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--years", nargs="*", type=int, default=C.PLAN_YEARS)
    ap.add_argument("--raw", default=os.path.join(HERE, "raw"))
    ap.add_argument("--force", action="store_true")
    ap.add_argument("--only", nargs="*", choices=list(C.DOL_DATASETS), help="subset of datasets")
    a = ap.parse_args()
    ok = True
    for y in a.years:
        os.makedirs(os.path.join(a.raw, str(y)), exist_ok=True)
        print(f"{y}:")
        for key, pat in C.DOL_DATASETS.items():
            if a.only and key not in a.only:
                continue
            name = pat.format(y=y)
            ok &= fetch(C.DOL_BASE.format(y=y) + name, os.path.join(a.raw, str(y), name), a.force)
    print("\nNext: add Sunbiz and Census files (see README.md), then run  python3 build.py")
    sys.exit(0 if ok else 1)


if __name__ == "__main__":
    main()
