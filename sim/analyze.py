import argparse
import json
from pathlib import Path
from typing import Any, Dict

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd
from scipy.stats import spearmanr

ALLOCATED = {"ALLOCATED", "DONE", "NOSHOW", "RELEASED"}


def jain(x: np.ndarray) -> float:
    x = np.asarray(x, float)
    d = len(x) * (x ** 2).sum()
    return float(x.sum() ** 2 / d) if d > 0 else 0.0


def gini(x: np.ndarray) -> float:
    x = np.sort(np.asarray(x, float))
    n = len(x)
    if n == 0 or x.sum() == 0:
        return 0.0
    idx = np.arange(1, n + 1)
    return float((2.0 * np.sum(idx * x)) / (n * np.sum(x)) - (n + 1.0) / n)


def compute_metrics(run_dir: Path) -> Dict[str, Any]:
    meta = json.loads((run_dir / "meta.json").read_text(encoding="utf-8"))
    plans = pd.read_csv(run_dir / "plans.csv")
    events = pd.read_csv(run_dir / "events.csv")
    occ = pd.read_csv(run_dir / "occupancy.csv")
    bookings = pd.read_csv(run_dir / "bookings.csv")

    mode = meta.get("mode", "MODEL")
    seats = int(meta["config"]["seats"])
    horizon_s = int(meta["config"]["days"]) * 86400

    plans["x"] = np.where(plans["dur_req_s"] > 0, plans["granted_s"] / plans["dur_req_s"], 0.0)
    j_day = {int(d): round(jain(g["x"].values), 4) for d, g in plans.groupby("day")}

    u_granted = plans.groupby("user")["granted_s"].sum()
    u_req = plans.groupby("user")["dur_req_s"].sum()
    valid_u = u_req[u_req > 0].index
    j_user = round(jain((u_granted.loc[valid_u] / u_req.loc[valid_u]).values), 4) if len(valid_u) else 0.0
    gini_seat_min = round(gini(u_granted.values), 4)
    never_served = round(float((u_granted.loc[valid_u] == 0).mean()), 4) if len(valid_u) else 0.0

    flash_spearman = {}
    for persona, d in plans[plans["flash"] == True].groupby("persona"):
        if len(d) >= 30:
            corr = spearmanr(d["arr_rank"], d["outcome"].isin(ALLOCATED).astype(int)).correlation
            flash_spearman[str(persona)] = round(float(corr) if not np.isnan(corr) else 0.0, 4)

    alloc_rate = round(float(plans["outcome"].isin(ALLOCATED).mean()), 4) if len(plans) else 0.0
    ev_counts = events["event"].value_counts().to_dict()

    q_joins = int(ev_counts.get("QUEUE_JOIN", 0))
    q_offers = int(ev_counts.get("QUEUE_OFFER", 0))
    q_accepts = int(ev_counts.get("QUEUE_ACCEPT", 0))
    q_declines = int(ev_counts.get("OFFER_DECLINED", 0))
    q_expires = int(ev_counts.get("OFFER_EXPIRED", 0))
    q_reneges = int(ev_counts.get("RENEGE", 0))

    # Queue wait times (from QUEUE_ACCEPT / RENEGE / OFFER_EXPIRED)
    wait_vals = plans.loc[plans["wait_s"] > 0, "wait_s"].values
    q_wait_p50 = round(float(np.percentile(wait_vals, 50)) / 60.0, 2) if len(wait_vals) else 0.0
    q_wait_p95 = round(float(np.percentile(wait_vals, 95)) / 60.0, 2) if len(wait_vals) else 0.0
    q_wait_max = round(float(np.max(wait_vals)) / 60.0, 2) if len(wait_vals) else 0.0
    starvation_count = int(((plans["wait_s"] > 45 * 60) & (~plans["outcome"].isin(ALLOCATED))).sum())

    mean_q = round(float(occ["queue_len"].mean()), 2) if len(occ) else 0.0
    peak_q = int(occ["queue_len"].max()) if len(occ) else 0
    utilisation = round(float(((occ["in_use"] + occ["away"]) / max(1, seats)).mean()), 4) if len(occ) else 0.0

    # Reserved-but-unused seat-hours (no-shows and abandoned locks)
    unused_b = bookings[bookings["status"].isin(["NOSHOW", "ABANDONED"])]
    reserved_unused_h = round(float((unused_b["e_book"] - unused_b["s"]).clip(lower=0).sum() / 3600.0), 2)

    n_req = max(1, len(plans))
    collisions_per_1k = round(ev_counts.get("COLLISION_409", 0) * 1000.0 / n_req, 2)
    balks_per_1k = round(ev_counts.get("BALK_FULL", 0) * 1000.0 / n_req, 2)
    single_rejects_per_1k = round(ev_counts.get("REJECT_SINGLE_SEAT", 0) * 1000.0 / n_req, 2)

    per_persona = {}
    for persona, d in plans.groupby("persona"):
        per_persona[str(persona)] = dict(
            plans=int(len(d)),
            win_rate=round(float(d["outcome"].isin(ALLOCATED).mean()), 4),
            mean_wait_min=round(float(d["wait_s"].mean() / 60.0), 2),
        )

    overstay_events = events[events["event"] == "OVERSTAY_START"]
    overstay_count = int(len(overstay_events))
    overstay_mean_min = 0.0
    if overstay_count > 0:
        vals = [float(str(x).split("overstay_s=")[1]) / 60.0 for x in overstay_events["detail"] if "overstay_s=" in str(x)]
        overstay_mean_min = round(float(np.mean(vals)), 2) if vals else 0.0

    # Peak 10s arrival rate
    req_bins = np.floor(plans["req_t"].values / 10.0).astype(int)
    peak_req_10s = int(pd.Series(req_bins).value_counts().max()) if len(req_bins) else 0

    metrics = dict(
        mode=mode,
        tier=meta.get("tier"),
        policy=meta.get("policy"),
        seed=meta.get("seed"),
        invariant_violations=len(meta.get("invariant_violations", [])),
        total_plans=int(len(plans)),
        allocated_rate=alloc_rate,
        jain_day=j_day,
        jain_day_mean=round(float(np.mean(list(j_day.values()))), 4) if j_day else 0.0,
        jain_user=j_user,
        gini_seat_minutes=gini_seat_min,
        never_served_pct=round(never_served * 100.0, 2),
        flash_spearman=flash_spearman,
        queue=dict(
            joins=q_joins,
            join_rate=round(q_joins / n_req, 4),
            offers=q_offers,
            accepts=q_accepts,
            declines=q_declines,
            expires=q_expires,
            reneges=q_reneges,
            wait_p50_min=q_wait_p50,
            wait_p95_min=q_wait_p95,
            wait_max_min=q_wait_max,
            starvation_count=starvation_count,
            mean_len=mean_q,
            peak_len=peak_q,
        ),
        utilisation=utilisation,
        reserved_unused_seat_hours=reserved_unused_h,
        per_1k_requests=dict(
            collisions_409=collisions_per_1k,
            balks=balks_per_1k,
            single_seat_rejects=single_rejects_per_1k,
        ),
        per_persona=per_persona,
        admin=dict(
            pushes=int(ev_counts.get("ADMIN_PUSH", 0)),
            walkins=int(ev_counts.get("CRM_ENTRY", 0)),
            walkin_bypassed_queue=int(ev_counts.get("WALKIN_BYPASSED_QUEUE", 0)),
        ),
        overstay=dict(count=overstay_count, mean_min=overstay_mean_min),
        temp_out=dict(
            total=int(ev_counts.get("TEMP_OUT", 0)),
            exceeded=int(ev_counts.get("TEMP_OUT_EXCEEDED", 0)),
            owner_release=int(ev_counts.get("OWNER_RELEASE", 0)),
        ),
        peak_requests_per_10s=peak_req_10s,
    )

    req_csv = run_dir / "requests.csv"
    if req_csv.exists():
        reqs = pd.read_csv(req_csv)
        ep_lat = {}
        for ep, g in reqs.groupby("endpoint"):
            ep_lat[str(ep)] = dict(
                p50=round(float(np.percentile(g["latency_ms"], 50)), 2),
                p95=round(float(np.percentile(g["latency_ms"], 95)), 2),
                p99=round(float(np.percentile(g["latency_ms"], 99)), 2),
                count=int(len(g)),
            )
        metrics["http_latency_ms"] = ep_lat

    (run_dir / "metrics.json").write_text(json.dumps(metrics, indent=2), encoding="utf-8")
    return metrics


def make_plots(run_dir: Path, metrics: Dict[str, Any]) -> None:
    occ = pd.read_csv(run_dir / "occupancy.csv")
    plans = pd.read_csv(run_dir / "plans.csv")
    plots_dir = run_dir / "plots"
    plots_dir.mkdir(exist_ok=True)

    # 1. Stacked occupancy + queue length over 72h
    fig, ax1 = plt.subplots(figsize=(10, 4))
    hrs = occ["t_s"] / 3600.0
    ax1.stackplot(
        hrs,
        occ["in_use"],
        occ["away"],
        occ["booked_not_arrived"],
        occ["locked"],
        labels=["In Use", "Temp Out", "Booked (Pre-Checkin)", "Locked/Offered"],
        alpha=0.85,
    )
    ax1.set_xlabel("Simulated Hour (0-72h)")
    ax1.set_ylabel("Seats")
    ax1.legend(loc="upper left", fontsize=8)
    ax2 = ax1.twinx()
    ax2.plot(hrs, occ["queue_len"], color="black", linewidth=1.2, label="Queue Length")
    ax2.set_ylabel("Queue Length")
    plt.title(f"[{metrics['mode']}] Occupancy & Queue (72h) - {metrics['tier']} {metrics['policy']}")
    plt.tight_layout()
    plt.savefig(plots_dir / "occ_queue_72h.png", dpi=140)
    plt.close()

    # 2. Allocation rate by persona
    fig, ax = plt.subplots(figsize=(8, 4))
    personas = list(metrics["per_persona"].keys())
    rates = [metrics["per_persona"][p]["win_rate"] * 100.0 for p in personas]
    ax.bar(personas, rates, color="#eab308")
    ax.set_ylabel("Win Rate (%)")
    ax.set_ylim(0, 105)
    plt.xticks(rotation=25, ha="right", fontsize=8)
    plt.title(f"[{metrics['mode']}] Allocation Rate by Persona - {metrics['policy']}")
    plt.tight_layout()
    plt.savefig(plots_dir / "alloc_by_persona.png", dpi=140)
    plt.close()

    # 3. Queue wait histogram
    fig, ax = plt.subplots(figsize=(7, 4))
    waits = plans.loc[plans["wait_s"] > 0, "wait_s"] / 60.0
    if len(waits) > 0:
        ax.hist(waits, bins=25, color="#3b82f6", edgecolor="white")
    else:
        ax.text(0.5, 0.5, "No queue waits > 0", ha="center", va="center", transform=ax.transAxes)
    ax.set_xlabel("Wait Time (minutes)")
    ax.set_ylabel("Count")
    plt.title(f"[{metrics['mode']}] Queue Wait Distribution - {metrics['policy']}")
    plt.tight_layout()
    plt.savefig(plots_dir / "queue_wait_hist.png", dpi=140)
    plt.close()

    # 4. Latency heatmap (MEASURED) or hourly arrival intensity heatmap (MODEL)
    req_csv = run_dir / "requests.csv"
    fig, ax = plt.subplots(figsize=(9, 4))
    if req_csv.exists():
        reqs = pd.read_csv(req_csv)
        reqs["hour"] = (reqs["sim_t"] // 3600).astype(int) % 24
        piv = reqs.pivot_table(index="endpoint", columns="hour", values="latency_ms", aggfunc=lambda s: np.percentile(s, 95)).fillna(0)
        im = ax.imshow(piv.values, aspect="auto", cmap="YlOrRd")
        ax.set_yticks(range(len(piv.index)))
        ax.set_yticklabels(piv.index, fontsize=8)
        ax.set_xticks(range(len(piv.columns)))
        ax.set_xticklabels(piv.columns, fontsize=7)
        plt.colorbar(im, ax=ax, label="p95 Latency (ms)")
        plt.title("[MEASURED] Endpoint p95 Latency Heatmap (Hour x Endpoint)")
    else:
        plans["hour"] = (plans["req_t"] // 3600).astype(int) % 24
        piv = plans.pivot_table(index="persona", columns="hour", values="pid", aggfunc="count").fillna(0)
        im = ax.imshow(piv.values, aspect="auto", cmap="YlGnBu")
        ax.set_yticks(range(len(piv.index)))
        ax.set_yticklabels(piv.index, fontsize=8)
        ax.set_xticks(range(len(piv.columns)))
        ax.set_xticklabels(piv.columns, fontsize=7)
        plt.colorbar(im, ax=ax, label="Requests / Hour")
        plt.title("[MODEL] Hourly Arrival Heatmap (No HTTP requests.csv present)")
    plt.tight_layout()
    plt.savefig(plots_dir / "latency_heatmap.png", dpi=140)
    plt.close()


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("run_dir", help="Path to results/<run>")
    args = ap.parse_args()
    rd = Path(args.run_dir)
    m = compute_metrics(rd)
    make_plots(rd, m)
    print(f"[{m['mode']}] {m['tier']} / {m['policy']} (seed={m['seed']})")
    print(f"  Allocated={m['allocated_rate']*100:.1f}% | Jain(day)={m['jain_day_mean']} | Jain(user)={m['jain_user']} | Gini={m['gini_seat_minutes']} | NeverServed={m['never_served_pct']}%")
    print(f"  Queue joins={m['queue']['joins']} | Wait p50/p95/max={m['queue']['wait_p50_min']}/{m['queue']['wait_p95_min']}/{m['queue']['wait_max_min']}m | Starved(>45m)={m['queue']['starvation_count']}")
    print(f"  Utilisation={m['utilisation']*100:.1f}% | UnusedSeatHrs={m['reserved_unused_seat_hours']} | Collisions/1k={m['per_1k_requests']['collisions_409']} | WalkinBypass={m['admin']['walkin_bypassed_queue']}")


if __name__ == "__main__":
    main()
