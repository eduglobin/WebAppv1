# EduGlobin 72-Hour Simulation & Load-Test Harness (`sim/`)

## Distinction Between `MODEL` and `MEASURED`
- **`MODEL`** (Layer A): Discrete-event virtual-clock simulation (`sim/eduglobin_sim.py`). Evaluates allocation policies (`FCFS`, `FAIR_PAPER`, `FAIR`), queue behaviour, overstay physical blocking, temporary-out allowances, admin interventions, and 72-hour fairness invariants.
- **`MEASURED`** (Layer B): Real HTTP replay against the Spring Boot backend (`sim/k6_replay.js` via `k6`) + Postgres integrity/audit SQL (`sim/audit_coverage.sql`). Measures HTTP p50/p95/p99 latency, 409/429/5xx rates, and DB double-booking invariants.

---

## Quick Start

### 1. Run Unit Tests
```bash
pytest sim/tests -v
```

### 2. Layer A — Single 72h Run & Analysis (`MODEL`)
```bash
python sim/eduglobin_sim.py --config sim/scenario.yaml --tier T100 --policy FAIR --out results/x
python sim/analyze.py results/x
```
Outputs `results/x/{meta.json, schedule.json, events.csv, plans.csv, occupancy.csv, bookings.csv, metrics.json}` and 4 plots under `results/x/plots/`.

### 3. Layer A — 10-Seed Policy Comparison (`MODEL`)
```bash
python sim/compare.py --config sim/scenario.yaml --tiers T15 T100 T2000 --seeds 10 --out results/compare
```

### 4. Layer B — Backend `sim` Profile Hooks & k6 Replay (`MEASURED`)
Start the backend with `--spring.profiles.active=sim` (enables `SimClockConfig` and `/sim/reset`, `/sim/seed`, `/sim/tokens`):
```bash
java -Dspring.profiles.active=sim -Dsim.time-scale=48 -Dsim.job.delay.ms=1250 -jar backend/build/libs/eduglobin-backend.jar
```
Export k6 stages & plans from `schedule.json`, seed tokens, and run `k6`:
```bash
# Stress run (72h in 90 real minutes, SCALE=48)
python sim/export_k6.py --schedule results/x/schedule.json --out results/x_k6 --scale 48
k6 run --out json=results/x_k6/k6_raw.json -e BASE_URL=http://localhost:8080 -e LIB_ID=<LIB_UUID> -e SEAT_IDS='["<SEAT_UUID>",...]' -e SCALE=48 sim/k6_replay.js

# 2-Minute Live Presentation Demo (72h in 120 real seconds, SCALE=2160)
python sim/export_k6.py --schedule results/x/schedule.json --out results/x_k6_2m --scale 2160
k6 run -e BASE_URL=http://localhost:8080 -e LIB_ID=<LIB_UUID> -e SEAT_IDS='["<SEAT_UUID>",...]' -e SCALE=2160 sim/k6_replay.js
```

### 5. Post-Run DB Audit & Coverage Check
```bash
psql "$SUPABASE_DB_URL" -f sim/audit_coverage.sql
```
See [`sim/coverage_report.md`](coverage_report.md) for verified endpoints, `MISSING` features, and audit gaps.

---

## Experiment Matrix Checklist
- [x] Layer A: `T15` × `{FCFS, FAIR_PAPER, FAIR}` × 10 seeds (`custom`)
- [x] Layer A: `T100` × `{FCFS, FAIR_PAPER, FAIR}` × 10 seeds (`custom`)
- [ ] Layer A: `T2000` × `{FCFS, FAIR_PAPER, FAIR}` × 10 seeds (`custom`)
- [ ] Layer A: `slot_mode: fixed` sweep (`T15, T100, T2000`)
- [ ] Layer B: `T100` & `T2000` × `FAIR` × `SCALE=48` (72h in 90m) + `SCALE=1` rate-faithful 06:00 flash window
