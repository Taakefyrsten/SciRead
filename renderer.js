/**
 * renderer.js — turn ordered text blocks and figures into HTML
 */

/**
 * Render text blocks into the text column element.
 * @param {HTMLElement} container
 * @param {Array<{text, isMath, isHeading}>} blocks
 */
export function renderText(container, blocks) {
  const fragment = document.createDocumentFragment();

  for (const block of blocks) {
    if (!block.text.trim()) continue;

    if (block.isMath) {
      const pre = document.createElement('pre');
      pre.className = 'math-block';
      pre.textContent = block.text;
      fragment.appendChild(pre);
    } else if (block.isHeading) {
      const h = document.createElement('div');
      h.className = 'section-heading';
      h.textContent = block.text;
      fragment.appendChild(h);
    } else {
      const p = document.createElement('p');
      p.innerHTML = inlineMath(escapeHtml(block.text));
      fragment.appendChild(p);
    }
  }

  container.appendChild(fragment);
}

/** Add a thin page-break rule between pages */
export function renderPageBreak(container) {
  const hr = document.createElement('hr');
  hr.className = 'page-break';
  container.appendChild(hr);
}

/**
 * Render figures into the figures column element.
 * @param {HTMLElement} container
 * @param {Array<{dataUrl, caption, pageNum, index}>} figures
 */
export function renderFigures(container, figures) {
  for (const fig of figures) {
    const card = document.createElement('div');
    card.className = 'figure-card';

    const label = document.createElement('div');
    label.className = 'fig-label';
    label.textContent = `Page ${fig.pageNum}`;

    const img = document.createElement('img');
    img.src = fig.dataUrl;
    img.alt = fig.caption;
    img.loading = 'lazy';

    const caption = document.createElement('div');
    caption.className = 'caption';
    caption.textContent = fig.caption;

    card.appendChild(label);
    card.appendChild(img);
    card.appendChild(caption);
    container.appendChild(card);
  }
}

/** Show a readability warning banner */
export function renderReadabilityWarning(container, score) {
  const warn = document.createElement('div');
  warn.className = 'readability-warn';
  warn.innerHTML = `⚠️ <span>Low text quality detected (score: ${Math.round(score * 100)}%). Running OCR to improve accuracy.</span>`;
  container.prepend(warn);
}

// ── Helpers ────────────────────────────────────────────────────────────────

function escapeHtml(str) {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

/** Wrap $...$ in a span for styling */
function inlineMath(str) {
  return str.replace(/\$([^$]+)\$/g, '<span class="math-inline">$$$1$$</span>');
}
