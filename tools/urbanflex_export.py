"""Export a compact, public-safe summary of UrbanFlex runs for the /urbanflex/ showcase.

Reads only release products (population `release_data/`, `validation/`, `tables/` summaries and,
optionally, an Activity `release_data/`). Writes small JSON files to site/urbanflex/data/.

Publishes aggregates only (per-DA counts, composition shares, quality and validation metrics),
plus a small labelled sample of synthetic households with donor identifiers removed.
Never copies the manifest verbatim (it holds local paths) or the household/person tables.

Usage:
  python tools/urbanflex_export.py --pop-run <population run dir> --registry <ct registry csv>
         [--activity-run <activity run dir>] [--shapes <DA boundaries geojson>] [--sample 240]
"""

from __future__ import annotations

import argparse
import json
import math
from pathlib import Path

import numpy as np
import pandas as pd

OUT = Path(__file__).resolve().parent.parent / "site" / "urbanflex" / "data"

STAGE_LABELS = {
    "prepare-inputs": "Prepare inputs",
    "evaluate-inputs": "Evaluate inputs",
    "harmonize": "Harmonize",
    "assess-support": "Assess support",
    "synthesize": "Synthesize",
    "add-indicators": "Add indicators",
    "validate": "Validate",
    "summarize-results": "Summarize",
    "build-release": "Build release",
}
STATUS_CODE = {"PASS": "P", "PASS_WITH_WARNING": "W", "FAIL_FIT": "F", "FAIL_INTEGRITY": "I",
               "FAIL_SUPPORT": "S", "FAIL_UNIVERSE": "U"}

HH_SAMPLE_COLS = ["household_size", "household_type", "tenure", "dwelling_type", "period_built",
                  "bedrooms", "income_category", "core_housing_need"]
PERSON_SAMPLE_COLS = ["age_group", "gender", "family_role", "labour_force_status",
                      "education_broad", "commute_mode", "commute_duration"]


def r(x, n=4):
    if x is None or (isinstance(x, float) and math.isnan(x)):
        return None
    return round(float(x), n)


def write(name: str, obj) -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    path = OUT / name
    path.write_text(json.dumps(obj, ensure_ascii=False, separators=(",", ":")), "utf-8")
    print(f"  {name:28s} {path.stat().st_size / 1024:8.1f} KB")


def export_population(run: Path, registry: Path, n_sample: int) -> None:
    rd = run / "release_data"
    manifest = json.loads((run / "run_manifest.json").read_text("utf-8"))
    summary = manifest["canonical_summary"]

    flags = pd.read_csv(rd / "release_quality_flags.csv", dtype={"DA": str})
    reg = pd.read_csv(registry, dtype={"DA": str})
    hh = pd.read_parquet(rd / "households.parquet", columns=[
        "DA", "household_size", "tenure", "period_built", "dwelling_type", "income_category",
        "household_type", "core_housing_need"])
    hh["DA"] = hh["DA"].astype(str)

    # ---- per-DA composition (shares of synthetic households)
    g = hh.groupby("DA")
    comp = pd.DataFrame({
        "hh": g.size(),
        "pp": g["household_size"].sum(),
        "renters": g["tenure"].apply(lambda s: (s == "renter").mean()),
        "old": g["period_built"].apply(lambda s: (s == "1960_or_before").mean()),
        "alone": g["household_type"].apply(lambda s: (s == "one_person").mean()),
        "lowinc": g["income_category"].apply(lambda s: (s == "low").mean()),
        "apt": g["dwelling_type"].apply(lambda s: (s == "apartment").mean()),
        "need": g["core_housing_need"].apply(lambda s: (s == "yes").mean()),
    })
    comp["size"] = comp["pp"] / comp["hh"]

    da = (flags.set_index("DA")
          .join(reg.set_index("DA")[["CT_CODE", "DA_LATITUDE", "DA_LONGITUDE"]], how="left")
          .join(comp, how="left")
          .reset_index())
    da = da.sort_values("DA")
    das = {
        "fields": ["da", "ct", "lat", "lon", "status", "err", "converged", "hh", "pp", "size",
                   "renters", "old", "alone", "lowinc", "apt", "need", "worst"],
        "rows": [[
            row.DA, None if pd.isna(row.CT_CODE) else f"{row.CT_CODE:.2f}",
            r(row.DA_LATITUDE, 5), r(row.DA_LONGITUDE, 5),
            STATUS_CODE.get(row.release_status, "?"), r(row.max_relative_error, 3), bool(row.converged),
            int(row.hh) if not pd.isna(row.hh) else 0, int(row.pp) if not pd.isna(row.pp) else 0,
            r(row.size, 2), r(row.renters, 3), r(row.old, 3), r(row.alone, 3), r(row.lowinc, 3),
            r(row.apt, 3), r(row.need, 3),
            None if pd.isna(row.worst_attribute) else row.worst_attribute,
        ] for row in da.itertuples()],
    }
    write("das.json", das)

    # ---- validation
    marg = pd.read_csv(rd / "validation_marginal_summary.csv")
    struct = pd.read_csv(rd / "validation_structural_summary.csv")
    support = pd.read_csv(run / "tables" / "support_summary_by_attribute.csv")
    qa = pd.read_csv(rd / "qa_summary.csv")
    quality = json.loads((rd / "release_quality_summary.json").read_text("utf-8"))
    validation = {
        "marginal": [{
            "attribute": m.attribute, "das": int(m.applicable_das),
            "mean_rms_pp": r(m.mean_root_mean_square_percentage_point_error, 3),
            "max_pp": r(m.maximum_percentage_point_error, 2),
            "mean_tvd": r(m.mean_total_variation_distance, 4),
        } for m in marg.itertuples()],
        "structural": [{
            "joint": s.joint_distribution, "level": s.reference_geography,
            "geographies": int(s.scored_geography_count),
            "median_tvd": r(s.median_total_variation_distance, 4),
            "p95_tvd": r(s.p95_total_variation_distance, 4),
            "pooled_tvd": r(s.pooled_total_variation_distance, 4),
            "source": s.source,
        } for s in struct.itertuples()],
        "support": [{
            "attribute": s.attribute, "status": s.active_support_status,
            "categories": int(s.n_supported_categories), "weak": int(s.n_weak_categories),
            "unsupported": int(s.n_unsupported_positive_target_categories),
        } for s in support.itertuples()],
        "qa": [{"check": q.check, "passed": bool(q.passed), "severity": q.severity, "observed": str(q.observed)}
               for q in qa.itertuples() if q.check != "missingness_summary_available"],
        "quality": {
            "status_counts": quality["status_counts"],
            "thresholds": {k: quality["thresholds"][k] for k in ("fit_pass_max_error", "fit_warning_max_error")},
            "promotion_allowed": quality.get("promotion_allowed"),
        },
    }
    write("validation.json", validation)

    # ---- island-wide composition (synthetic)
    dist = {}
    for col in ["household_type", "tenure", "dwelling_type", "period_built", "income_category"]:
        vc = hh[col].value_counts()
        dist[col] = [{"category": k, "households": int(v)} for k, v in vc.items() if k != "unknown"]
    persons = pd.read_parquet(rd / "persons.parquet", columns=["synthetic_household_id", "DA", *PERSON_SAMPLE_COLS])
    for col in ["age_group", "commute_mode"]:
        vc = persons[col].value_counts()
        dist[col] = [{"category": k, "persons": int(v)} for k, v in vc.items()
                     if k not in ("unknown", "not_applicable")]

    # ---- overview
    stages = manifest.get("stage_runtime_seconds", {})
    overview = {
        "population_run": {
            "id": manifest["run_id"],
            "software": manifest["software"],
            "contract": manifest["output_contract"],
            "started": manifest["started_at_utc"][:10],
            "elapsed_minutes": round(manifest["elapsed_seconds"] / 60, 1),
            "method": manifest["synthesis"]["method"],
            "tolerance": manifest["synthesis"]["tolerance"],
            "max_iterations": manifest["synthesis"]["max_iterations"],
            "random_seed": manifest["random_seed"],
            "promotion_allowed": manifest.get("promotion_allowed"),
            "scope": "Island of Montréal (Census Division 2466)",
        },
        "counts": {
            "das": summary["geographies"],
            "households": summary["synthetic_households"],
            "persons": summary["synthetic_persons"],
            "converged": summary["converged_geographies"],
            "nonconverged": summary["nonconverged_geographies"],
            "donor_households_eligible": summary["eligible_household_donors_before_sampling"],
            "donor_households_used": summary["positive_integer_household_donors"],
            "donor_persons": summary["sampled_person_donor_records"],
            "effective_donors": round(summary["effective_integer_household_donors_inverse_herfindahl"]),
            "household_total_abs_error": int(flags["household_total_error"].abs().sum()),
            "person_total_abs_error": int(flags["person_total_error"].abs().sum()),
            "person_total_max_da_error": int(flags["person_total_error"].abs().max()),
        },
        "stages": [{"id": k, "label": STAGE_LABELS.get(k, k), "seconds": round(v, 1)} for k, v in stages.items()],
        "distributions": dist,
    }

    # ---- sample households (labelled synthetic; donor identifiers dropped)
    ok_das = set(flags.loc[flags.release_status.isin(["PASS", "PASS_WITH_WARNING"]), "DA"])
    full = pd.read_parquet(rd / "households.parquet", columns=["synthetic_household_id", "DA", *HH_SAMPLE_COLS])
    full["DA"] = full["DA"].astype(str)
    pick = full[full.DA.isin(ok_das)].sample(n=n_sample, random_state=7)
    members = persons[persons.synthetic_household_id.isin(pick.synthetic_household_id)]
    by_hh = {k: v for k, v in members.groupby("synthetic_household_id")}
    sample = []
    for i, row in enumerate(pick.itertuples(), 1):
        ppl = by_hh.get(row.synthetic_household_id)
        sample.append({
            "n": i, "da": row.DA,
            **{c: (int(getattr(row, c)) if c == "household_size" else getattr(row, c)) for c in HH_SAMPLE_COLS},
            "persons": [] if ppl is None else [{c: p[c] for c in PERSON_SAMPLE_COLS} for _, p in ppl.iterrows()],
        })
    write("households_sample.json", sample)
    return overview


def clock(interval_index: int, step_minutes: int) -> int:
    """Activity intervals start at 04:00 (TUS diary day). Return minutes after midnight."""
    return (interval_index * step_minutes + 240) % 1440


def export_activity(run: Path, overview: dict) -> None:
    rd = run / "release_data"
    m = json.loads((run / "activity_run_manifest.json").read_text("utf-8"))
    v = json.loads((rd / "activity_validation_summary.json").read_text("utf-8"))
    ov_arch = json.loads((rd / "occupant_archetype_validation.json").read_text("utf-8"))
    tus = json.loads((rd / "tus_official_table_reproduction_summary.json").read_text("utf-8"))
    days = ["weekday", "saturday", "sunday"]

    # island-wide share of residents at home (15-min), averaged over assignment draws
    c = pd.read_csv(rd / "population_home_curve.csv")
    cols = ["total_household_occupancy_fraction_lower", "total_household_occupancy_fraction_central",
            "total_household_occupancy_fraction_upper", "home_share_of_scheduled_adults"]
    cg = c.groupby(["day_type", "minute_from_0400"])[cols].mean().reset_index()
    curve = {d: [[(int(r.minute_from_0400) + 240) % 1440, r4(r[cols[0]]), r4(r[cols[1]]), r4(r[cols[2]]), r4(r[cols[3]])]
                 for _, r in cg[cg.day_type == d].sort_values("minute_from_0400").iterrows()] for d in days}

    # 18 occupant archetypes: hourly mean presence per day type
    reg = pd.read_csv(rd / "occupant_archetype_registry.csv").sort_values("households", ascending=False)
    sch = pd.read_parquet(rd / "occupant_archetype_schedules.parquet")
    archetypes = []
    for a in reg.itertuples():
        sa = sch[sch.occupant_archetype_id == a.occupant_archetype_id]
        archetypes.append({
            "id": a.occupant_archetype_id, "stratum": a.composition_stratum, "label": a.temporal_label,
            "households": int(a.households), "share": r4(a.household_share),
            "weekday_daytime": r4(a.weekday_daytime_home_share), "weekday_daily": r4(a.weekday_daily_home_share),
            "weekend_daily": r4(a.weekend_daily_home_share),
            "curves": {d: [r4(x) for x in sa[sa.day_type == d].sort_values("interval_index").occupancy_fraction_mean]
                       for d in days},
        })

    # per-DA hourly expected share of residents at home (integer percent), for the map time slider
    gp = pd.read_parquet(rd / "geography_occupancy_profiles.parquet",
                         columns=["geography_level", "geography_id", "day_type", "interval_index", "occupancy_fraction_mean"])
    gp = gp[gp.geography_level == "DA"]
    gp["hour"] = gp.interval_index.map(lambda i: clock(int(i), 60) // 60)
    da_home = {"hours": list(range(24)), "da": sorted(gp.geography_id.astype(str).unique().tolist())}
    for d in days:
        piv = gp[gp.day_type == d].pivot(index="geography_id", columns="hour", values="occupancy_fraction_mean")
        piv.index = piv.index.astype(str)
        piv = piv.reindex(da_home["da"])
        da_home[d] = [[None if pd.isna(x) else int(round(x * 100)) for x in row] for row in piv[list(range(24))].values]
    write("da_home.json", da_home)

    checks = v.get("checks", {})
    activity = {
        "run": {
            "id": m["run_id"], "started": m["started_at_utc"][:10], "quality_status": m.get("quality_status"),
            "release_status": m.get("release_status"), "tus_vintage": m.get("tus_vintage"),
            "matching_method": m.get("matching_method"), "scientific_boundaries": m.get("scientific_boundaries"),
        },
        "matching": {
            "adults": v["unique_synthetic_persons"], "person_days": v["assigned_person_days"],
            "diaries": v["unique_donor_diaries_used"], "children_or_unknown": v["ineligible_children_or_unknown_age"],
            "max_single_diary_share": r4(v["maximum_single_donor_share"]),
            "canada_fallback_share": r4(v["canada_fallback_share"]),
            "min_candidate_donors": v.get("minimum_candidate_donors"),
            "failed_checks": [k for k, ok in checks.items() if not ok],
            "passed_checks": [k for k, ok in checks.items() if ok],
        },
        "archetype_validation": {
            "archetypes": ov_arch["archetypes"], "variance_explained": r4(ov_arch["weighted_variance_explained"]),
            "seed_stability_ari": r4(ov_arch["minimum_seed_stability_ari_observed"]),
            "all_checks_passed": all(ov_arch["checks"].values()),
        },
        "tus_reproduction": {k: tus[k] for k in ("reference_table", "geography", "comparisons", "within_published_rounding",
                                                    "within_official_95_interval", "official_interval_comparisons")},
        "home_curve": {"columns": ["minute", "lower", "central", "upper", "adults"], "days": curve},
        "archetypes": archetypes,
    }
    write("activity.json", activity)
    overview["activity_run"] = activity["run"]["id"]


def export_shapes(geojson_path: Path, da_ids: set[str]) -> None:
    """DA multipolygons, coordinates rounded to ~1 m, DA id only."""
    g = json.loads(geojson_path.read_text("utf-8"))

    def rnd(c):
        return [rnd(x) for x in c] if isinstance(c[0], list) else [round(c[0], 5), round(c[1], 5)]

    feats = [{"type": "Feature", "properties": {"da": str(f["properties"]["DA"])},
              "geometry": {"type": f["geometry"]["type"], "coordinates": rnd(f["geometry"]["coordinates"])}}
             for f in g["features"] if str(f["properties"]["DA"]) in da_ids]
    write("da_shapes.geojson", {"type": "FeatureCollection", "features": feats})


def r4(x):
    return r(x, 4)


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--pop-run", type=Path, required=True)
    ap.add_argument("--registry", type=Path, required=True)
    ap.add_argument("--activity-run", type=Path)
    ap.add_argument("--shapes", type=Path, help="DA boundaries GeoJSON (montreal_island_da_boundaries.geojson)")
    ap.add_argument("--sample", type=int, default=240)
    a = ap.parse_args()
    print("Population run:", a.pop_run.name)
    ov = export_population(a.pop_run, a.registry, a.sample)
    if a.activity_run:
        print("Activity run:", a.activity_run.name)
        export_activity(a.activity_run, ov)
    if a.shapes:
        ids = {row[0] for row in json.loads((OUT / "das.json").read_text("utf-8"))["rows"]}
        export_shapes(a.shapes, ids)
    write("overview.json", ov)
