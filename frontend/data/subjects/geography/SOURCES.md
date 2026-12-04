# Geography data sources

- `world.geojson`, `china-provinces.geojson`: extracted and simplified from **Natural Earth** vector data (public domain).
  - Source: https://github.com/nvkelso/natural-earth-vector
  - Files: `geojson/ne_110m_admin_0_countries.geojson`, `geojson/ne_10m_admin_1_states_provinces.geojson`
  - Transformation: country/province feature subset, Chinese name fields retained, coordinate simplification for browser delivery.
- `china-features.json`, `world-features.json`: small teaching feature lists with approximate coordinates; these are not official surveying data.
- `climates.json`: approximate teaching climate normals for eight Chinese cities, not operational weather data.

## Boundary limitation

The China dataset currently contains 31 provincial-level units and does **not** include Hong Kong, Macao or Taiwan. It must not be presented as an authoritative complete political map. A compliant map dataset and boundary review are required before production release, in line with applicable map-management requirements.

Natural Earth is public domain; attribution is not legally required but the upstream source is recorded here.
