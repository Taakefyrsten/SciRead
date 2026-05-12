/**
 * figures.js — extract figures from a PDF page as canvas images
 *
 * Strategy:
 *  - Render the full page to a canvas at 2× scale
 *  - Find image objects via the operator list
 *  - Crop each image's bounding box from the rendered canvas
 *  - Pair with nearby caption text (lines starting with "Fig" / "Figure" / "Table")
 */

const SCALE = 2; // render scale for crisp crops

/**
 * Returns an array of figure objects for the page:
 *   { dataUrl: string, caption: string, pageNum: number, index: number }
 */
export async function extractFigures(page, pageNum, textBlocks) {
  const viewport = page.getViewport({ scale: SCALE });

  // Render full page to an offscreen canvas
  const canvas = document.createElement('canvas');
  canvas.width  = viewport.width;
  canvas.height = viewport.height;
  const ctx = canvas.getContext('2d');
  await page.render({ canvasContext: ctx, viewport }).promise;

  // Get the operator list to find image paint commands
  const opList = await page.getOperatorList();
  const OPS    = window.pdfjsLib.OPS;

  const imageBoxes = [];

  // Walk operator list looking for paintImageXObject / paintInlineImageXObject
  for (let i = 0; i < opList.fnArray.length; i++) {
    const fn = opList.fnArray[i];
    if (fn === OPS.paintImageXObject || fn === OPS.paintInlineImageXObject || fn === OPS.paintImageMaskXObject) {
      // The transform matrix is set by the most recent cm operator before this
      // We find it by looking back for a save/transform pair
      const matrix = findPrecedingMatrix(opList, i);
      if (!matrix) continue;

      const [a, b, c, d, e, f] = matrix;
      // Transform the unit square [0,0,1,1] through the CTM
      const corners = transformedCorners(a, b, c, d, e, f, viewport);
      if (!corners) continue;

      const { x, y, w, h } = corners;
      // Skip tiny images (likely inline icons or decorations)
      if (w < 60 || h < 40) continue;

      imageBoxes.push({ x, y, w, h, operatorIndex: i });
    }
  }

  if (!imageBoxes.length) return [];

  // Pull captions from text blocks
  const captions = textBlocks
    .filter(b => /^(fig(ure)?|table)\s*\.?\s*\d+/i.test(b.text))
    .map(b => b.text);

  // Crop each image box from the rendered canvas
  const figures = [];
  imageBoxes.forEach((box, idx) => {
    const cropCanvas = document.createElement('canvas');
    cropCanvas.width  = Math.round(box.w);
    cropCanvas.height = Math.round(box.h);
    const cropCtx = cropCanvas.getContext('2d');
    cropCtx.drawImage(canvas, Math.round(box.x), Math.round(box.y), Math.round(box.w), Math.round(box.h),
                               0, 0, Math.round(box.w), Math.round(box.h));

    const dataUrl = cropCanvas.toDataURL('image/png');
    const caption = captions[idx] || `Figure on page ${pageNum}`;
    figures.push({ dataUrl, caption, pageNum, index: idx });
  });

  return figures;
}

/** Walk backwards from operatorIndex to find the most recent 'transform' (cm) matrix */
function findPrecedingMatrix(opList, targetIdx) {
  const OPS = window.pdfjsLib.OPS;
  for (let i = targetIdx - 1; i >= Math.max(0, targetIdx - 20); i--) {
    if (opList.fnArray[i] === OPS.transform) {
      return opList.argsArray[i];
    }
  }
  return null;
}

/** Convert a PDF CTM to canvas pixel coordinates given the viewport */
function transformedCorners(a, b, c, d, e, f, viewport) {
  // PDF coordinates: y increases upward; viewport flips them
  const vt = viewport.transform; // [sx, 0, 0, -sy, tx, ty]

  // Apply viewport transform to the PDF CTM's translation (e, f)
  const sx = vt[0], sy = -vt[3], tx = vt[4], ty = vt[5];

  // Width/height in canvas pixels
  const w = Math.abs(a * sx);
  const h = Math.abs(d * sy);

  // Top-left corner in canvas space
  const x = e * sx + tx;
  const y = ty - (f * sy) - h;

  if (w <= 0 || h <= 0 || x < 0 || y < 0) return null;
  return { x, y, w, h };
}
