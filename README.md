# Boston Bike Traffic

DSC 106 Lab 7: Mapbox GL JS 2.15.0 with a D3 7.9.0 SVG station overlay.

- Website: https://rjbassig.github.io/boston-bike-traffic/
- Portfolio: https://rjbassig.github.io/portfolio/projects/

## Run

Run `npm start` (or `python3 -m http.server 8766`) and open http://localhost:8766/. No npm dependencies or build step. Run `npm test` for the traffic-aggregation boundary checks.

## Use the map

Move **Filter by time** to compare traffic in the two-hour window around the selected Boston time. Move the slider all the way left to **(any time)** to reset to the full March 2024 dataset. Hover over a station or focus it with the keyboard to see its arrival and departure counts.

## Data and attribution

- Stations: https://dsc106.com/labs/lab07/data/bluebikes-stations.json — 453 stations under `data.stations`, with `short_name`, `lon`, `lat`, and `name`.
- Trips: https://dsc106.com/labs/lab07/data/bluebikes-traffic-2024-03.csv — 261,687 March 2024 rides. D3 fetches these two course-hosted datasets at runtime.
- Boston: https://bostonopendata-boston.opendata.arcgis.com/datasets/boston::existing-bike-network-2022.geojson — 3,166 features, saved unchanged in `assets/boston-bike-lanes.geojson`.
- Cambridge: https://data.cambridgema.gov/resource/9aey-9g9p.geojson?$limit=50000 — 671 features, saved unchanged in `assets/cambridge-bike-lanes.geojson`. This is the authoritative City of Cambridge Bike Facilities GeoJSON endpoint, linked from https://data.cambridgema.gov/Public-Works/Bike-Facilities/9aey-9g9p. The supplied plain-text lab did not retain a Cambridge dataset hyperlink. Features with `bike_fac = 0` (no existing facility) are excluded by the Mapbox layer filter; 543 existing-facility features remain. The city dictionary is https://www.cambridgema.gov/gis/gisdatadictionary/recreation/recreation_bikefacilities.

Lane snapshots were retrieved November 6, 2026 and are not a historical reconstruction of the March 2024 network. Local snapshots avoid repeated large municipal API requests and keep the project reproducible. Basemap and attribution are provided by Mapbox/OpenStreetMap.

## Counting and filtering

Trip IDs match station `short_name`, not the numeric `station_id`. Missing matches are not reassigned or fabricated: the supplied station snapshot accounts for 500,419 station events; 22,955 trip endpoints do not match a listed station. One ride can contribute two station events.

Timestamps have no timezone offset. They are parsed into Date objects using UTC solely as a container for Boston wall-clock fields; `getUTCHours()` and `getUTCMinutes()` keep the slider consistent for visitors in other timezones, including across daylight-saving transitions. These Date objects are not used as real UTC trip instants.

Following optional Step 5.4, arrivals and departures are counted independently by endpoint time. Two arrays of 1,440 minute buckets store station counts rather than duplicate trip objects. The filtered window is `[selected minute − 60, selected minute + 60)`, wrapping at midnight. Each bucket is visited once, avoiding duplicate counting. Slider 1440 is equivalent to 0. All times (`-1`) uses cached full totals. Test fixtures verify boundary inclusion/exclusion and restoration.

Circle radius uses a square-root scale with the full-data domain. Ranges match the lab: `[0,25]` for all times and `[3,50]` when filtered. Zero-traffic stations always have radius 0. Colors use a three-category quantize scale of departures / total traffic: orange for more arrivals, purple for balanced, blue for more departures. The legend uses the same colors. Native SVG titles and a custom hover/focus tooltip update with the current counts.

The public Mapbox browser token in `map.js` is intentionally client-visible and was supplied by the repository owner. No private credentials are stored in this repository.
