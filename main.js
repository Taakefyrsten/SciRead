/**
 * main.js — orchestrate the SciRead pipeline
 *
 * Pipeline per page:
 *   1. Column detection  → ordered text blocks
 *   2. Figure extraction → images + captions
 *   3. Spell check       → readable?
 *      yes → render text blocks directly
 *      no  → OCR → AI correction → render
 */

import { extractOrderedBlocks } from './columns.js';
import { extractFigures }       from './figures.js';
import { isReadable, readabilityScore } from './spellcheck.js';
import { ocrPage, terminateOCR } from './ocr.js';
import { renderText, renderPageBreak, renderFigures, renderReadabilityWarning } from './renderer.js';

// ── PDF.js setup ────────────────────────────────────────────────────────────
const pdfjsLib = window.pdfjsLib;
pdfjsLib.GlobalWorkerOptions.workerSrc =
  'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';

// ── DOM refs ────────────────────────────────────────────────────────────────
const fileInput    = document.getElementById('file-input');
const emptyState   = document.getElementById('empty-state');
const reader       = document.getElementById('reader');
const statusText   = document.getElementById('status-text');
const progressBar  = document.getElementById('progress-bar');
const ocrBadge     = document.getElementById('ocr-badge');
const textContent  = document.getElementById('text-content');
const figuresContent = document.getElementById('figures-content');
const dropOverlay  = document.getElementById('drop-overlay');

// ── File input ───────────────────────────────────────────────────────────────
fileInput.addEventListener('change', e => {
  const file = e.target.files[0];
  if (file) processPDF(file);
});

// ── Drag and drop ────────────────────────────────────────────────────────────
document.addEventListener('dragover', e => { e.preventDefault(); dropOverlay.classList.remove('hidden'); });
document.addEventListener('dragleave', e => { if (!e.relatedTarget) dropOverlay.classList.add('hidden'); });
document.addEventListener('drop', e => {
  e.preventDefault();
  dropOverlay.classList.add('hidden');
  const file = e.dataTransfer.files[0];
  if (file?.type === 'application/pdf') processPDF(file);
});

// ── Main pipeline ────────────────────────────────────────────────────────────
async function processPDF(file) {
  // Reset UI
  textContent.innerHTML = '';
  figuresContent.innerHTML = '';
  ocrBadge.classList.add('hidden');
  emptyState.classList.add('hidden');
  reader.classList.remove('hidden');
  setProgress(0, `Loading ${file.name}…`);

  let needsOCR = false;

  try {
    const arrayBuffer = await file.arrayBuffer();
    const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
    const numPages = pdf.numPages;

    // First pass: collect all text to run spell check on the whole doc
    setProgress(5, 'Checking text quality…');
    let allText = '';
    const pageTextBlocks = [];

    for (let p = 1; p <= numPages; p++) {
      const page   = await pdf.getPage(p);
      const blocks = await extractOrderedBlocks(page);
      pageTextBlocks.push({ page, blocks });
      allText += blocks.map(b => b.text).join(' ');
    }

    const score = readabilityScore(allText);
    needsOCR = !isReadable(allText);

    if (needsOCR) {
      ocrBadge.classList.remove('hidden');
      renderReadabilityWarning(textContent, score);
    }

    // Second pass: render page by page
    for (let i = 0; i < pageTextBlocks.length; i++) {
      const { page, blocks } = pageTextBlocks[i];
      const pageNum = i + 1;
      const pct = 10 + Math.round((i / pageTextBlocks.length) * 85);

      setProgress(pct, `Processing page ${pageNum} of ${pageTextBlocks.length}…`);

      let textBlocks = blocks;

      if (needsOCR) {
        setProgress(pct, `OCR on page ${pageNum}…`);
        const rawOCR = await ocrPage(page, msg => setProgress(pct, msg));
        // Split OCR output into paragraph-like blocks
        textBlocks = rawOCR
          .split(/\n{2,}/)
          .map(t => t.replace(/\n/g, ' ').trim())
          .filter(t => t.length > 10)
          .map(t => ({ text: t, isMath: false, isHeading: false }));
      }

      // Extract figures for this page
      const figures = await extractFigures(page, pageNum, blocks);

      // Render
      if (i > 0) renderPageBreak(textContent);
      renderText(textContent, textBlocks);
      renderFigures(figuresContent, figures);
    }

    setProgress(100, `Done — ${numPages} page${numPages > 1 ? 's' : ''} processed`);
    await terminateOCR();

  } catch (err) {
    console.error(err);
    setProgress(100, `Error: ${err.message}`);
  }
}

function setProgress(pct, message) {
  progressBar.style.width = pct + '%';
  statusText.textContent  = message;
}
