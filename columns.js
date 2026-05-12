/**
 * columns.js — detect and order text blocks from a PDF page
 *
 * Strategy:
 *  1. Collect all text items from pdf.js with their x,y,width,height
 *  2. Find the page midpoint to distinguish left vs right column
 *  3. Sort items by (column, y) — left column first, top to bottom, then right
 *  4. Merge adjacent items into lines, then lines into paragraphs
 */

const COLUMN_GAP_THRESHOLD = 0.08; // fraction of page width treated as gutter

/**
 * Given a pdf.js page, return an ordered array of text blocks.
 * Each block: { text: string, isMath: boolean, isHeading: boolean }
 */
export async function extractOrderedBlocks(page) {
  const viewport = page.getViewport({ scale: 1 });
  const pageWidth = viewport.width;

  const textContent = await page.getTextContent();
  const items = textContent.items;

  if (!items.length) return [];

  // --- Build raw items with bounding boxes ---
  const raw = items
    .filter(item => item.str.trim().length > 0)
    .map(item => {
      const tx = item.transform;
      const x = tx[4];
      const y = viewport.height - tx[5]; // flip y: pdf origin is bottom-left
      const w = item.width;
      const h = item.height || 10;
      return { str: item.str, x, y, w, h, fontSize: Math.abs(tx[3]) };
    });

  if (!raw.length) return [];

  // --- Detect column split point ---
  // Histogram of x positions to find the largest gap in the middle third
  const midLeft  = pageWidth * 0.35;
  const midRight = pageWidth * 0.65;
  const midItems = raw.filter(i => i.x > midLeft && i.x < midRight);

  let splitX = pageWidth / 2; // default: centre
  if (midItems.length < 3) {
    // Single-column document — treat everything as one column
    splitX = pageWidth;
  } else {
    // Find the x gap in the middle region
    const xs = midItems.map(i => i.x).sort((a, b) => a - b);
    let maxGap = 0;
    let gapAt = splitX;
    for (let i = 1; i < xs.length; i++) {
      const gap = xs[i] - xs[i - 1];
      if (gap > maxGap) { maxGap = gap; gapAt = (xs[i] + xs[i - 1]) / 2; }
    }
    if (maxGap > pageWidth * COLUMN_GAP_THRESHOLD) splitX = gapAt;
    else splitX = pageWidth; // no clear gap → single column
  }

  // --- Assign column ---
  const withCol = raw.map(item => ({
    ...item,
    col: item.x < splitX ? 0 : 1,
  }));

  // --- Sort: column first, then top to bottom ---
  withCol.sort((a, b) => a.col - b.col || a.y - b.y);

  // --- Merge into lines (items whose y centroids are within ~3px) ---
  const lines = [];
  let currentLine = null;
  for (const item of withCol) {
    if (!currentLine || Math.abs(item.y - currentLine.y) > item.h * 0.6 || item.col !== currentLine.col) {
      currentLine = { y: item.y, h: item.h, col: item.col, parts: [item] };
      lines.push(currentLine);
    } else {
      currentLine.parts.push(item);
    }
  }

  // Sort parts within each line by x
  for (const line of lines) line.parts.sort((a, b) => a.x - b.x);

  // --- Merge lines into paragraphs ---
  // A new paragraph starts when: vertical gap > 1.5× line height, or font size changes significantly
  const blocks = [];
  let currentBlock = null;

  for (const line of lines) {
    const lineText = line.parts.map(p => p.str).join(' ').replace(/\s+/g, ' ').trim();
    const fontSize = line.parts[0].fontSize;
    const isMath   = looksLikeMath(lineText);
    const isHeading = !isMath && fontSize > 11 && lineText.length < 120 && /^[A-Z0-9]/.test(lineText);

    if (!currentBlock
      || line.col !== currentBlock.col
      || isMath !== currentBlock.isMath
      || isHeading !== currentBlock.isHeading
      || (line.y - (currentBlock.lastY + currentBlock.lastH)) > currentBlock.lastH * 1.6
    ) {
      currentBlock = { text: lineText, isMath, isHeading, col: line.col, lastY: line.y, lastH: line.h };
      blocks.push(currentBlock);
    } else {
      currentBlock.text += ' ' + lineText;
      currentBlock.lastY = line.y;
    }
  }

  return blocks.map(b => ({ text: b.text.replace(/\s+/g, ' ').trim(), isMath: b.isMath, isHeading: b.isHeading }));
}

/** Heuristic: does this string look like a LaTeX / math expression? */
function looksLikeMath(str) {
  const mathSignals = [/\$.*\$/, /\\[a-zA-Z]+{/, /\^{/, /_{/, /\\frac/, /\\sum/, /\\int/, /=.*[+\-*/]/];
  return mathSignals.some(re => re.test(str));
}
