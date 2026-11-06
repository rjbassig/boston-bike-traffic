import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseTrip, buildTrafficIndex, computeStationTraffic, formatTime } from '../traffic.js';
const stations = [{ short_name: 'A' }, { short_name: 'B' }, { short_name: 'C' }];
const trip = (start, end, from = 'A', to = 'B') => parseTrip({
  started_at: `2024-03-05 ${start}:00`, ended_at: `2024-03-05 ${end}:00`, start_station_id: from, end_station_id: to,
});
test('all times, zero-traffic stations, and independent arrival/departure windows', () => {
  const index = buildTrafficIndex([trip('08:00', '10:30'), trip('07:00', '08:10'), trip('20:00', '20:10')]);
  const all = computeStationTraffic(stations, index);
  assert.deepEqual(all.map(s => [s.departures,s.arrivals,s.totalTraffic]), [[3,0,3],[0,3,3],[0,0,0]]);
  const morning = computeStationTraffic(stations, index, 480);
  assert.deepEqual(morning.map(s => [s.departures,s.arrivals]), [[2,0],[0,1],[0,0]]);
  assert.deepEqual(computeStationTraffic(stations,index),all);
});
test('midnight wraparound, half-open boundaries, no duplicate events, and 1440 equals 0', () => {
  const index=buildTrafficIndex([trip('23:00','23:59'),trip('00:00','00:59'),trip('01:00','01:01')]);
  const midnight=computeStationTraffic(stations,index,0);
  assert.equal(midnight[0].departures,2);assert.equal(midnight[1].arrivals,2);
  assert.deepEqual(computeStationTraffic(stations,index,1440),midnight);
});
test('clock fields are independent of viewer timezone and invalid dates fail', () => {
  assert.equal(trip('08:05','08:20').started_at.toISOString(),'2024-03-05T08:05:00.000Z');
  assert.throws(()=>parseTrip({started_at:'invalid',ended_at:'invalid'}));
  assert.equal(formatTime(0),'12:00 AM');assert.equal(formatTime(480),'8:00 AM');
  assert.equal(formatTime(1080),'6:00 PM');assert.equal(formatTime(1440),'12:00 AM');
});
