import sys
from pathlib import Path
import yaml

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from eduglobin_sim import Booking, Simulator, generate, load_config


def make_cfg():
    cfg = load_config(Path(__file__).resolve().parents[1] / "scenario.yaml")
    cfg = dict(cfg)
    cfg["seats"] = 4
    cfg["population"] = 20
    cfg["days"] = 1
    return cfg


def test_seat_free_respects_buffer_on_both_sides():
    cfg = make_cfg()
    sim = Simulator(cfg, {"users": [], "plans": [], "admin_events": []}, policy="FAIR")
    sim.busy[0].append(Booking(bid=1, user=0, seat=0, s=1000.0, e=4600.0, status="BOOKED", src="DIRECT"))
    buf = cfg["buffer_minutes"] * 60  # 300s

    # Touching inside buffer on left or right -> False
    assert not sim.seat_free(0, 750.0, 1000.0)
    assert not sim.seat_free(0, 4600.0, 5000.0)
    assert not sim.seat_free(0, 4600.0 + buf - 1, 6000.0)

    # Clear outside buffer on both sides -> True
    assert sim.seat_free(0, 400.0, 1000.0 - buf)
    assert sim.seat_free(0, 4600.0 + buf, 6000.0)


def test_seat_window_returns_longest_fit_and_zero_when_blocked():
    cfg = make_cfg()
    sim = Simulator(cfg, {"users": [], "plans": [], "admin_events": []}, policy="FAIR")
    buf = cfg["buffer_minutes"] * 60  # 300s
    sim.busy[0].append(Booking(bid=1, user=0, seat=0, s=1000.0, e=2000.0, status="IN_USE", src="DIRECT"))
    sim.busy[0].append(Booking(bid=2, user=1, seat=0, s=5000.0, e=7000.0, status="BOOKED", src="DIRECT"))

    assert sim.seat_window(0, 1500.0) == 0
    assert sim.seat_window(0, 2100.0) == 0  # within trailing buffer of bid=1
    assert sim.seat_window(0, 2000.0 + buf) == (5000.0 - buf) - (2000.0 + buf)
    assert sim.seat_window(0, 7000.0 + buf) > 1e9


def test_fair_paper_inversion_vs_fair_score_ordering():
    cfg = make_cfg()
    u_good = {"id": 0, "persona": "REGULAR", "exam_days": None, "shown": 10, "booked": 10, "usage_s": []}
    u_absent = {"id": 1, "persona": "CHRONIC_NOSHOW", "exam_days": None, "shown": 0, "booked": 10, "usage_s": []}

    sim_paper = Simulator(cfg, {"users": [u_good.copy(), u_absent.copy()], "plans": [], "admin_events": []}, policy="FAIR_PAPER")
    # FAIR_PAPER uses (1 - A), which wrongly scores absent user HIGHER than reliable user
    assert sim_paper.score(sim_paper.users[1], 0.0, 0) > sim_paper.score(sim_paper.users[0], 0.0, 0)

    sim_fair = Simulator(cfg, {"users": [u_good.copy(), u_absent.copy()], "plans": [], "admin_events": []}, policy="FAIR")
    # FAIR uses +A and subtracts 7-day usage -> reliable user scores HIGHER than absent user
    assert sim_fair.score(sim_fair.users[0], 0.0, 0) > sim_fair.score(sim_fair.users[1], 0.0, 0)


def test_temp_out_allowance_hour_based_and_caps():
    cfg = make_cfg()
    sim = Simulator(cfg, {"users": [], "plans": [], "admin_events": []}, policy="FAIR")
    # 2h booking -> 2 * 15 = 30 min session allowance
    b2 = Booking(bid=1, user=0, seat=0, s=0.0, e=7200.0, status="IN_USE", src="DIRECT")
    assert sim.allowed_out_s(b2) == 30 * 60
    b2.away_total = 20 * 60
    assert sim.allowed_out_s(b2) == 10 * 60

    # 8h booking -> capped at max_total_min (90m), single break capped at max_single_min (30m)
    b8 = Booking(bid=2, user=1, seat=1, s=0.0, e=8 * 3600.0, status="IN_USE", src="DIRECT")
    assert sim.allowed_out_s(b8) == 30 * 60


def test_overstay_physically_blocks_seat_until_vacate():
    cfg = make_cfg()
    sim = Simulator(cfg, {"users": [], "plans": [], "admin_events": []}, policy="FAIR")
    b = Booking(bid=1, user=0, seat=0, s=1000.0, e=4600.0, status="IN_USE", src="DIRECT")
    sim.busy[0].append(b)
    # Overstay sets effective end to INF
    b.e_eff = float("inf")
    assert sim.seat_window(0, 5000.0) == 0
    assert not sim.seat_free(0, 6000.0, 9000.0)
    # Vacate resets e_eff to actual vacate time
    b.e_eff = 5200.0
    assert sim.seat_free(0, 5200.0 + cfg["buffer_minutes"] * 60, 8000.0)


def test_queue_best_fit_partial_grant_and_admin_boost_ordering():
    cfg = make_cfg()
    users = [
        {"id": 0, "persona": "REGULAR", "exam_days": None, "shown": 5, "booked": 5, "usage_s": [], "active": None},
        {"id": 1, "persona": "REGULAR", "exam_days": None, "shown": 5, "booked": 5, "usage_s": [], "active": None},
    ]
    sim = Simulator(cfg, {"users": users, "plans": [], "admin_events": []}, policy="FCFS")
    # Seat 0 free for 3600s before next booking; Seat 1 free for 12000s; Seat 2 & 3 blocked
    buf = cfg["buffer_minutes"] * 60
    sim.busy[0].append(Booking(bid=10, user=0, seat=0, s=3600.0 + buf, e=10000.0, status="BOOKED", src="DIRECT"))
    sim.busy[1].append(Booking(bid=11, user=0, seat=1, s=12000.0 + buf, e=20000.0, status="BOOKED", src="DIRECT"))
    sim.busy[2].append(Booking(bid=12, user=0, seat=2, s=0.0, e=20000.0, status="IN_USE", src="DIRECT"))
    sim.busy[3].append(Booking(bid=13, user=0, seat=3, s=0.0, e=20000.0, status="IN_USE", src="DIRECT"))

    # Entry 0 joined earlier, Entry 1 joined later WITH admin boost -> Entry 1 must be matched first
    # Entry 1 wants 3600s -> tightest fit is Seat 0 (window 3600s)!
    # Entry 0 wants 15000s -> gets Seat 1 with partial grant (12000s)
    e0 = {"qid": 1, "user": 0, "pid": None, "t": 10.0, "dur": 15000.0, "state": "WAITING", "boost": False, "accept": True, "offer_delay": 10.0, "q_show": True}
    e1 = {"qid": 2, "user": 1, "pid": None, "t": 20.0, "dur": 3600.0, "state": "WAITING", "boost": True, "accept": True, "offer_delay": 10.0, "q_show": True}
    sim.queue.extend([e0, e1])
    sim.match_queue(0.0)

    assert e1["state"] == "OFFERED" and e1["offered_seat"] == 0 and e1["granted"] == 3600.0
    assert e0["state"] == "OFFERED" and e0["offered_seat"] == 1 and e0["granted"] == 12000.0


def test_determinism_same_seed_same_schedule():
    cfg = make_cfg()
    s1 = generate(cfg)
    s2 = generate(cfg)
    assert s1["plans"] == s2["plans"]
    assert s1["admin_events"] == s2["admin_events"]
