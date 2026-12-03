import http from 'k6/http';
import exec from 'k6/execution';
import { sleep } from 'k6';
import { Counter } from 'k6/metrics';

const stages = JSON.parse(open('./stages.json'));
const plans = JSON.parse(open('./plans.json'));
const tokens = JSON.parse(open('./tokens.json'));
const SEATS = JSON.parse(__ENV.SEAT_IDS || '[]');
const SCALE = Number(__ENV.SCALE || 48);

const won = new Counter('won');
const taken = new Counter('taken_409');
const shed = new Counter('shed_429');
const err5 = new Counter('err_5xx');

export const options = {
  scenarios: {
    replay: {
      executor: 'ramping-arrival-rate',
      startRate: 0,
      timeUnit: '1s',
      preAllocatedVUs: Number(__ENV.PRE_VUS || 200),
      maxVUs: Number(__ENV.MAX_VUS || 2000),
      stages,
    },
  },
};

export default function () {
  const p = plans[exec.scenario.iterationInTest % plans.length];
  const seat = SEATS[Math.floor(Math.pow(Math.random(), 2) * SEATS.length)];
  const tok = tokens[p.user] || tokens[String(p.user)] || '';
  const H = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${tok}`,
    'X-Persona': p.persona,
  };

  const lockBody = JSON.stringify({
    resourceType: 'SEAT',
    resourceId: seat,
    libraryId: __ENV.LIB_ID,
  });

  const r = http.post(`${__ENV.BASE_URL}/api/v1/resources/lock`, lockBody, {
    headers: H,
    tags: { persona: p.persona, endpoint: 'resources_lock' },
  });

  if (r.status === 200) {
    won.add(1);
    sleep(Math.max(0.05, p.think_s / SCALE));
    const lockToken = r.json('data.lockToken') || r.json('lockToken');
    const chk = http.post(
      `${__ENV.BASE_URL}/api/v1/bookings/checkout`,
      JSON.stringify({ lockToken, seatId: seat, libraryId: __ENV.LIB_ID }),
      { headers: H, tags: { persona: p.persona, endpoint: 'bookings_checkout' } }
    );

    if (__ENV.MODE === 'lifecycle' && chk.status === 200) {
      const bookingId = chk.json('data.bookingId') || chk.json('data.id');
      if (bookingId) {
        sleep(Math.max(0.05, 60 / SCALE));
        http.post(
          `${__ENV.BASE_URL}/api/v1/bookings/${bookingId}/temporary-out`,
          JSON.stringify({ reason: 'Sim Break', maxAwayMinutes: 15 }),
          { headers: H, tags: { persona: p.persona, endpoint: 'temporary_out' } }
        );
        sleep(Math.max(0.05, 120 / SCALE));
        http.post(
          `${__ENV.BASE_URL}/api/v1/bookings/${bookingId}/vacate-self`,
          '{}',
          { headers: H, tags: { persona: p.persona, endpoint: 'vacate_self' } }
        );
      }
    }
  } else if (r.status === 409) {
    taken.add(1);
  } else if (r.status === 429) {
    shed.add(1);
  } else if (r.status >= 500) {
    err5.add(1);
  }
}
