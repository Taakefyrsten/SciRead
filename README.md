# SciRead

A browser-based tool that makes scientific PDFs readable. No server required — everything runs client-side.

## How it works

```
PDF input
├── Text pipeline
│   ├── Column detection    (left → right block ordering)
│   ├── LaTeX/math parsing  (equations preserved as blocks)
│   ├── Spell check gate    (dictionary hit-rate heuristic)
│   │   ├── Readable → render directly
│   │   └── Garbled → OCR (Tesseract.js) → render
│   └── HTML text column
└── Figure pipeline
    ├── Image extraction    (pdf.js operator list)
    ├── Caption pairing     (nearest "Figure N" text)
    └── HTML figures column
```

The two columns render side-by-side in the browser — text on the left, figures on the right.

## Running locally

```bash
# Any static file server works
npx serve .
# or
python -m http.server
```

Then open `http://localhost:3000` (or whichever port) and drop a PDF.

## Deploying to GitHub Pages

1. Push this repo to GitHub
2. Go to **Settings → Pages → Source → Deploy from a branch**
3. Select `main` / `(root)` and save

The site will be live at `https://<username>.github.io/<repo>/`.

## Dependencies (all loaded from CDN — no build step)

| Library | Purpose |
|---|---|
| [PDF.js 3.11](https://mozilla.github.io/pdf.js/) | Parse and render PDF pages |
| [Tesseract.js 5](https://tesseract.projectnaptha.com/) | In-browser OCR (only when needed) |

## Project structure

```
sciread/
├── index.html          # Entry point
└── src/
    ├── main.js         # Pipeline orchestration
    ├── columns.js      # Column detection & text ordering
    ├── figures.js      # Figure extraction
    ├── spellcheck.js   # Readability gate
    ├── ocr.js          # Tesseract.js wrapper
    ├── renderer.js     # HTML rendering
    └── style.css       # Styles
```

## Current limitations & next steps

- **Column detection** uses a midpoint heuristic — works well for standard two-column papers, may struggle with complex layouts (3-column, mixed, tables spanning columns)
- **Figure extraction** relies on pdf.js operator lists — embedded vector figures won't be captured, only raster images
- **OCR** loads Tesseract's English model (~10 MB) on first use; subsequent pages reuse the same worker
- **LaTeX rendering** is not yet wired up — equations display as raw LaTeX strings (MathJax integration is a natural next step)
- **AI correction** after OCR is stubbed — hook in an API call in `ocr.js` to clean up Tesseract output

## Architecture decisions

**Why split figures and text into separate columns from the start?**
Figures are the main reason column ordering fails — their bounding boxes interrupt the natural top-to-bottom text flow. Separating them early turns the ordering problem into a simpler 1D sort.

**Why spell-check before OCR?**
PDF text extraction is free and fast. OCR is expensive. The spell check hit-rate heuristic (targeting >35% recognisable tokens) reliably identifies garbled embedded text without running Tesseract on every page.

**Why no build step?**
The goal is a project you can fork, clone, and open in a browser with `python -m http.server`. Native ES modules + CDN imports keep the barrier to contribution as low as possible.
