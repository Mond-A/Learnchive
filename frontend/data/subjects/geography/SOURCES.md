# Geography data sources

- `world.geojson`, `china-provinces.geojson`: extracted and simplified from **Natural Earth** vector data (public domain).
  - Source: https://github.com/nvkelso/natural-earth-vector
  - Files: `geojson/ne_110m_admin_0_countries.geojson`, `geojson/ne_10m_admin_1_states_provinces.geojson`
  - Transformation: country/province feature subset, Chinese name fields retained, coordinate simplification for browser delivery.
- `china-provinces.geojson` additional units:
  - Hong Kong, Macao and Taiwan geometries are sourced from **geoBoundaries CHN ADM1** (public domain; source: Wikimedia Commons `China_blank_province_map.svg`).
  - Dataset: https://www.geoboundaries.org/api/current/gbOpen/CHN/ADM1/
  - License: Public Domain, per geoBoundaries metadata.
  - Transformation: appended as `CN-HK`, `CN-MO` and `CN-TW` with teaching metadata.
- `china-features.json`, `world-features.json`: small teaching feature lists with approximate coordinates; these are not official surveying data.
- `climates.json`: approximate teaching climate normals for eight Chinese cities, not operational weather data.

## Boundary limitation

The China dataset now contains 34 provincial-level units, including Hong Kong, Macao and Taiwan. It is a public-domain teaching dataset and must not be presented as an authoritative political or surveying map. A final boundary and map-management compliance review is still required before production release.

Natural Earth and geoBoundaries data are public domain; attribution and the upstream source are recorded here.
