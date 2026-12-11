"""
Pipeline configuration.

Everything that depends on the exact layout of an outside data file lives here,
so a renamed column is a one-line fix. Each logical field lists candidate column
names; the first one present in the file is used. `build.py` prints every field
it could not find, so check that report after the first real run and add the
DOL's spelling here if a column moved (each DOL dataset zip ships a layout file).
"""

# ---------------------------------------------------------------------------
# Scope
# ---------------------------------------------------------------------------
STATES = {"FL", "PA"}           # sponsor states to keep (mailing or location address); override with --states

# abbreviation -> (Census FIPS code, name)
STATE_INFO = {
    "AL": ("01", "Alabama"), "AK": ("02", "Alaska"), "AZ": ("04", "Arizona"), "AR": ("05", "Arkansas"),
    "CA": ("06", "California"), "CO": ("08", "Colorado"), "CT": ("09", "Connecticut"), "DE": ("10", "Delaware"),
    "DC": ("11", "District of Columbia"), "FL": ("12", "Florida"), "GA": ("13", "Georgia"), "HI": ("15", "Hawaii"),
    "ID": ("16", "Idaho"), "IL": ("17", "Illinois"), "IN": ("18", "Indiana"), "IA": ("19", "Iowa"),
    "KS": ("20", "Kansas"), "KY": ("21", "Kentucky"), "LA": ("22", "Louisiana"), "ME": ("23", "Maine"),
    "MD": ("24", "Maryland"), "MA": ("25", "Massachusetts"), "MI": ("26", "Michigan"), "MN": ("27", "Minnesota"),
    "MS": ("28", "Mississippi"), "MO": ("29", "Missouri"), "MT": ("30", "Montana"), "NE": ("31", "Nebraska"),
    "NV": ("32", "Nevada"), "NH": ("33", "New Hampshire"), "NJ": ("34", "New Jersey"), "NM": ("35", "New Mexico"),
    "NY": ("36", "New York"), "NC": ("37", "North Carolina"), "ND": ("38", "North Dakota"), "OH": ("39", "Ohio"),
    "OK": ("40", "Oklahoma"), "OR": ("41", "Oregon"), "PA": ("42", "Pennsylvania"), "RI": ("44", "Rhode Island"),
    "SC": ("45", "South Carolina"), "SD": ("46", "South Dakota"), "TN": ("47", "Tennessee"), "TX": ("48", "Texas"),
    "UT": ("49", "Utah"), "VT": ("50", "Vermont"), "VA": ("51", "Virginia"), "WA": ("53", "Washington"),
    "WV": ("54", "West Virginia"), "WI": ("55", "Wisconsin"), "WY": ("56", "Wyoming"),
}

# Where officer / entity data comes from, per state (shown in the app and on reports).
REGISTRY_LABELS = {
    "FL": "Florida Division of Corporations (Sunbiz)",
    "PA": "Pennsylvania Department of State",
}

# Generic business-registry CSV (any state): raw/registry/<STATE>/*.csv
# Use it for Pennsylvania (a Department of State data order, a list vendor, or any
# export with these kinds of columns). Officer columns are found automatically:
# any column whose name contains NAME plus OFFICER / PRINCIPAL / CONTACT / MEMBER /
# MANAGER / OWNER / PRESIDENT, with an optional matching ...TITLE column.
REGISTRY_COLS = {
    "name": ["ENTITY NAME", "BUSINESS NAME", "COMPANY NAME", "CORPORATION NAME", "LEGAL NAME", "NAME"],
    "ein": ["EIN", "FEIN", "FEI", "FEI NUMBER", "TAX ID", "FEDERAL EIN"],
    "id": ["ENTITY NUMBER", "ENTITY ID", "FILE NUMBER", "DOCUMENT NUMBER", "BUSINESS ID", "ID"],
    "status": ["STATUS", "ENTITY STATUS"],
    "type": ["ENTITY TYPE", "BUSINESS TYPE", "TYPE"],
    "filed": ["FORMATION DATE", "DATE FORMED", "FILING DATE", "INCORPORATION DATE", "REGISTRATION DATE", "FORMED"],
    "addr": ["ADDRESS", "PRINCIPAL ADDRESS", "OFFICE ADDRESS", "ADDRESS 1", "STREET"],
    "city": ["CITY", "PRINCIPAL CITY"],
    "zip": ["ZIP", "ZIP CODE", "POSTAL CODE", "PRINCIPAL ZIP"],
}
PLAN_YEARS = [2023, 2024, 2025]  # DOL dataset years to read (raw/<year>/...)

# DOL EFAST2 bulk datasets ("FOIA files"). {y} = dataset year.
DOL_BASE = "https://askebsa.dol.gov/FOIA%20Files/{y}/Latest/"
DOL_DATASETS = {
    "main":    "F_5500_{y}_Latest.zip",
    "sf":      "F_5500_SF_{y}_Latest.zip",
    "sch_h":   "F_SCH_H_{y}_Latest.zip",
    "sch_i":   "F_SCH_I_{y}_Latest.zip",
    "sch_r":   "F_SCH_R_{y}_Latest.zip",
    "sch_c":   "F_SCH_C_PART1_ITEM2_{y}_Latest.zip",
    "sch_c_codes": "F_SCH_C_PART1_ITEM2_CODES_{y}_Latest.zip",
}

# ---------------------------------------------------------------------------
# Column maps:  logical name -> [candidate column names]
# ---------------------------------------------------------------------------
MAIN_COLS = {
    "ack": ["ACK_ID"],
    "py_begin": ["FORM_PLAN_YEAR_BEGIN_DATE"],
    "py_end": ["FORM_TAX_PRD"],
    "initial": ["INITIAL_FILING_IND"],
    "final": ["FINAL_FILING_IND"],
    "amended": ["AMENDED_IND"],
    "ext_5558": ["F5558_APPLICATION_FILED_IND"],
    "ext_auto": ["EXT_AUTOMATIC_IND"],
    "dfvc": ["DFVC_PROGRAM_IND"],
    "plan_name": ["PLAN_NAME"],
    "pn": ["SPONS_DFE_PN"],
    "eff_date": ["PLAN_EFF_DATE"],
    "sponsor": ["SPONSOR_DFE_NAME"],
    "dba": ["SPONS_DFE_DBA_NAME"],
    "addr1": ["SPONS_DFE_MAIL_US_ADDRESS1"],
    "addr2": ["SPONS_DFE_MAIL_US_ADDRESS2"],
    "city": ["SPONS_DFE_MAIL_US_CITY"],
    "state": ["SPONS_DFE_MAIL_US_STATE"],
    "zip": ["SPONS_DFE_MAIL_US_ZIP"],
    "loc_addr1": ["SPONS_DFE_LOC_US_ADDRESS1"],
    "loc_city": ["SPONS_DFE_LOC_US_CITY"],
    "loc_state": ["SPONS_DFE_LOC_US_STATE"],
    "loc_zip": ["SPONS_DFE_LOC_US_ZIP"],
    "ein": ["SPONS_DFE_EIN"],
    "phone": ["SPONS_DFE_PHONE_NUM"],
    "naics": ["BUSINESS_CODE"],
    "admin": ["ADMIN_NAME"],
    "admin_ein": ["ADMIN_EIN"],
    "admin_same": ["ADMIN_NAME_SAME_SPON_IND"],
    "partic_boy": ["TOT_PARTCP_BOY_CNT"],
    "active_boy": ["TOT_ACT_PARTCP_BOY_CNT"],
    "active_eoy": ["TOT_ACTIVE_PARTCP_CNT"],
    "partic_eoy": ["TOT_ACT_RTD_SEP_BENEF_CNT"],
    "with_bal": ["PARTCP_ACCOUNT_BAL_CNT"],
    "pension_codes": ["TYPE_PENSION_BNFT_CODE"],
    "sch_h": ["SCH_H_ATTACHED_IND"],
    "sch_i": ["SCH_I_ATTACHED_IND"],
    "sch_c": ["SCH_C_ATTACHED_IND"],
    "sch_a_cnt": ["NUM_SCH_A_ATTACHED_CNT"],
    "received": ["DATE_RECEIVED"],
    "signer": ["SPONS_SIGNED_NAME"],
    "signed_date": ["SPONS_SIGNED_DATE"],
    "admin_signer": ["ADMIN_SIGNED_NAME"],
}

SF_COLS = {
    "ack": ["ACK_ID"],
    "py_begin": ["SF_PLAN_YEAR_BEGIN_DATE"],
    "py_end": ["SF_TAX_PRD"],
    "initial": ["SF_INITIAL_FILING_IND"],
    "final": ["SF_FINAL_FILING_IND"],
    "amended": ["SF_AMENDED_IND"],
    "ext_5558": ["SF_5558_APPLICATION_FILED_IND", "SF_F5558_APPLICATION_FILED_IND"],
    "ext_auto": ["SF_EXT_AUTOMATIC_IND"],
    "dfvc": ["SF_DFVC_PROGRAM_IND"],
    "plan_name": ["SF_PLAN_NAME"],
    "pn": ["SF_PLAN_NUM"],
    "eff_date": ["SF_PLAN_EFF_DATE"],
    "sponsor": ["SF_SPONSOR_NAME"],
    "dba": ["SF_SPONSOR_DFE_DBA_NAME", "SF_SPONS_DBA_NAME"],
    "addr1": ["SF_SPONS_US_ADDRESS1"],
    "addr2": ["SF_SPONS_US_ADDRESS2"],
    "city": ["SF_SPONS_US_CITY"],
    "state": ["SF_SPONS_US_STATE"],
    "zip": ["SF_SPONS_US_ZIP"],
    "loc_addr1": ["SF_SPONS_LOC_US_ADDRESS1"],
    "loc_city": ["SF_SPONS_LOC_US_CITY"],
    "loc_state": ["SF_SPONS_LOC_US_STATE"],
    "loc_zip": ["SF_SPONS_LOC_US_ZIP"],
    "ein": ["SF_SPONS_EIN"],
    "phone": ["SF_SPONS_PHONE_NUM"],
    "naics": ["SF_BUSINESS_CODE"],
    "admin": ["SF_ADMIN_NAME"],
    "admin_ein": ["SF_ADMIN_EIN"],
    "admin_same": ["SF_ADMIN_NAME_SAME_SPON_IND"],
    "partic_boy": ["SF_TOT_PARTCP_BOY_CNT"],
    "active_boy": ["SF_TOT_ACT_PARTCP_BOY_CNT"],
    "active_eoy": ["SF_TOT_ACT_PARTCP_EOY_CNT"],
    "partic_eoy": ["SF_TOT_ACT_RTD_SEP_BENEF_CNT"],
    "with_bal": ["SF_PARTCP_ACCOUNT_BAL_CNT"],
    "pension_codes": ["SF_TYPE_PENSION_BNFT_CODE"],
    "received": ["DATE_RECEIVED", "SF_DATE_RECEIVED"],
    "signer": ["SF_SPONS_SIGNED_NAME"],
    "signed_date": ["SF_SPONS_SIGNED_DATE"],
    "admin_signer": ["SF_ADMIN_SIGNED_NAME"],
    # financials (Form 5500-SF Part III)
    "boy": ["SF_NET_ASSETS_BOY_AMT"],
    "eoy": ["SF_NET_ASSETS_EOY_AMT"],
    "contrib_er": ["SF_EMPLR_CONTRIB_INCOME_AMT"],
    "contrib_ee": ["SF_PARTICIP_CONTRIB_INCOME_AMT"],
    "contrib_oth": ["SF_OTH_CONTRIB_RCVD_AMT"],
    "income_oth": ["SF_OTHER_INCOME_AMT"],
    "income_tot": ["SF_TOT_INCOME_AMT"],
    "payouts": ["SF_TOT_DISTRIB_BNFT_AMT"],
    "deemed": ["SF_CORRECTIVE_DEEMED_DISTR_AMT"],
    "fees_admin": ["SF_ADMIN_SRVC_PROVIDERS_AMT"],
    "fees_oth": ["SF_OTH_EXPENSES_AMT"],
    "expenses_tot": ["SF_TOT_EXPENSES_AMT"],
    "transfers": ["SF_TOT_PLAN_TRANSFERS_AMT"],
    "loans_eoy": ["SF_PARTCP_LOANS_EOY_AMT"],
    # compliance questions (Part IV)
    "late_dep": ["SF_FAIL_TRANSMIT_CONTRIB_IND"],
    "late_dep_amt": ["SF_FAIL_TRANSMIT_CONTRIB_AMT"],
    "pii": ["SF_PARTY_IN_INT_NOT_RPTD_IND"],
    "bond": ["SF_PLAN_INS_FDLTY_BOND_IND"],
    "bond_amt": ["SF_PLAN_INS_FDLTY_BOND_AMT"],
    "loss": ["SF_LOSS_DISCV_DUR_YEAR_IND"],
    "broker": ["SF_BROKER_FEES_PAID_IND"],
    "broker_amt": ["SF_BROKER_FEES_PAID_AMT"],
    "fail_benef": ["SF_FAIL_PROVIDE_BENEF_DUE_IND"],
    "terminate": ["SF_PLAN_TERM_RESOL_IND", "SF_RESOL_TO_TERM_IND", "SF_PLAN_RES_TERM_IND"],
    # 401(k) nondiscrimination method (2023+ line 14)
    "k_design_sh": ["SF_401K_DESIGN_BASED_SAFE_IND"],
    "k_prior_adp": ["SF_401K_PRIOR_YEAR_ADP_IND"],
    "k_curr_adp": ["SF_401K_CURRENT_YEAR_ADP_IND"],
}

SCH_H_COLS = {
    "ack": ["ACK_ID"],
    "boy": ["NET_ASSETS_BOY_AMT"],
    "eoy": ["NET_ASSETS_EOY_AMT"],
    "contrib_er": ["EMPLR_CONTRIB_INCOME_AMT"],
    "contrib_ee": ["PARTICIPANT_CONTRIB_AMT"],
    "contrib_oth": ["OTH_CONTRIB_RCVD_AMT"],
    "income_tot": ["TOT_INCOME_AMT"],
    "payouts": ["TOT_DISTRIB_BNFT_AMT"],
    "deemed": ["DEEMED_DISTR_PARTCP_LN_AMT"],
    "fees_admin": ["TOT_ADMIN_EXPENSES_AMT"],
    "expenses_tot": ["TOT_EXPENSES_AMT"],
    "transfers": ["TOT_TRANSFERS_TO_AMT"],
    "loans_eoy": ["PARTCP_LOANS_EOY_AMT"],
    "late_dep": ["FAIL_TRANSMIT_CONTRIB_IND"],
    "late_dep_amt": ["FAIL_TRANSMIT_CONTRIB_AMT"],
    "loans_default": ["LOANS_DEFAULT_IND"],
    "pii": ["PARTY_IN_INT_NOT_RPTD_IND"],
    "bond": ["PLAN_INS_FDLTY_BOND_IND"],
    "bond_amt": ["PLAN_INS_FDLTY_BOND_AMT"],
    "loss": ["LOSS_DISCV_DUR_YEAR_IND"],
    "fail_benef": ["FAIL_PROVIDE_BENEFIT_DUE_IND"],
    "terminate": ["RES_TERM_PLAN_ADPT_IND", "PLAN_TERM_RESOL_IND"],
    "opinion": ["ACCTNT_OPINION_TYPE_CD"],
}

SCH_I_COLS = {
    "ack": ["ACK_ID"],
    "boy": ["SMALL_NET_ASSETS_BOY_AMT"],
    "eoy": ["SMALL_NET_ASSETS_EOY_AMT"],
    "contrib_er": ["SMALL_EMPLR_CONTRIB_AMT"],
    "contrib_ee": ["SMALL_PARTICIP_CONTRIB_AMT"],
    "contrib_oth": ["SMALL_OTH_CONTRIB_AMT"],
    "income_tot": ["SMALL_TOT_INCOME_AMT"],
    "payouts": ["SMALL_TOT_DISTRIB_BNFT_AMT"],
    "deemed": ["SMALL_DEEMED_DSTRB_PARTCP_LN_AMT"],
    "expenses_tot": ["SMALL_TOT_EXPENSES_AMT"],
    "fees_admin": ["SMALL_ADMIN_SRVC_PROVIDERS_AMT", "SMALL_ADMIN_EXPENSES_AMT"],
    "loans_eoy": ["SMALL_PARTCP_LOANS_EOY_AMT"],
    "late_dep": ["SMALL_FAIL_TRANSMIT_CONTRIB_IND"],
    "late_dep_amt": ["SMALL_FAIL_TRANSMIT_CONTRIB_AMT"],
    "loans_default": ["SMALL_LOANS_DEFAULT_IND"],
    "pii": ["SMALL_PARTY_IN_INT_NOT_RPTD_IND"],
    "bond": ["SMALL_PLAN_INS_FDLTY_BOND_IND"],
    "bond_amt": ["SMALL_PLAN_INS_FDLTY_BOND_AMT"],
    "loss": ["SMALL_LOSS_DISCV_DUR_YEAR_IND"],
    "fail_benef": ["SMALL_FAIL_PROVIDE_BENEF_DUE_IND"],
    "broker": ["SMALL_BROKER_FEES_PAID_IND"],
    "terminate": ["SMALL_RES_TERM_PLAN_ADPT_IND", "SMALL_PLAN_TERM_RESOL_IND"],
}

# Schedule R carries the 401(k) nondiscrimination method for full Form 5500 filers.
SCH_R_COLS = {
    "ack": ["ACK_ID"],
    "k_design_sh": ["SCH_R_401K_DESIGN_BASED_SAFE_IND", "DESIGN_BASED_SAFE_HARBOR_IND"],
    "k_prior_adp": ["SCH_R_401K_PRIOR_YEAR_ADP_IND", "PRIOR_YEAR_ADP_TEST_IND"],
    "k_curr_adp": ["SCH_R_401K_CURRENT_YEAR_ADP_IND", "CURRENT_YEAR_ADP_TEST_IND"],
}

SCH_C_COLS = {
    "ack": ["ACK_ID"],
    "row": ["ROW_ORDER"],
    "name": ["PROVIDER_OTHER_NAME", "PROVIDER_ELIGIBLE_NAME"],
    "ein": ["PROVIDER_OTHER_EIN", "PROVIDER_ELIGIBLE_EIN"],
    "comp": ["PROVIDER_OTHER_DIRECT_COMP_AMT"],
    "indirect": ["PROV_OTHER_TOT_IND_COMP_AMT"],
}
SCH_C_CODE_COLS = {
    "ack": ["ACK_ID"],
    "row": ["ROW_ORDER"],
    "code": ["SERVICE_CODE"],
}

# Schedule C service codes -> provider role (Schedule C instructions, "Service Codes").
SERVICE_ROLES = {
    "10": "Auditor", "11": "Actuary", "13": "TPA", "14": "Consultant", "16": "Consultant",
    "15": "Recordkeeper", "64": "Recordkeeper", "37": "Recordkeeper",
    "17": "Custodian", "19": "Insurer", "18": "Insurance broker",
    "20": "Trustee", "21": "Trustee", "22": "Trustee", "23": "Trustee",
    "24": "Plan administrator",
    "25": "Advisor", "26": "Advisor", "27": "Advisor", "28": "Broker",
    "31": "Legal",
}
ADVISOR_CODES = {"25", "26", "27"}
RECORDKEEPER_CODES = {"15", "64", "37"}

# Form 5500 plan characteristic codes (TYPE_PENSION_BNFT_CODE is a run of 2-char codes)
PLAN_CODE_TYPES = [
    # (code, type) — first match in this priority order decides the plan's type
    ("1C", "cb"),     # cash balance or similar
    ("2O", "esop"), ("2P", "esop"), ("2Q", "esop"), ("2I", "esop"),
    ("2L", "403b"), ("2M", "403b"),
    ("2J", "401k"),
    ("2C", "mp"), ("2B", "mp"),
    ("2E", "ps"),
    ("1A", "db"), ("1B", "db"), ("1D", "db"), ("1E", "db"), ("1G", "db"), ("1I", "db"),
]
PREAPPROVED_CODE = "3D"

# ---------------------------------------------------------------------------
# Florida Sunbiz quarterly corporate file (cordata*.txt), fixed width.
# Field widths from the Division of Corporations "Corporate Data File" layout.
# ---------------------------------------------------------------------------
SUNBIZ_FIELDS = [
    ("doc_no", 12), ("name", 192), ("status", 1), ("filing_type", 15),
    ("addr1", 42), ("addr2", 42), ("city", 28), ("state", 2), ("zip", 10), ("country", 2),
    ("mail_addr1", 42), ("mail_addr2", 42), ("mail_city", 28), ("mail_state", 2),
    ("mail_zip", 10), ("mail_country", 2),
    ("file_date", 8), ("fei", 14), ("more_officers", 1), ("last_trx", 8), ("state_country", 2),
    ("rpt_year1", 4), ("house1", 1), ("rpt_date1", 8),
    ("rpt_year2", 4), ("house2", 1), ("rpt_date2", 8),
    ("rpt_year3", 4), ("house3", 1), ("rpt_date3", 8),
    ("ra_name", 42), ("ra_type", 1), ("ra_addr", 42), ("ra_city", 28), ("ra_state", 2),
    ("ra_zip5", 5), ("ra_zip4", 4),
] + [f for i in range(1, 7) for f in (
    (f"o{i}_title", 4), (f"o{i}_type", 1), (f"o{i}_name", 42), (f"o{i}_addr", 42),
    (f"o{i}_city", 28), (f"o{i}_state", 2), (f"o{i}_zip5", 5), (f"o{i}_zip4", 4))]

# Officer names in the file are "LAST FIRST MIDDLE" (person rows); set False if not.
SUNBIZ_NAME_LAST_FIRST = True

SUNBIZ_FILING_TYPES = {
    "DOMP": "Corporation", "FORP": "Foreign corporation", "DOMNP": "Nonprofit",
    "FORNP": "Foreign nonprofit", "FLAL": "LLC", "FORL": "Foreign LLC",
    "DOMLP": "Limited partnership", "FORLP": "Foreign LP", "TRUST": "Trust",
    "NPREG": "Nonprofit", "AGENT": "Agent",
}

OFFICER_TITLES = {
    "CEO": "Chief Executive Officer", "P": "President", "PRES": "President",
    "CHAI": "Chairman", "COO": "Chief Operating Officer", "CFO": "Chief Financial Officer",
    "VP": "Vice President", "EVP": "Executive Vice President", "SVP": "Senior Vice President",
    "S": "Secretary", "T": "Treasurer", "D": "Director", "DIR": "Director",
    "MGR": "Manager", "MGRM": "Managing Member", "AMBR": "Authorized Member",
    "MBR": "Member", "AP": "Authorized Person", "PT": "President / Treasurer",
    "PS": "President / Secretary", "PST": "President / Secretary / Treasurer",
    "PD": "President / Director", "PTD": "President / Treasurer / Director",
    "PSTD": "President / Secretary / Treasurer / Director", "OWNE": "Owner",
}
# Lower rank = better decision-maker
OFFICER_RANK = ["CEO", "PRES", "P", "PT", "PS", "PST", "PD", "PTD", "PSTD", "OWNE", "MGRM",
                "MGR", "AMBR", "CHAI", "COO", "CFO", "MBR", "AP", "EVP", "SVP", "VP", "T", "S", "D", "DIR"]

# "No plan yet" list: active Sunbiz companies with no pension filing.
NOPLAN_MIN_YEARS = 3
NOPLAN_TYPES = {"DOMP", "FORP", "FLAL", "FORL"}
NOPLAN_MAX = 25000
NOPLAN_REQUIRE_FEI = True   # an FEI/EIN on file suggests an employer

# ---------------------------------------------------------------------------
# Census Statistics of U.S. Businesses (SUSB) state x NAICS x enterprise size.
# Loader accepts the CSV/TXT export; columns are matched case-insensitively.
# ---------------------------------------------------------------------------
SUSB_COLS = {
    "state": ["STATE", "STATEDSCR"],
    "naics": ["NAICS"],
    "naics_desc": ["NAICSDSCR", "NAICS DESCRIPTION"],
    "size": ["ENTRSIZE", "ENTERPRISE SIZE"],
    "firms": ["FIRM", "FIRMS"],
    "empl": ["EMPL_N", "EMPL", "EMPLOYMENT"],
    "rcpt": ["RCPT_N", "RCPT", "RECEIPTS ($1,000)", "RECEIPTS"],   # thousands of dollars
}
SUSB_RCPT_IN_THOUSANDS = True
# ENTRSIZE code -> (min employees, max employees, label)
SUSB_SIZES = {
    "1": (0, 10**9, "all sizes"),
    "2": (0, 4, "fewer than 5 employees"),
    "3": (5, 9, "5 to 9 employees"),
    "4": (10, 19, "10 to 19 employees"),
    "6": (20, 99, "20 to 99 employees"),
    "7": (100, 499, "100 to 499 employees"),
    "9": (500, 10**9, "500+ employees"),
}

# Two-digit NAICS sector names (fallback when no SUSB description).
NAICS_SECTORS = {
    "11": "Agriculture, forestry, fishing", "21": "Mining, oil & gas", "22": "Utilities",
    "23": "Construction", "31": "Manufacturing", "32": "Manufacturing", "33": "Manufacturing",
    "42": "Wholesale trade", "44": "Retail trade", "45": "Retail trade",
    "48": "Transportation & warehousing", "49": "Transportation & warehousing",
    "51": "Information", "52": "Finance & insurance", "53": "Real estate & leasing",
    "54": "Professional, scientific & technical services", "55": "Management of companies",
    "56": "Administrative & support services", "61": "Educational services",
    "62": "Health care & social assistance", "71": "Arts, entertainment & recreation",
    "72": "Accommodation & food services", "81": "Other services", "92": "Public administration",
}
