# Street extracts

© [OpenStreetMap contributors](https://www.openstreetmap.org/copyright). Adapted from the [Protomaps Basemap](https://docs.protomaps.com/basemaps/downloads), build 20261227, zoom 15. This directory's geographic database is provided under the [Open Database License 1.0](https://opendatacommons.org/licenses/odbl/1-0/).

[Download the data used in the game](https://airplane.sectools.tw/tiles/streets/). The geography is simplified for an entertainment simulation. It must not be used for navigation.

## Build

Run with Python 3.9+ and curl. Use a temporary directory outside the repository for the download cache. The included extracts are ready to serve. Newer daily builds can be used when the original input archive expires. Review landmark alignment after updating the source archive.

```sh
python3 -m venv /tmp/airplane-streets
/tmp/airplane-streets/bin/python -m pip install mapbox-vector-tile==2.2.0 shapely==2.0.7 numpy==2.0.2 pmtiles==3.8.2 mapbox-earcut==1.0.3
/tmp/airplane-streets/bin/python scripts/build_streets.py /tmp/airplane-streets/cache --version 20261227
```

Use `--area Taipei` for an individual area. Change the date in the data page and both street modules when publishing a new archive version. Run `node --test scripts/*.test.mjs` to check every polygon index and the coverage of the route network.

## Layout

- `areas.json` maps region ID to WGS84 longitude, latitude and radius in projected metres. Each ID corresponds to a JSON file with the same name.
- The local coordinate system uses the game's fixed projection, east and south positive. Divide coordinate integers by two for metres relative to the region centre. Longitude degrees use 111320 × cos(30°) metres. Latitude degrees use 110540 metres.
- `buildings` rows contain roof elevation above ground in decimetres (negative values indicate inferred or adjusted heights, take the absolute value), minimum elevation in decimetres, interleaved X/Z coordinates, hole start indices and triangular roof indices. Heights supplied by the basemap may also be approximations. Footprints include building parts. The same structure may be present in two overlapping areas. A footprint count is not a building count.
- `roads` rows contain visual width in metres, flags (1 for rail, 2 for a bridge) and interleaved X/Z coordinates. Paths include roads, railway lines and footpaths. Tunnels are excluded.
- `cover` rows contain a surface code and polygon rings with the outer boundary first. Codes 0 through 6 represent water, green spaces, woodland, fields, sand, hard surfaces and public grounds.
- Source tiles are stitched, clipped and simplified. Small features are filtered by distance, building parts are reconciled with parent buildings, and a few landmarks use game models. Heights missing from the source are estimated from area. Street widths, lighting, façade colours, trees and roof details are interpretive. Simulated runway and approach areas have additional exclusions at render time.
