"""Export validated current interaction/main-effect coding to the static browser.

Usage: python3 refresh_data.py [--analysis /path/to/moderation_analysis]
"""

from __future__ import annotations
import argparse
import copy
import hashlib
import json
from pathlib import Path
import sys


def load(path):
    return json.loads(path.read_text(encoding="utf-8"))


def record_index(data):
    records = data["records"]
    index = {(r["participant_id"], r["task"]): r for r in records}
    if len(index) != len(records):
        raise ValueError("Duplicate contributor/task records")
    return index


def main():
    folder = Path(__file__).resolve().parent
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--analysis",
        type=Path,
        default=folder.parent
        / "human-ai-theory-building/survey-analysis/textual_analysis/moderation_analysis",
    )
    parser.add_argument("--main-post", type=Path)
    parser.add_argument("--output", type=Path, default=folder / "data.json")
    args = parser.parse_args()
    root = args.analysis.resolve()
    sys.path.insert(0, str(root / "code"))
    from coding_schema import validate_mechanism
    from main_effect_schema import validate_coding
    import code_main_effect_post_ML as post
    import code_main_effect_pre_ML as pre

    paths = {
        "interaction": {
            phase: root
            / f"outputs/mechanism_analysis/moderation_coding_{phase}_ML_v2.json"
            for phase in ("pre", "post")
        },
        "main": {"pre": root / "outputs/main_effect_analysis/main_effect_pre_ML.json"},
    }
    base = load(paths["interaction"]["pre"])
    baseline = record_index(base)
    if not baseline or set(r["task"] for r in baseline.values()) != {
        "racial_inequality",
        "gender_inequality",
    }:
        raise ValueError("Missing baseline tasks")
    for pid in {k[0] for k in baseline}:
        if {task for person, task in baseline if person == pid} != {
            "racial_inequality",
            "gender_inequality",
        }:
            raise ValueError(f"Incomplete baseline tasks for {pid}")
    candidates = (
        [args.main_post]
        if args.main_post
        else [
            root / "outputs/main_effect_analysis/main_effect_post_ML.json",
            root.parent
            / "moderation_analysis_new/outputs/main_effect_analysis/main_effect_post_ML.json",
        ]
    )
    available = [(p, load(p)) for p in candidates if p and p.is_file()]
    complete = [(p, d) for p, d in available if set(record_index(d)) == set(baseline)]
    if not complete:
        raise ValueError("No complete main-effect post file; use --main-post")
    chosen, data = complete[0]
    full = record_index(data)
    for p, d in available:
        # Never silently replace conflicting or unexpected records with a larger file.
        for key, record in record_index(d).items():
            if key not in full or record != full[key]:
                raise ValueError(
                    f"Conflicting post data: {p}; choose explicitly with --main-post"
                )
    paths["main"]["post"] = chosen
    pre_jobs = {
        (j["participant_id"], j["task"]): j
        for j in pre.build_jobs(pre.load_rows(), pre.PROMPT_PATH.read_text())
    }
    post_jobs = {
        (j["participant_id"], j["task"]): j
        for j in post.build_jobs(pre.load_rows(), post.PROMPT_PATH.read_text())
    }
    payload = {"browser_schema": "mechanism_browser_v2", "datasets": {}}
    for kind, phases in paths.items():
        payload["datasets"][kind] = {}
        for phase, path in phases.items():
            raw = load(path)
            index = record_index(raw)
            if set(index) != set(baseline):
                raise ValueError(f"Incomplete or unexpected records: {path}")
            records = []
            for key, r in index.items():
                if str(r["group_code"]) != str(baseline[key]["group_code"]):
                    raise ValueError(f"Group mismatch: {key}")
                coding = copy.deepcopy(r["coding"])
                if kind == "main":
                    job = (pre_jobs if phase == "pre" else post_jobs)[key]
                    validate_coding(coding, job["predictors"], r["theory_text"])
                    if r["theory_text"] != job["theory_text"]:
                        raise ValueError(f"Theory source mismatch: {key}")
                    if (
                        phase == "post"
                        and r["predictor_sources"] != job["predictor_sources"]
                    ):
                        raise ValueError(f"Main predictor source mismatch: {key}")
                else:
                    pairs = coding["pairs"]
                    if len(pairs) != (3 if phase == "pre" else 6):
                        raise ValueError(f"Wrong pair count: {key}")
                    seen = {}
                    for pair in pairs:
                        validate_mechanism(pair)
                        feature_key = tuple(sorted(pair["features"]))
                        mechanism = {
                            f: pair[f]
                            for f in (
                                "discussed",
                                "causal_reconstruction",
                                "curvature",
                                "interaction_based",
                                "other_mechanism",
                                "no_mechanism_reason",
                                "mechanism_implied_sign",
                            )
                        }
                        if feature_key in seen and seen[feature_key] != mechanism:
                            raise ValueError(
                                f"Duplicate pair has inconsistent mechanism: {key} {feature_key}"
                            )
                        seen[feature_key] = mechanism
                slim = {
                    f: r[f]
                    for f in (
                        "participant_id",
                        "group_code",
                        "task",
                        "research_domain",
                        "theory_text",
                    )
                }
                slim["coding"] = coding
                for f in (
                    "predictor_sources",
                    "refinement_status",
                    "refinement_uncertainty_note",
                ):
                    if f in r:
                        slim[f] = r[f]
                records.append(slim)
            payload["datasets"][kind][phase] = {
                **{
                    f: raw.get(f)
                    for f in ("model", "reasoning_effort", "coding_schema")
                },
                "source_file": path.name,
                "source_sha256": hashlib.sha256(path.read_bytes()).hexdigest(),
                "records": records,
            }
            print(f"{kind} {phase}: {len(records)} theories from {path}")
    args.output.write_text(
        json.dumps(payload, ensure_ascii=False, separators=(",", ":")) + "\n",
        encoding="utf-8",
    )
    print(f"Wrote {args.output} ({args.output.stat().st_size:,} bytes)")


if __name__ == "__main__":
    main()
