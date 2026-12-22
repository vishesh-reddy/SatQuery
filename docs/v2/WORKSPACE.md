# SatQuery 2.0 · Imagery workspace

## Start the app

From the repository root, with Docker Compose running, use

```sh
docker compose up -d --build --wait web
```

Open [the workspace](http://127.0.0.1:3000). Selecting the optional web service
starts its API and database dependencies. The original Flask project is separate.
Use `docker compose down` to stop this stack and preserve the database.
If you use a custom project name or ports, keep those settings on subsequent runs.
Defaults are SATQUERY_WEB_PORT=3000 and SATQUERY_PORT=8000.

1. Start with the Lena River Delta sample. Use the other thumbnails to change scenes.
2. Select the eyedropper and click the image. Check the pixel coordinates, RGB and hex value.
   Use the hand to resume panning. Click the percentage to reset zoom, or the corner brackets
   to fit all edges. Focus view hides the caption and surrounding panels.
3. Upload one JPEG, PNG or WebP. Inspection requires the local FastAPI process.
   Try a malformed file and check that the original scene stays open.
4. Only if you want hosted inference, follow [the server setup](README.md#hosted-inference-is-opt-in).
   In Compose, put SATQUERY_GROQ_KEY in the **root** ignored .env, then run
   `docker compose up -d --wait api web`. Check service settings in the UI.
   Never put secrets in a NEXT_PUBLIC variable.
5. Type or choose a question and press **Run analysis**. Ctrl/Cmd + Enter also submits.
   The entire scene is analyzed, independent of viewport, overlay or filter. The API
   creates a reduced preview for the provider. Review limitations before using an answer.
6. Save a correction, export JSON, or open History to fetch a run by ID. The full
   result lives in Postgres. Only the most recent 20 IDs and dates are cached per
   browser origin. Switching ports gives a separate list. An exported file contains
   the question and answer. Treat it as private.

## How the code works

| Component | Responsibility |
| --- | --- |
| [Workspace](../../apps/web/app/page.tsx) | Handles uploads, loading, errors and scene selection. Cancels superseded inspections and revokes temporary file URLs. |
| [Viewer](../../apps/web/components/Viewer.tsx) | Translates between displayed and source pixels. Dragging moves the image, zoom changes its scale. |
| [Histogram](../../apps/web/components/Histogram.tsx) | Uses browser Canvas to group red, green and blue intensities in 128 bins per channel on a downscaled preview. Click R, G or B to hide a curve. |
| [Inspector](../../apps/web/components/Inspector.tsx) | Presents the question and file details, checks configuration and submits only on explicit action. |
| [Dialogs](../../apps/web/components/Dialogs.tsx) | Shows setup, credits, history, answers and corrections. Results are rendered as text. |
| [API client](../../apps/web/lib/api.ts) and [server route](../../apps/web/app/backend/%5B...path%5D/route.ts) | The browser sends requests to the same site. Next.js forwards only the supported FastAPI paths and methods to the server URL. |

This is a private single-user development app bound to loopback. No user accounts or
public deployment are provided. The frontend has no hosted API keys. Inspection sends
the file to your configured backend. Storage is not required for inspection, but is
required for saving an analysis. History does not reconstruct the uploaded image.
Coordinates in the picker are original image pixels, starting at (0,0) in the upper left.
Neither color intensities nor model text are geospatial measurements. No crop,
georeferencing, water masks, vegetation indices or TIFF processing are implemented here.

## Develop and test

Use Node 24 and npm. Start the backend using `docker compose up -d --build --wait api`.
In apps/web run

```sh
npm ci
npm run dev
```

If the API is on a nondefault port, set SATQUERY_API_URL to its full HTTP origin
in the web server environment before starting. For a local optimized build use
`npm run build` followed by `npm start` instead of the dev server.
The Dockerfile uses Next.js standalone output and a non-root runtime.

In a second terminal in apps/web, with the site and API running, use

```sh
npm run check
npx playwright install chromium
npm test
```

Use PW_CHANNEL=chrome for an installed Chrome and SATQUERY_WEB_URL for a nondefault
web origin. The browser suite requires the actual local inspection service. It mocks
hosted inference, history and correction responses to avoid sending images to providers.
It checks CPU-only file validation, service setup, scene controls, analysis review and
several viewport sizes. The separate Python suite covers database round trips.

## Sample imagery

Three NASA Earth Observatory JPEG previews, served locally at 1800 px wide.
Dates and instruments come from the source captions, never from filenames or guesses.

| Scene and source | Credit | Source asset |
| --- | --- | --- |
| [Lena River Delta](https://science.nasa.gov/earth/earth-observatory/lena-river-delta-russia-7343/) | NASA/GSFC/MITI/ERSDAC/JAROS and the U.S./Japan ASTER Science Team | [Terra ASTER](https://assets.science.nasa.gov/dynamicimage/assets/science/esd/eo/images/imagerecords/7000/7343/lena_ast_2005197_lrg.jpg?w=1800) |
| [Great Exuma Island](https://science.nasa.gov/earth/earth-observatory/great-exuma-island-bahamas-86651/) | ISS Crew Earth Observations, NASA Johnson Space Center | [ISS044-E-18893](https://assets.science.nasa.gov/dynamicimage/assets/science/esd/eo/images/imagerecords/86000/86651/iss044e018893_lrg.jpg?w=1800) |
| [Yukon Delta](https://science.nasa.gov/earth/earth-observatory/yukon-delta-alaska-72762/) | NASA Earth Observatory, Jesse Allen and Robert Simmon, using USGS Landsat data | [Landsat 7](https://assets.science.nasa.gov/dynamicimage/assets/science/esd/eo/images/imagerecords/72000/72762/yukon_etm_2002265_lrg.jpg?w=1800) |

These examples illustrate the viewer. They are not benchmark labels and do not imply
endorsement by the imagery providers.
