import mapboxgl from 'https://cdn.jsdelivr.net/npm/mapbox-gl@2.15.0/+esm';
import * as d3 from 'https://cdn.jsdelivr.net/npm/d3@7.9.0/+esm';
import { parseTrip, buildTrafficIndex, computeStationTraffic, formatTime } from './traffic.js';

// Intended public browser token supplied by the account owner.
mapboxgl.accessToken = 'pk.eyJ1IjoicmpiYXNzaWciLCJhIjoiY213NWRiczVtMDZ4YjJ6b3BteTd1MjZnNSJ9.zNq-pegvwNT-Ykrb6YkD2A';
const map = new mapboxgl.Map({
  container: 'map',
  style: 'mapbox://styles/mapbox/streets-v12',
  center: [-71.09415, 42.36027],
  zoom: 12,
  minZoom: 5,
  maxZoom: 18,
});
map.addControl(new mapboxgl.NavigationControl({ showCompass: false }), 'top-right');

const svg = d3.select(map.getCanvasContainer()).append('svg').attr('class', 'station-overlay')
  .attr('aria-label', 'Bluebikes station markers');
const slider = document.querySelector('#time-slider');
const tooltip = document.querySelector('#station-tooltip');
const summary = document.querySelector('#data-summary');
const errors = new Set();
const flow = d3.scaleQuantize().domain([0, 1]).range(['#d87824', '#9460a4', '#2576ad']);
const number = d3.format(',');
let circles = svg.selectAll('circle');
let hoveredId = null;
let currentStations = new Map();

function showError(message) {
  errors.add(message);
  const alert = document.querySelector('#map-error');
  alert.hidden = false;
  alert.textContent = [...errors].join(' ');
}

map.on('error', event => {
  // Expose resource failures instead of leaving an unexplained blank map.
  showError(`Map resource error: ${event.error?.message ?? 'check your connection or Mapbox token.'}`);
});

function updatePositions() {
  circles.each(function(station) {
    const point = map.project([Number(station.lon), Number(station.lat)]);
    d3.select(this).attr('cx', point.x).attr('cy', point.y);
  });
}
for (const event of ['move', 'zoom', 'resize', 'moveend']) map.on(event, updatePositions);
map.on('movestart', hideTooltip);

function hideTooltip() {
  hoveredId = null;
  tooltip.hidden = true;
}

function renderTooltip(station) {
  document.querySelector('#tooltip-name').textContent = station.name;
  document.querySelector('#tooltip-total').textContent = `${number(station.totalTraffic)} total trips`;
  document.querySelector('#tooltip-departures').textContent = number(station.departures);
  document.querySelector('#tooltip-arrivals').textContent = number(station.arrivals);
}

function positionTooltip(event) {
  const box = tooltip.getBoundingClientRect();
  tooltip.style.left = `${Math.max(10, Math.min(event.clientX + 14, innerWidth - box.width - 10))}px`;
  tooltip.style.top = `${Math.max(10, Math.min(event.clientY + 14, innerHeight - box.height - 10))}px`;
}

async function addBikeLanes(id, url) {
  try {
    const data = await d3.json(url);
    if (data.type !== 'FeatureCollection' || !data.features.length) throw new Error('Empty lane dataset');
    map.addSource(id, { type: 'geojson', data });
    map.addLayer({
      id: `${id}-lanes`, type: 'line', source: id,
      ...(id === 'cambridge' ? { filter: ['!=', ['to-number', ['get', 'bike_fac']], 0] } : {}),
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: { 'line-color': '#269460', 'line-width': 2.5, 'line-opacity': 0.7 },
    });
  } catch {
    showError(`${id === 'boston' ? 'Boston' : 'Cambridge'} bike lanes could not load. Please reload.`);
  }
}

map.on('load', async () => {
  const laneLoading = Promise.all([
    addBikeLanes('boston', 'assets/boston-bike-lanes.geojson'),
    addBikeLanes('cambridge', 'assets/cambridge-bike-lanes.geojson'),
  ]);
  try {
    const [jsonData, trips] = await Promise.all([
      d3.json('https://dsc106.com/labs/lab07/data/bluebikes-stations.json'),
      d3.csv('https://dsc106.com/labs/lab07/data/bluebikes-traffic-2024-03.csv', parseTrip),
    ]);
    const stations = jsonData.data.stations;
    if (!stations.length || !trips.length || stations.some(s => !s.short_name || !Number.isFinite(Number(s.lon)) || !Number.isFinite(Number(s.lat)))) {
      throw new Error('Missing or invalid station/trip data');
    }
    const index = buildTrafficIndex(trips);
    const allStations = computeStationTraffic(stations, index);
    const radiusScale = d3.scaleSqrt().domain([0, d3.max(allStations, d => d.totalTraffic) || 1]).range([0, 25]);
    circles = svg.selectAll('circle').data(allStations, d => d.short_name).join('circle')
      .attr('tabindex', 0)
      .on('mouseenter', (event, station) => {
        hoveredId = station.short_name;
        renderTooltip(station);
        tooltip.hidden = false;
        positionTooltip(event);
      })
      .on('mousemove', positionTooltip)
      .on('mouseleave', hideTooltip)
      .on('focus', (event, station) => {
        hoveredId = station.short_name;
        renderTooltip(station);
        tooltip.hidden = false;
        const box = event.target.getBoundingClientRect();
        positionTooltip({ clientX: box.right, clientY: box.top });
      })
      .on('blur', hideTooltip);
    circles.append('title');

    function updateScatterPlot() {
      const timeFilter = Number(slider.value);
      const filteredStations = computeStationTraffic(stations, index, timeFilter);
      currentStations = new Map(filteredStations.map(s => [s.short_name, s]));
      const time = document.querySelector('#selected-time');
      time.hidden = timeFilter === -1;
      document.querySelector('#any-time').hidden = timeFilter !== -1;
      time.textContent = timeFilter === -1 ? '' : formatTime(timeFilter);
      time.dateTime = timeFilter === -1 ? '' : `${String(Math.floor((timeFilter % 1440) / 60)).padStart(2, '0')}:${String(timeFilter % 60).padStart(2, '0')}`;
      slider.setAttribute('aria-valuetext', timeFilter === -1 ? 'Any time' : `${formatTime(timeFilter)}, plus or minus one hour`);
      radiusScale.range(timeFilter === -1 ? [0, 25] : [3, 50]);
      circles = circles.data(filteredStations, d => d.short_name)
        .attr('r', d => d.totalTraffic === 0 ? 0 : radiusScale(d.totalTraffic))
        .attr('fill', d => flow(d.totalTraffic ? d.departures / d.totalTraffic : 0.5))
        .attr('tabindex', d => d.totalTraffic ? 0 : -1)
        .attr('aria-label', d => `${d.name}: ${number(d.totalTraffic)} trips, ${number(d.departures)} departures, ${number(d.arrivals)} arrivals`)
        .sort((a, b) => b.totalTraffic - a.totalTraffic);
      circles.select('title').text(d => `${d.name}\n${number(d.totalTraffic)} trips (${number(d.departures)} departures, ${number(d.arrivals)} arrivals)`);
      const eventCount = d3.sum(filteredStations, d => d.totalTraffic);
      summary.textContent = `${number(stations.length)} stations · ${number(eventCount)} station events${timeFilter === -1 ? ` · ${number(trips.length)} rides` : ''}`;
      if (hoveredId) renderTooltip(currentStations.get(hoveredId));
      updatePositions();
    }
    slider.disabled = false;
    slider.addEventListener('input', updateScatterPlot);
    updateScatterPlot();
    await laneLoading;
  } catch {
    summary.textContent = 'Trip data unavailable';
    showError('Station or trip data could not load. Check your connection and reload the page.');
  }
});
