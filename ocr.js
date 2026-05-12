/**
 * ocr.js — rasterise a PDF page and run Tesseract.js OCR on it
 *
 * Called only when spellcheck.isReadable() returns false.
 */

const OCR_SCALE = 2.5; // higher scale → better OCR accuracy

let worker = null;

async function getWorker() {
  if (worker) return worker;
  worker = await Tesseract.createWorker('eng', 1, {
    logger: () => {}, // suppress verbose logs
  });
  return worker;
}

/**
 * Rasterise the pdf.js page to a canvas and run OCR.
 * Returns the raw text string (to be post-processed by AI correction).
 */
export async function ocrPage(page, onProgress) {
  onProgress?.('Rendering page for OCR…');

  const viewport = page.getViewport({ scale: OCR_SCALE });
  const canvas   = document.createElement('canvas');
  canvas.width   = viewport.width;
  canvas.height  = viewport.height;
  const ctx      = canvas.getContext('2d');

  await page.render({ canvasContext: ctx, viewport }).promise;

  onProgress?.('Running OCR…');
  const w = await getWorker();
  const { data } = await w.recognize(canvas);
  return data.text;
}

/** Clean up the Tesseract worker when done */
export async function terminateOCR() {
  if (worker) {
    await worker.terminate();
    worker = null;
  }
}
