import argparse
import csv
import heapq
import json
import math
import os
import platform
import random
import subprocess
import sys
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any, Dict, List, Optional

import yaml

DAY = 86400
INF = 1e18
ALLOCATED_OUTCOMES = {"ALLOCATED", "ALLOCATED_QUEUE", "DONE", "NOSHOW", "RELEASED"}


def clamp(x: float, lo: float, hi: float) -> float:
    return max(lo, min(hi, x))


def poisson(rng: random.Random, lam: float) -> int:
    if lam <= 0:
        return 0
    L, k, p = math.exp(-lam), 0, 1.0
    while True:
        p *= rng.random()
        if p <= L:
            return k
        k += 1


def load_config(path: str | Path, tier: Optional[str] = None, seed: Optional[int] = None, slot_mode: Optional[str] = None) -> Dict[str, Any]:
    with open(path, "r", encoding="utf-8") as f:
        cfg = yaml.safe_load(f)
    if tier:
        t_cfg = cfg["tiers"][tier]
        cfg["tier"] = tier
        cfg["population"] = t_cfg["population"]
        cfg["flash_spread_s"] = t_cfg["flash_spread_s"]
    elif "population" not in cfg:
        first_tier = next(iter(cfg["tiers"]))
        cfg["tier"] = first_tier
        cfg["population"] = cfg["tiers"][first_tier]["population"]
        cfg["flash_spread_s"] = cfg["tiers"][first_tier]["flash_spread_s"]
    if seed is not None:
        cfg["seed"] = int(seed)
    if slot_mode is not None:
        cfg["slot_mode"] = slot_mode
    return cfg


def generate(cfg: Dict[str, Any]) -> Dict[str, Any]:
    rng = random.Random(cfg["seed"])
    users, uid = [], 0
    for name, p in cfg["personas"].items():
        for _ in range(round(cfg["population"] * p["share"])):
            users.append(dict(
                id=uid,
                persona=name,
                exam_days=None if p["exam_days"] is None else rng.uniform(*p["exam_days"]),
                att_true=clamp(rng.gauss(p["attendance"], 0.05), 0.01, 0.99),
            ))
            uid += 1

    plans, pid, adv = [], 0, cfg["advance_booking_max_minutes"] * 60
    fixed_shifts = cfg.get("fixed_shifts", [])
    cutoff_s = cfg.get("fixed_slot_cutoff_minutes", 30) * 60
    slot_mode = cfg.get("slot_mode", "custom")

    for day in range(cfg["days"]):
        d0 = day * DAY
        for u in users:
            p = cfg["personas"][u["persona"]]
            if rng.random() > p["habit"]:
                continue
            flash = rng.random() < p["flash_prob"]
            open_t = d0 + cfg["window_open_hour"] * 3600
            if flash:
                start = open_t + rng.uniform(0, adv)
                req = open_t + (rng.expovariate(1 / 0.2) if p.get("bot") else rng.uniform(0, cfg["flash_spread_s"]))
            else:
                start = d0 + rng.uniform(*p["start_hour"]) * 3600
                req = max(d0, start - rng.uniform(0, adv))
            dur = clamp(
                rng.lognormvariate(math.log(p["dur_mean_min"]) - 0.125, 0.5),
                cfg["custom"]["min_minutes"],
                cfg["custom"]["initial_cap_minutes"],
            ) * 60

            if slot_mode == "fixed" and fixed_shifts:
                chosen = min(fixed_shifts, key=lambda sh: abs((d0 + sh["start"] * 3600) - start))
                start = d0 + chosen["start"] * 3600
                end = d0 + chosen["end"] * 3600
                dur = end - start
                if req > start - cutoff_s:
                    req = max(d0, start - cutoff_s - rng.uniform(60, 1800))
            else:
                end = start + dur

            plans.append(dict(
                pid=pid,
                user=u["id"],
                day=day,
                req=req,
                start=start,
                end=end,
                flash=flash,
                arr_rank=-1,
                extra=[rng.uniform(0.05, 2) for _ in range(p.get("extra_requests", 0))],
                checkout_ok=rng.random() < p["checkout_prob"],
                think_s=rng.uniform(1, 5) if p.get("bot") else rng.uniform(20, 240),
                shows=rng.random() < u["att_true"],
                show_delay_s=rng.uniform(-600, 900),
                queue_join=rng.random() < p["queue_join_prob"],
                patience_s=rng.uniform(*cfg["queue"]["patience_min"]) * 60,
                accept_offer=rng.random() > cfg["queue"]["decline_prob"],
                offer_delay_s=rng.uniform(10, 100),
                q_show=rng.random() < cfg["queue"]["show_prob"],
                early_frac=rng.uniform(0.5, 0.9) if rng.random() < 0.10 else None,
                overstay_s=rng.expovariate(1 / (cfg["overstay"]["mean_min"] * 60)) if rng.random() < p["overstay_prob"] else 0.0,
                temp_outs=[
                    dict(
                        frac=rng.random(),
                        dur_s=rng.lognormvariate(math.log(cfg["temp_out"]["mean_min"] * 60) - 0.245, 0.7),
                        owner_release_delay_s=rng.uniform(60, 600) if rng.random() < cfg["temp_out"]["owner_release_prob"] else None,
                    )
                    for _ in range(poisson(rng, p["temp_out_per_hr"] * dur / 3600))
                ],
            ))
            pid += 1

    for day in range(cfg["days"]):
        fl = sorted([pl for pl in plans if pl["day"] == day and pl["flash"]], key=lambda pl: pl["req"])
        for i, pl in enumerate(fl):
            pl["arr_rank"] = i

    admin_events = []
    adm = cfg.get("admin", {})
    for day in range(cfg["days"]):
        d0 = day * DAY
        for _ in range(adm.get("pushes_per_day", 0)):
            admin_events.append(dict(type="ADMIN_PUSH", day=day, t=d0 + rng.uniform(8 * 3600, 22 * 3600), u=rng.random()))
        for _ in range(adm.get("walkins_per_day", 0)):
            w_min, w_max = adm.get("walkin_minutes", [60, 180])
            admin_events.append(dict(
                type="WALKIN",
                day=day,
                t=d0 + rng.uniform(9 * 3600, 21 * 3600),
                dur_s=rng.uniform(w_min, w_max) * 60,
                seat_u=rng.random(),
            ))
    admin_events.sort(key=lambda e: e["t"])
    return dict(users=users, plans=plans, admin_events=admin_events)


@dataclass
class Booking:
    bid: int
    user: Optional[int]
    seat: int
    s: float
    e: float
    status: str  # LOCKED, OFFERED, BOOKED, IN_USE, DONE, ABANDONED, NOSHOW, CANCELLED, RELEASED
    src: str     # DIRECT, QUEUE, WALKIN
    pid: Optional[int] = None
    e_eff: float = field(init=False)
    e_book: float = field(init=False)
    checkin_t: Optional[float] = None
    away_total: float = 0.0
    away_since: Optional[float] = None
    temp_out_idx: int = 0
    overstay_s: float = 0.0
    studied_s: float = 0.0
    released: bool = False

    def __post_init__(self) -> None:
        self.e_eff = self.e
        self.e_book = self.e


class Simulator:
    def __init__(self, cfg: Dict[str, Any], schedule: Dict[str, Any], policy: str = "FAIR"):
        self.cfg = cfg
        self.policy = policy
        self.S = int(cfg["seats"])
        self.horizon = int(cfg["days"]) * DAY
        self.buf = float(cfg["buffer_minutes"]) * 60.0
        self.min_dur = float(cfg["custom"]["min_minutes"]) * 60.0
        self.rng = random.Random(int(cfg["seed"]) + 1009)
        self.pop = [1.0 / math.sqrt(k + 1) for k in range(self.S)]

        self.users: Dict[int, Dict[str, Any]] = {}
        for u in schedule["users"]:
            self.users[u["id"]] = dict(
                id=u["id"],
                persona=u["persona"],
                exam_days=u.get("exam_days"),
                att_true=u.get("att_true", 0.75),
                shown=u.get("shown", 0),
                booked=u.get("booked", 0),
                usage_s=list(u.get("usage_s", [])),
                active=u.get("active", None),
            )

        self.plans: Dict[int, Dict[str, Any]] = {p["pid"]: dict(p) for p in schedule["plans"]}
        self.plan_outcomes: Dict[int, Dict[str, Any]] = {
            p["pid"]: dict(
                pid=p["pid"], user=p["user"], persona=self.users[p["user"]]["persona"],
                day=p["day"], req_t=p["req"], start=p["start"], dur_req_s=p["end"] - p["start"],
                flash=p["flash"], arr_rank=p.get("arr_rank", -1), policy=policy,
                outcome="UNPROCESSED", granted_s=0.0, wait_s=0.0, seat="", shown=False, studied_s=0.0,
            )
            for p in schedule["plans"]
        }

        self.busy: List[List[Booking]] = [[] for _ in range(self.S)]
        self.seat_cooldown_until: List[float] = [-INF for _ in range(self.S)]
        self.bookings: Dict[int, Booking] = {}
        self.next_bid = 1
        self.next_qid = 1
        self.queue: List[Dict[str, Any]] = []
        self.pending: Dict[int, List[int]] = {}
        self.snap: Optional[List[List[tuple[float, float]]]] = None
        self.snap_t: float = -INF
        self.events: List[Dict[str, Any]] = []
        self.occupancy: List[Dict[str, Any]] = []
        self._ev_heap: List[tuple[float, int, str, Dict[str, Any]]] = []
        self._seq = 0
        self._queue_tick_scheduled = False

        # Schedule initial workload
        for p in schedule["plans"]:
            self.push(p["req"], "req", pid=p["pid"], attempt=0)
            for dt in p.get("extra", []):
                self.push(p["req"] + dt, "req", pid=p["pid"], attempt=0, is_dup=True)

        if self.policy in ("FAIR", "FAIR_PAPER"):
            batch_w = float(cfg.get("flash_batch_window_s", 30))
            for day in range(cfg["days"]):
                close_t = day * DAY + cfg["window_open_hour"] * 3600 + batch_w
                self.push(close_t, "batch_close", day=day)

        for ae in schedule.get("admin_events", []):
            self.push(ae["t"], ae["type"].lower(), **{k: v for k, v in ae.items() if k != "t"})

        for t_occ in range(0, self.horizon + 1, 300):
            self.push(float(t_occ), "occ_sample")

    def push(self, t: float, kind: str, **payload: Any) -> None:
        self._seq += 1
        heapq.heappush(self._ev_heap, (t, self._seq, kind, payload))

    def log(self, t: float, event: str, user: Optional[Dict[str, Any]] = None, seat: Any = "",
            bid: Any = "", detail: str = "", pid: Optional[int] = None) -> None:
        q_len = sum(1 for e in self.queue if e["state"] == "WAITING")
        day = int(t // DAY)
        hour = int((t % DAY) // 3600)
        self.events.append(dict(
            t_s=round(t, 3),
            day=day,
            hour=hour,
            event=event,
            user=user["id"] if user else "",
            persona=user["persona"] if user else "",
            seat=seat if seat != "" else "",
            booking_id=bid if bid != "" else "",
            detail=detail,
            queue_len=q_len,
        ))

    def set_outcome(self, pid: Optional[int], outcome: str, **updates: Any) -> None:
        if pid is None or pid not in self.plan_outcomes:
            return
        row = self.plan_outcomes[pid]
        row["outcome"] = outcome
        row.update(updates)

    # --- core algorithms ---
    def seat_free(self, k: int, s: float, e: float) -> bool:
        if s < self.seat_cooldown_until[k] - 1e-6:
            return False
        return all(not (b.s - self.buf < e and s - self.buf < b.e_eff) for b in self.busy[k])

    def seat_window(self, k: int, t: float) -> float:
        if t < self.seat_cooldown_until[k] - 1e-6:
            return 0.0
        w = INF
        for b in self.busy[k]:
            if b.e_eff + self.buf <= t:
                continue
            if b.s - self.buf <= t:
                return 0.0
            w = min(w, b.s - self.buf - t)
        return w

    def snapshot(self, t: float) -> List[List[tuple[float, float]]]:
        if self.snap is None or t - self.snap_t >= float(self.cfg["cache_ttl_s"]):
            self.snap = [[(b.s - self.buf, b.e_eff + self.buf) for b in lst] for lst in self.busy]
            self.snap_t = t
        return self.snap

    def usage_hours_7d(self, u: Dict[str, Any], t: float = 0.0) -> float:
        cutoff = t - 7 * DAY
        return sum(dur for ts, dur in u["usage_s"] if ts >= cutoff) / 3600.0

    def score(self, u: Dict[str, Any], wait_s: float, day: int, t: Optional[float] = None) -> float:
        w = self.cfg["fair_weights"]
        A = (u["shown"] + 2.0) / (u["booked"] + 3.0)
        ex = 0.0 if u["exam_days"] is None else 1.0 / (1.0 + max(0.0, u["exam_days"] - day))
        if self.policy == "FAIR_PAPER":
            return w["exam"] * ex + w["attendance"] * (1.0 - A) + w["wait"] * (wait_s / 60.0)
        now_t = t if t is not None else day * DAY
        return w["exam"] * ex + w["attendance"] * A + w["wait"] * (wait_s / 60.0) - w["usage"] * self.usage_hours_7d(u, now_t)

    def plan_score(self, pid: int, t: float) -> float:
        p = self.plans[pid]
        u = self.users[p["user"]]
        return self.score(u, max(0.0, t - p["req"]), p["day"], t)

    def allowed_out_s(self, b: Booking) -> float:
        c = self.cfg["temp_out"]
        session = min(c["max_total_min"], math.ceil((b.e - b.s) / 3600.0 * c["per_booked_hour_min"]))
        return max(0.0, min(c["max_single_min"], session - b.away_total / 60.0)) * 60.0

    def finalize(self, t: float, b: Booking, final_status: str, reason: str) -> None:
        if b.released:
            return
        b.released = True
        b.status = final_status
        b.e_book = min(b.e, t)
        b.e_eff = b.e_book
        if b in self.busy[b.seat]:
            self.busy[b.seat].remove(b)
        if final_status not in ("ABANDONED", "CANCELLED"):
            self.seat_cooldown_until[b.seat] = max(self.seat_cooldown_until[b.seat], max(b.e_book, t) + self.buf)
        if b.checkin_t is not None and final_status != "NOSHOW":
            if b.away_since is not None:
                b.away_total += max(0.0, t - b.away_since)
                b.away_since = None
            b.studied_s = max(0.0, (t - b.checkin_t) - b.away_total)
        else:
            b.studied_s = 0.0

        if b.user is not None and b.user in self.users:
            u = self.users[b.user]
            if u["active"] == ("booking", b.bid):
                u["active"] = None
            if b.studied_s > 0:
                u["usage_s"].append((t, b.studied_s))
            if b.pid is not None:
                self.set_outcome(b.pid, final_status, studied_s=round(b.studied_s, 2))

        self.snap = None  # invalidate cache on physical state change
        self.log(t, reason, self.users.get(b.user) if b.user is not None else None, b.seat, b.bid, f"studied_s={round(b.studied_s,1)}")
        self.match_queue(t)

    def balk_or_queue(self, t: float, pid: int, reason: str = "BALK_FULL") -> None:
        p = self.plans[pid]
        u = self.users[p["user"]]
        if u["active"] is not None:
            return
        if not p["queue_join"]:
            self.set_outcome(pid, reason)
            self.log(t, reason, u, pid=pid)
            return
        qid = self.next_qid
        self.next_qid += 1
        entry = dict(
            qid=qid, user=u["id"], pid=pid, t=t,
            dur=max(self.min_dur, p["end"] - max(p["start"], t)),
            state="WAITING", boost=False,
            accept=p["accept_offer"], offer_delay=p["offer_delay_s"], q_show=p["q_show"],
            offered_seat=None, granted=0.0, offer_bid=None,
        )
        self.queue.append(entry)
        u["active"] = ("queue", qid)
        self.log(t, "QUEUE_JOIN", u, detail=f"qid={qid}")
        self.push(t + p["patience_s"], "queue_renege", qid=qid)
        self.ensure_queue_tick(t)
        self.match_queue(t)

    def ensure_queue_tick(self, t: float) -> None:
        if not self._queue_tick_scheduled and t < self.horizon:
            self._queue_tick_scheduled = True
            self.push(t + 30.0, "queue_tick")

    def process_request(self, t: float, pid: int, use_snap: bool, attempt: int, is_dup: bool = False) -> None:
        p = self.plans[pid]
        u = self.users[p["user"]]
        if u["active"] is not None:
            if attempt == 0 or is_dup:
                self.log(t, "REJECT_SINGLE_SEAT", u, pid=pid)
                if self.plan_outcomes[pid]["outcome"] == "UNPROCESSED":
                    self.set_outcome(pid, "REJECT_SINGLE_SEAT")
            return
        s, e = max(p["start"], t), p["end"]
        if e - s < self.min_dur:
            self.set_outcome(pid, "EXPIRED_REQUEST")
            return
        snap = self.snapshot(t) if use_snap else None
        cands = [
            k for k in range(self.S)
            if (all(not (bs < e and s < be) for bs, be in snap[k]) if snap else self.seat_free(k, s, e))
        ]
        if not cands:
            self.balk_or_queue(t, pid)
            return
        k = self.rng.choices(cands, weights=[self.pop[c] for c in cands])[0]
        if not self.seat_free(k, s, e):
            self.log(t, "COLLISION_409", u, k, pid=pid)
            if attempt < self.cfg["retry_max"]:
                self.push(t + self.rng.uniform(0.3, 1.5), "retry", pid=pid, attempt=attempt + 1)
            else:
                self.balk_or_queue(t, pid, "COLLISION_FAIL")
            return
        self.take_lock(t, pid, k, s, e)

    def take_lock(self, t: float, pid: int, k: int, s: float, e: float) -> None:
        p = self.plans[pid]
        u = self.users[p["user"]]
        bid = self.next_bid
        self.next_bid += 1
        b = Booking(bid=bid, user=u["id"], seat=k, s=s, e=e, status="LOCKED", src="DIRECT", pid=pid, overstay_s=p["overstay_s"])
        self.bookings[bid] = b
        self.busy[k].append(b)
        u["active"] = ("booking", bid)
        self.log(t, "LOCK", u, k, bid)
        if p["checkout_ok"] and p["think_s"] <= self.cfg["lock_ttl_s"]:
            self.push(t + p["think_s"], "checkout", bid=bid)
        else:
            self.push(t + self.cfg["lock_ttl_s"], "lock_expire", bid=bid)

    def on_batch_close(self, t: float, day: int) -> None:
        pids = sorted(self.pending.pop(day, []), key=lambda pid: (-self.plan_score(pid, t), self.plans[pid]["req"]))
        for pid in pids:
            self.process_request(t, pid, use_snap=False, attempt=0)

    def queue_key(self, e: Dict[str, Any], t: float) -> tuple:
        if e["boost"]:
            return (0, e["t"])
        if self.policy == "FCFS":
            return (1, e["t"])
        return (1, -self.score(self.users[e["user"]], t - e["t"], int(t // DAY), t), e["t"])

    def match_queue(self, t: float) -> None:
        waiting = [e for e in self.queue if e["state"] == "WAITING"]
        if not waiting:
            return
        wins = {k: w for k in range(self.S) if (w := self.seat_window(k, t)) >= self.min_dur}
        if not wins:
            return
        for e in sorted(waiting, key=lambda x: self.queue_key(x, t)):
            if not wins:
                break
            fit = [k for k, w in wins.items() if w >= e["dur"]]
            k = min(fit, key=wins.get) if fit else max(wins, key=wins.get)
            grant = min(e["dur"], wins.pop(k))
            bypassed = sum(1 for x in waiting if x["t"] < e["t"] and x is not e and x["state"] == "WAITING")
            self.make_offer(t, e, k, grant, bypassed=bypassed)

    def make_offer(self, t: float, e: Dict[str, Any], k: int, grant: float, bypassed: int = 0) -> None:
        e["state"] = "OFFERED"
        e["offered_seat"] = k
        e["granted"] = grant
        u = self.users[e["user"]]
        bid = self.next_bid
        self.next_bid += 1
        b = Booking(bid=bid, user=u["id"], seat=k, s=t, e=t + grant, status="OFFERED", src="QUEUE", pid=e["pid"])
        self.bookings[bid] = b
        self.busy[k].append(b)
        e["offer_bid"] = bid
        self.log(t, "QUEUE_OFFER", u, k, bid, f"qid={e['qid']},grant={round(grant,1)},bypassed={bypassed}")
        offer_ttl = float(self.cfg["queue"]["offer_ttl_s"])
        if e["accept"] and e["offer_delay"] <= offer_ttl:
            self.push(t + e["offer_delay"], "queue_accept", qid=e["qid"])
        else:
            self.push(t + (e["offer_delay"] if not e["accept"] else offer_ttl), "queue_offer_fail", qid=e["qid"], expired=e["accept"])

    def schedule_booked_lifecycle(self, t: float, b: Booking, shows: bool, show_delay_s: float) -> None:
        u = self.users[b.user]
        u["booked"] += 1
        if b.pid is not None:
            self.set_outcome(b.pid, "ALLOCATED", granted_s=round(b.e - b.s, 2), seat=b.seat, wait_s=round(max(0.0, t - self.plans[b.pid]["req"]), 2))
        if shows:
            checkin_t = max(t, b.s + show_delay_s)
            noshow_after = self.cfg.get("noshow_release_after_min")
            if noshow_after is not None and checkin_t > b.s + noshow_after * 60:
                self.push(b.s + noshow_after * 60, "noshow_release", bid=b.bid)
            else:
                self.push(checkin_t, "checkin", bid=b.bid)
        else:
            noshow_after = self.cfg.get("noshow_release_after_min")
            if noshow_after is not None:
                self.push(b.s + noshow_after * 60, "noshow_release", bid=b.bid)
            else:
                self.push(b.e, "noshow_expire", bid=b.bid)

    def run(self) -> None:
        while self._ev_heap:
            t, _, kind, pl = heapq.heappop(self._ev_heap)
            if t > self.horizon and kind != "occ_sample":
                continue

            if kind == "occ_sample":
                in_use = sum(1 for b in self.bookings.values() if not b.released and b.status == "IN_USE" and b.away_since is None)
                away = sum(1 for b in self.bookings.values() if not b.released and b.status == "IN_USE" and b.away_since is not None)
                booked = sum(1 for b in self.bookings.values() if not b.released and b.status == "BOOKED")
                locked = sum(1 for b in self.bookings.values() if not b.released and b.status in ("LOCKED", "OFFERED"))
                busy_seats = len({b.seat for b in self.bookings.values() if not b.released and b.status in ("IN_USE", "BOOKED", "LOCKED", "OFFERED")})
                q_len = sum(1 for e in self.queue if e["state"] == "WAITING")
                self.occupancy.append(dict(
                    t_s=int(t), day=int(t // DAY), hour=int((t % DAY) // 3600),
                    in_use=in_use, away=away, booked_not_arrived=booked,
                    locked=locked, free=max(0, self.S - busy_seats), queue_len=q_len,
                ))
            elif kind == "req":
                pid = pl["pid"]
                p = self.plans[pid]
                if self.policy in ("FAIR", "FAIR_PAPER") and p["flash"] and not pl.get("is_dup"):
                    batch_w = float(self.cfg.get("flash_batch_window_s", 30))
                    close_t = p["day"] * DAY + self.cfg["window_open_hour"] * 3600 + batch_w
                    if t <= close_t:
                        self.pending.setdefault(p["day"], []).append(pid)
                        continue
                self.process_request(t, pid, use_snap=(self.policy == "FCFS"), attempt=pl.get("attempt", 0), is_dup=pl.get("is_dup", False))
            elif kind == "retry":
                self.process_request(t, pl["pid"], use_snap=(self.policy == "FCFS"), attempt=pl["attempt"])
            elif kind == "batch_close":
                self.on_batch_close(t, pl["day"])
            elif kind == "checkout":
                b = self.bookings[pl["bid"]]
                if b.released or b.status != "LOCKED":
                    continue
                b.status = "BOOKED"
                self.log(t, "BOOKED", self.users[b.user], b.seat, b.bid)
                p = self.plans[b.pid]
                self.schedule_booked_lifecycle(t, b, p["shows"], p["show_delay_s"])
            elif kind == "lock_expire":
                b = self.bookings[pl["bid"]]
                if not b.released and b.status == "LOCKED":
                    self.finalize(t, b, "ABANDONED", "LOCK_EXPIRED")
            elif kind == "noshow_release":
                b = self.bookings[pl["bid"]]
                if not b.released and b.status == "BOOKED":
                    self.finalize(t, b, "NOSHOW", "NOSHOW_RELEASED")
            elif kind == "noshow_expire":
                b = self.bookings[pl["bid"]]
                if not b.released and b.status == "BOOKED":
                    self.finalize(t, b, "NOSHOW", "NOSHOW_EXPIRED")
            elif kind == "checkin":
                b = self.bookings[pl["bid"]]
                if b.released or b.status != "BOOKED":
                    continue
                b.status = "IN_USE"
                b.checkin_t = t
                u = self.users[b.user]
                u["shown"] += 1
                if b.pid is not None:
                    self.set_outcome(b.pid, "ALLOCATED", shown=True)
                self.log(t, "CHECKIN", u, b.seat, b.bid)
                # Schedule early vacate or session end + temp outs
                p = self.plans.get(b.pid) if b.pid is not None else None
                end_t = b.e
                if p and p["early_frac"] is not None:
                    early_t = b.s + (b.e - b.s) * p["early_frac"]
                    if early_t > t + 60:
                        end_t = early_t
                        self.push(end_t, "early_vacate", bid=b.bid)
                if end_t == b.e:
                    self.push(b.e, "session_end", bid=b.bid)
                if p:
                    for idx, to in enumerate(p["temp_outs"]):
                        out_t = t + (end_t - t) * to["frac"]
                        if t + 60 < out_t < end_t - 60:
                            self.push(out_t, "temp_out", bid=b.bid, idx=idx)
            elif kind == "temp_out":
                b = self.bookings[pl["bid"]]
                if b.released or b.status != "IN_USE" or b.away_since is not None:
                    continue
                allow = self.allowed_out_s(b)
                if allow <= 0:
                    continue
                b.away_since = t
                self.log(t, "TEMP_OUT", self.users[b.user], b.seat, b.bid)
                to = self.plans[b.pid]["temp_outs"][pl["idx"]]
                if to["dur_s"] <= allow:
                    self.push(t + to["dur_s"], "temp_return", bid=b.bid)
                else:
                    self.push(t + allow, "temp_exceeded", bid=b.bid, owner_delay=to["owner_release_delay_s"], dur_s=to["dur_s"])
            elif kind == "temp_return":
                b = self.bookings[pl["bid"]]
                if b.released or b.status != "IN_USE" or b.away_since is None:
                    continue
                b.away_total += max(0.0, t - b.away_since)
                b.away_since = None
                self.log(t, "RETURN", self.users[b.user], b.seat, b.bid)
            elif kind == "temp_exceeded":
                b = self.bookings[pl["bid"]]
                if b.released or b.status != "IN_USE" or b.away_since is None:
                    continue
                self.log(t, "TEMP_OUT_EXCEEDED", self.users[b.user], b.seat, b.bid)
                od = pl.get("owner_delay")
                if od is not None:
                    self.push(t + od, "owner_release", bid=b.bid)
                else:
                    self.push(b.away_since + pl["dur_s"], "temp_return", bid=b.bid)
            elif kind == "owner_release":
                b = self.bookings[pl["bid"]]
                if not b.released and b.status == "IN_USE" and b.away_since is not None:
                    self.finalize(t, b, "RELEASED", "OWNER_RELEASE")
            elif kind == "early_vacate":
                b = self.bookings[pl["bid"]]
                if not b.released and b.status == "IN_USE":
                    self.finalize(t, b, "DONE", "VACATE_EARLY")
            elif kind == "session_end":
                b = self.bookings[pl["bid"]]
                if b.released or b.status != "IN_USE":
                    continue
                if b.overstay_s > 0:
                    b.e_eff = INF
                    self.log(t, "OVERSTAY_START", self.users[b.user], b.seat, b.bid, f"overstay_s={round(b.overstay_s,1)}")
                    self.push(t + b.overstay_s, "vacate_overstay", bid=b.bid)
                else:
                    self.finalize(t, b, "DONE", "VACATE")
            elif kind == "vacate_overstay":
                b = self.bookings[pl["bid"]]
                if not b.released and b.status == "IN_USE":
                    self.finalize(t, b, "DONE", "VACATE_OVERSTAY")
            elif kind == "queue_accept":
                e = next((x for x in self.queue if x["qid"] == pl["qid"]), None)
                if not e or e["state"] != "OFFERED":
                    continue
                e["state"] = "ACCEPTED"
                b = self.bookings[e["offer_bid"]]
                b.status = "BOOKED"
                u = self.users[b.user]
                u["active"] = ("booking", b.bid)
                self.log(t, "QUEUE_ACCEPT", u, b.seat, b.bid, f"qid={e['qid']}")
                self.schedule_booked_lifecycle(t, b, e["q_show"], 60.0)
            elif kind == "queue_offer_fail":
                e = next((x for x in self.queue if x["qid"] == pl["qid"]), None)
                if not e or e["state"] != "OFFERED":
                    continue
                e["state"] = "EXPIRED" if pl.get("expired") else "DECLINED"
                u = self.users[e["user"]]
                if u["active"] == ("queue", e["qid"]):
                    u["active"] = None
                b = self.bookings[e["offer_bid"]]
                self.finalize(t, b, "CANCELLED", "OFFER_EXPIRED" if pl.get("expired") else "OFFER_DECLINED")
            elif kind == "queue_renege":
                e = next((x for x in self.queue if x["qid"] == pl["qid"]), None)
                if not e or e["state"] != "WAITING":
                    continue
                e["state"] = "RENEGED"
                u = self.users[e["user"]]
                if u["active"] == ("queue", e["qid"]):
                    u["active"] = None
                self.set_outcome(e["pid"], "RENEGE", wait_s=round(t - e["t"], 2))
                self.log(t, "RENEGE", u, detail=f"qid={e['qid']}")
            elif kind == "queue_tick":
                self._queue_tick_scheduled = False
                if any(e["state"] == "WAITING" for e in self.queue):
                    self.match_queue(t)
                    self.ensure_queue_tick(t)
            elif kind == "admin_push":
                waiting = [e for e in self.queue if e["state"] == "WAITING" and not e["boost"]]
                if waiting:
                    ranked = sorted(waiting, key=lambda x: self.queue_key(x, t))
                    idx = min(len(ranked) - 1, int(pl["u"] * len(ranked)))
                    chosen = ranked[idx]
                    chosen["boost"] = True
                    u = self.users[chosen["user"]]
                    self.log(t, "ADMIN_PUSH", u, detail=f"qid={chosen['qid']},rank_before={idx},wait_s={round(t - chosen['t'],1)}")
                    self.match_queue(t)
            elif kind == "walkin":
                q_waiting = sum(1 for e in self.queue if e["state"] == "WAITING")
                free_seats = [k for k in range(self.S) if self.seat_free(k, t, t + pl["dur_s"])]
                if free_seats:
                    k = free_seats[min(len(free_seats) - 1, int(pl["seat_u"] * len(free_seats)))]
                    bid = self.next_bid
                    self.next_bid += 1
                    b = Booking(bid=bid, user=None, seat=k, s=t, e=t + pl["dur_s"], status="IN_USE", src="WALKIN")
                    b.checkin_t = t
                    self.bookings[bid] = b
                    self.busy[k].append(b)
                    self.push(t + pl["dur_s"], "session_end", bid=bid)
                    self.log(t, "CRM_ENTRY", seat=k, bid=bid, detail="walkin")
                    if q_waiting > 0 and not self.cfg["admin"].get("walkin_respects_queue", False):
                        self.log(t, "WALKIN_BYPASSED_QUEUE", seat=k, bid=bid, detail=f"waiting={q_waiting}")
                    else:
                        self.log(t, "WALKIN", seat=k, bid=bid)

        # Finalize any remaining open bookings at horizon
        for b in list(self.bookings.values()):
            if not b.released:
                self.finalize(float(self.horizon), b, "DONE" if b.status == "IN_USE" else "CANCELLED", "HORIZON_END")

    def check_invariants(self) -> List[str]:
        violations = []
        by_seat: Dict[int, List[Booking]] = {k: [] for k in range(self.S)}
        for b in self.bookings.values():
            if b.e_book > b.s and b.status not in ("ABANDONED", "CANCELLED"):
                by_seat[b.seat].append(b)
        for k, lst in by_seat.items():
            lst.sort(key=lambda x: x.s)
            for i in range(len(lst) - 1):
                a, c = lst[i], lst[i + 1]
                if a.e_book + self.buf > c.s + 1e-6:
                    violations.append(f"OVERLAP seat={k} bid1={a.bid}({a.s:.1f}..{a.e_book:.1f}) bid2={c.bid}({c.s:.1f}..{c.e_book:.1f})")

        total_seat_s = sum(max(0.0, b.e_book - b.s) for b in self.bookings.values() if b.status not in ("ABANDONED", "CANCELLED"))
        if total_seat_s > self.S * (self.horizon + 7200) + 1e-3:
            violations.append(f"CAPACITY_EXCEEDED total_seat_s={total_seat_s} > {self.S * self.horizon}")
        return violations

    def write_outputs(self, out_dir: Path, schedule: Dict[str, Any]) -> None:
        out_dir.mkdir(parents=True, exist_ok=True)
        try:
            git_sha = subprocess.check_output(["git", "rev-parse", "--short", "HEAD"], stderr=subprocess.DEVNULL).decode().strip()
        except Exception:
            git_sha = "unknown"

        violations = self.check_invariants()
        meta = dict(
            mode="MODEL",
            git_sha=git_sha,
            tier=self.cfg.get("tier", "custom"),
            policy=self.policy,
            seed=self.cfg["seed"],
            slot_mode=self.cfg.get("slot_mode", "custom"),
            python=sys.version.split()[0],
            platform=platform.platform(),
            invariant_violations=violations,
            config=self.cfg,
        )
        (out_dir / "meta.json").write_text(json.dumps(meta, indent=2), encoding="utf-8")
        (out_dir / "schedule.json").write_text(json.dumps(schedule), encoding="utf-8")

        def write_csv(name: str, fieldnames: List[str], rows: List[Dict[str, Any]]) -> None:
            with open(out_dir / name, "w", newline="", encoding="utf-8") as f:
                w = csv.DictWriter(f, fieldnames=fieldnames)
                w.writeheader()
                for r in rows:
                    w.writerow({k: r.get(k, "") for k in fieldnames})

        write_csv("events.csv", ["t_s", "day", "hour", "event", "user", "persona", "seat", "booking_id", "detail", "queue_len"], self.events)
        write_csv("plans.csv", ["pid", "user", "persona", "day", "req_t", "start", "dur_req_s", "flash", "arr_rank", "policy", "outcome", "granted_s", "wait_s", "seat", "shown", "studied_s"], list(self.plan_outcomes.values()))
        write_csv("occupancy.csv", ["t_s", "day", "hour", "in_use", "away", "booked_not_arrived", "locked", "free", "queue_len"], self.occupancy)
        booking_rows = [
            dict(id=b.bid, user=b.user if b.user is not None else "WALKIN", seat=b.seat, s=round(b.s, 2), e_book=round(b.e_book, 2), status=b.status, src=b.src, studied_s=round(b.studied_s, 2))
            for b in self.bookings.values()
        ]
        write_csv("bookings.csv", ["id", "user", "seat", "s", "e_book", "status", "src", "studied_s"], booking_rows)
        if violations:
            raise AssertionError(f"Invariant violations detected: {violations[:5]}")


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--config", required=True)
    ap.add_argument("--tier", default="T100")
    ap.add_argument("--policy", default="FAIR", choices=["FCFS", "FAIR_PAPER", "FAIR"])
    ap.add_argument("--seed", type=int, default=None)
    ap.add_argument("--slot-mode", default=None, choices=["custom", "fixed"])
    ap.add_argument("--out", required=True)
    args = ap.parse_args()

    cfg = load_config(args.config, tier=args.tier, seed=args.seed, slot_mode=args.slot_mode)
    schedule = generate(cfg)
    sim = Simulator(cfg, schedule, policy=args.policy)
    sim.run()
    sim.write_outputs(Path(args.out), schedule)
    print(f"[MODEL] Completed {args.tier} / {args.policy} (seed={cfg['seed']}) -> {args.out} | events={len(sim.events)} bookings={len(sim.bookings)} violations=0")


if __name__ == "__main__":
    main()
