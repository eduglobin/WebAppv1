import argparse
import json
from pathlib import Path
from typing import Any, Dict, List

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd

from analyze import compute_metrics, make_plots
from eduglobin_sim import Simulator, generate, load_config

POLICIES = ["FCFS", "FAIR_PAPER", "FAIR"]


def med_ci95(vals: List[float]) -> str:
    arr = np.asarray(vals, float)
    if len(arr) == 0:
        return "0.00"
    med = float(np.median(arr))
    if len(arr) == 1:
        return f"{med:.3f}"
    se = float(np.std(arr, ddof=1) / np.sqrt(len(arr)))
    half = 1.96 * se
    return f"{med:.3f} (±{half:.3f})"


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--config", default="sim/scenario.yaml")
    ap.add_argument("--tiers", nargs="+", default=["T15", "T100", "T2000"])
    ap.add_argument("--seeds", type=int, default=10)
    ap.add_argument("--base-seed", type=int, default=7)
    ap.add_argument("--out", default="results/compare")
    args = ap.parse_args()

    out_root = Path(args.out)
    out_root.mkdir(parents=True, exist_ok=True)
    rows: List[Dict[str, Any]] = []

    for tier in args.tiers:
        for i in range(args.seeds):
            seed = args.base_seed + i
            cfg = load_config(args.config, tier=tier, seed=seed)
            schedule = generate(cfg)
            for pol in POLICIES:
                run_dir = out_root / f"{tier}_{pol}_seed{seed}"
                sim = Simulator(cfg, schedule, policy=pol)
                sim.run()
                sim.write_outputs(run_dir, schedule)
                m = compute_metrics(run_dir)
                if i == 0:
                    make_plots(run_dir, m)
                pp = m["per_persona"]
                rows.append(dict(
                    tier=tier,
                    policy=pol,
                    seed=seed,
                    jain_day=m["jain_day_mean"],
                    jain_user=m["jain_user"],
                    gini=m["gini_seat_minutes"],
                    never_served_pct=m["never_served_pct"],
                    win_exam_urgent=pp.get("EXAM_URGENT", {}).get("win_rate", 0.0) * 100.0,
                    win_chronic_noshow=pp.get("CHRONIC_NOSHOW", {}).get("win_rate", 0.0) * 100.0,
                    win_bot=pp.get("BOT", {}).get("win_rate", 0.0) * 100.0,
                    wait_p95_min=m["queue"]["wait_p95_min"],
                    utilisation_pct=m["utilisation"] * 100.0,
                ))

    df = pd.DataFrame(rows)
    df.to_csv(out_root / "compare_raw.csv", index=False)

    summary_rows = []
    for tier in args.tiers:
        for pol in POLICIES:
            sub = df[(df["tier"] == tier) & (df["policy"] == pol)]
            summary_rows.append({
                "mode": "MODEL",
                "tier": tier,
                "policy": pol,
                "seeds": len(sub),
                "Jain(day)": med_ci95(sub["jain_day"].tolist()),
                "Jain(user)": med_ci95(sub["jain_user"].tolist()),
                "Gini": med_ci95(sub["gini"].tolist()),
                "NeverServed%": med_ci95(sub["never_served_pct"].tolist()),
                "EXAM_URGENT%": med_ci95(sub["win_exam_urgent"].tolist()),
                "NOSHOW%": med_ci95(sub["win_chronic_noshow"].tolist()),
                "BOT%": med_ci95(sub["win_bot"].tolist()),
                "WaitP95(m)": med_ci95(sub["wait_p95_min"].tolist()),
                "Util%": med_ci95(sub["utilisation_pct"].tolist()),
            })

    sdf = pd.DataFrame(summary_rows)
    sdf.to_csv(out_root / "compare_summary.csv", index=False)
    (out_root / "compare_summary.json").write_text(json.dumps(summary_rows, indent=2), encoding="utf-8")

    # Summary comparison plot for T100 if present
    target_tier = "T100" if "T100" in args.tiers else args.tiers[0]
    tdf = df[df["tier"] == target_tier]
    if not tdf.empty:
        fig, ax = plt.subplots(figsize=(9, 4.5))
        x = np.arange(len(POLICIES))
        w = 0.25
        for idx, (col, label, clr) in enumerate([
            ("win_exam_urgent", "EXAM_URGENT Win %", "#10b981"),
            ("win_chronic_noshow", "CHRONIC_NOSHOW Win %", "#f59e0b"),
            ("win_bot", "BOT Win %", "#ef4444"),
        ]):
            meds = [float(np.median(tdf[tdf["policy"] == p][col])) for p in POLICIES]
            ax.bar(x + (idx - 1) * w, meds, width=w, label=label, color=clr)
        ax.set_xticks(x)
        ax.set_xticklabels(POLICIES)
        ax.set_ylabel("Win Rate (%)")
        ax.set_ylim(0, 105)
        ax.legend()
        plt.title(f"[MODEL] {target_tier} Policy Comparison ({args.seeds} seeds, median)")
        plt.tight_layout()
        plt.savefig(out_root / f"compare_{target_tier}_policies.png", dpi=140)
        plt.close()

    print("\n=== [MODEL] POLICY COMPARISON (Median ± 95% CI across seeds) ===")
    print(sdf.to_string(index=False))


if __name__ == "__main__":
    main()
