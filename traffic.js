// The CSV has Boston wall-clock timestamps without offsets. UTC is used only
// as a timezone-independent container for those clock fields, not as an instant.
export function parseTrip(trip) {
  const started_at = new Date(trip.started_at.replace(' ', 'T') + 'Z');
  const ended_at = new Date(trip.ended_at.replace(' ', 'T') + 'Z');
  if (!Number.isFinite(+started_at) || !Number.isFinite(+ended_at)) {
    throw new Error('Invalid trip timestamp');
  }
  return { ...trip, started_at, ended_at };
}

export function minutesSinceMidnight(date) {
  return date.getUTCHours() * 60 + date.getUTCMinutes();
}

function increment(counts, id, count = 1) {
  counts.set(id, (counts.get(id) ?? 0) + count);
}

export function buildTrafficIndex(trips) {
  const index = {
    departures: new Map(), arrivals: new Map(),
    departuresByMinute: Array.from({ length: 1440 }, () => new Map()),
    arrivalsByMinute: Array.from({ length: 1440 }, () => new Map()),
  };
  for (const trip of trips) {
    increment(index.departures, trip.start_station_id);
    increment(index.arrivals, trip.end_station_id);
    increment(index.departuresByMinute[minutesSinceMidnight(trip.started_at)], trip.start_station_id);
    increment(index.arrivalsByMinute[minutesSinceMidnight(trip.ended_at)], trip.end_station_id);
  }
  return index;
}

export function filterByMinute(buckets, minute) {
  const counts = new Map();
  // Half-open two-hour window, matching the lab's optimized slice approach.
  // Each minute is visited once, including when the window crosses midnight.
  for (let offset = -60; offset < 60; offset++) {
    const bucket = buckets[((minute + offset) % 1440 + 1440) % 1440];
    for (const [id, count] of bucket) increment(counts, id, count);
  }
  return counts;
}

export function computeStationTraffic(stations, index, timeFilter = -1) {
  const departures = timeFilter === -1 ? index.departures : filterByMinute(index.departuresByMinute, timeFilter);
  const arrivals = timeFilter === -1 ? index.arrivals : filterByMinute(index.arrivalsByMinute, timeFilter);
  return stations.map(station => {
    const leaving = departures.get(station.short_name) ?? 0;
    const entering = arrivals.get(station.short_name) ?? 0;
    return { ...station, departures: leaving, arrivals: entering, totalTraffic: leaving + entering };
  });
}

export function formatTime(minute) {
  const hours = Math.floor((minute % 1440) / 60);
  return `${hours % 12 || 12}:${String(minute % 60).padStart(2, '0')} ${hours < 12 ? 'AM' : 'PM'}`;
}
