# SatQuery 2.0 · Product brief

**Primary user** — a remote-sensing analyst screening images for evidence of
surface water. They need to know what a scene supports, what it cannot show,
and which evidence to collect next. This is an exploratory tool, not an
emergency warning service.

## First workflow

1. Inspect a scene locally. Verify format and dimensions before sharing it.
2. Ask a suitability question such as "Can this image support a flood assessment?"
3. Read a qualitative interpretation. Record a correction against the actual run.
4. Later, overlay a water mask, compare to a dated reference and inspect the
   supporting measurements. The first release does not compute flood extent.

| Input | Phase 2 behaviour | Later milestone |
| --- | --- | --- |
| Single JPEG, PNG or WebP | Validate and inspect locally. Optional hosted interpretation | Compare interpretation with specialist output |
| GeoTIFF, multispectral data | Reject explicitly | Read bands, CRS, nodata, acquisition time and footprint |
| Image pair | Reject explicitly | Align, mask clouds and compare matched seasons |
| Location only | No inference from filenames or screen defaults | Search a STAC catalogue with explicit bounds and dates |

Phase 2 is single-user and location independent. Treat the first India case
study (a Hyderabad reservoir) as a demonstration only after imagery, dates,
reference labels and licensing are verified. Keep it separate from benchmark data.
Never infer flood damage from a water mask alone.

## Research and evaluation protocol

- Start with the [Sen1Floods11 manifest](https://github.com/cloudtostreet/Sen1Floods11/blob/master/docs/README.md).
  Record version, attribution, license, checksums, chip IDs and event IDs.
  Use the hand-labelled water/no-water subset. Exclude invalid pixels.
- Reproduce the published split, then report a separate event-held-out test.
  Check overlap before training. Fit preprocessing on training data only.
  Compare Sentinel-1 VH Otsu thresholding to a two-channel U-Net on the same
  valid pixels. Report water IoU, precision, recall and per-event failures.
  Freeze thresholds on validation data. No benchmark scores exist yet.
- For an optical track, align valid bands and preprocessing before evaluating
  [Prithvi with TerraTorch](https://github.com/NASA-IMPACT/Prithvi-EO-2.0).
  Keep optical and radar comparisons distinct. Record model, hardware and latency.
- For text, freeze a review set of clear, cloudy, unsuitable and ambiguous scenes.
  Have reviewers label answerability and supported claims before inference.
  Compare the same questions with memory disabled and with curated feedback.
  Clear memory between runs, never ingest test answers, and report unsupported
  claims per answer, correct abstention rate, p95 latency, failures and cost.
- Publish sample counts, uncertainty, failure examples and reproducible commands
  with any results. Do not publish private imagery, keys or raw user prompts.

## GitHub development backlog

| Order | Deliverable | Acceptance check |
| --- | --- | --- |
| P0 · foundation | API, PostGIS, isolated providers, tests | A clean checkout can inspect a real image without keys and run the offline suite |
| P0 · frontend | Upload, preview, review and error states | Uses the OpenAPI contract and real inspection data. No invented telemetry |
| P1 · raster | Georeferenced input and quality checks | Known fixture reproduces bounds and ignores nodata. Missing bands disable indices |
| P1 · ML | Water segmentation and model card | Baseline and trained model reproducible on identical test IDs |
| P1 · evidence | Typed tools and map overlays | Every reported area links to a versioned mask and projected measurement |
| P2 · memory | Location and time filters, annotations | Unrelated events and unapproved feedback never enter a test prompt |
| P2 · release | Access control, quotas, retention, tracing | Cross-user isolation and failure tests pass before external deployment |

Use the table as the branch backlog. A row describes a target, not a shipped feature.
