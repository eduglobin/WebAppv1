import argparse
import json
import math
from collections import Counter
from pathlib import Path
from typing import Any, Dict, List


def export_k6_inputs(schedule_path: Path, out_dir: Path, scale: float = 48.0,
                     window_open_hour: int = 6, flash_spread_s: float = 60.0) -> None:
    sched = json.loads(schedule_path.read_text(encoding="utf-8"))
    plans: List[Dict[str, Any]] = sched["plans"]
    out_dir.mkdir(parents=True, exist_ok=True)

    # Determine max simulated time (default 72h)
    max_t = max((p["req"] for p in plans), default=3 * 86400)
    days = max(1, int(math.ceil(max_t / 86400)))

    def in_flash(t: float) -> bool:
        day_t = t % 86400
        open_s = window_open_hour * 3600
        return open_s <= day_t <= open_s + flash_spread_s

    # Bucket requests: 1s inside flash windows, 60s elsewhere
    buckets: Dict[int, tuple[int, int]] = {}  # start_s -> (width_s, count)
    counts_1s = Counter()
    counts_60s = Counter()
    for p in plans:
        t = p["req"]
        if in_flash(t):
            b = int(t)
            counts_1s[b] += 1
        else:
            b = int(t // 60) * 60
            counts_60s[b] += 1

    # Build contiguous timeline stages compressed by SCALE
    stages = []
    cur_t = 0
    horizon = days * 86400
    while cur_t < horizon:
        if in_flash(cur_t):
            width = 1
            cnt = counts_1s.get(cur_t, 0)
        else:
            width = 60
            cnt = counts_60s.get(cur_t, 0)
        dur_real = max(0.05, width / scale)
        rate = int(round(cnt / dur_real))
        stages.append({"duration": f"{dur_real:.2f}s", "target": rate})
        cur_t += width

    # Coalesce adjacent stages with identical target to keep stages.json compact
    compact_stages = []
    for st in stages:
        if compact_stages and compact_stages[-1]["target"] == st["target"]:
            prev_s = float(compact_stages[-1]["duration"][:-1])
            cur_s = float(st["duration"][:-1])
            compact_stages[-1]["duration"] = f"{prev_s + cur_s:.2f}s"
        else:
            compact_stages.append(st)

    k6_plans = [
        {
            "pid": p["pid"],
            "user": p["user"],
            "persona": sched["users"][p["user"]]["persona"],
            "think_s": round(p["think_s"], 2),
            "start": p["start"],
            "end": p["end"],
            "shows": p["shows"],
        }
        for p in sorted(plans, key=lambda x: x["req"])
    ]

    (out_dir / "stages.json").write_text(json.dumps(compact_stages, indent=2), encoding="utf-8")
    (out_dir / "plans.json").write_text(json.dumps(k6_plans), encoding="utf-8")
    print(f"Exported {len(k6_plans)} plans and {len(compact_stages)} stages (SCALE={scale}) -> {out_dir}")


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--schedule", required=True)
    ap.add_argument("--out", required=True)
    ap.add_argument("--scale", type=float, default=48.0)
    args = ap.parse_args()
    export_k6_inputs(Path(args.schedule), Path(args.out), scale=args.scale)


if __name__ == "__main__":
    main()
