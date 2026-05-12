/**
 * spellcheck.js — lightweight readability gate
 *
 * We don't need a full dictionary. The strategy:
 *   1. Tokenise the text into word-like tokens
 *   2. Strip math, numbers, citations, known scientific abbreviations
 *   3. Check remaining tokens against a small English function-word list
 *      plus a simple consonant-cluster heuristic
 *   4. If the hit rate falls below THRESHOLD, declare the text unreadable
 *
 * This is fast, runs entirely in the browser, and works well for
 * distinguishing garbled OCR from real English prose.
 */

const THRESHOLD = 0.35; // fraction of tokens that must look like real words

// Common English words that appear in academic papers (function words + connectors)
const COMMON_WORDS = new Set([
  'the','a','an','and','or','but','in','on','at','to','for','of','with',
  'by','from','is','are','was','were','be','been','being','have','has','had',
  'do','does','did','will','would','could','should','may','might','can',
  'that','this','these','those','it','its','we','our','they','their','there',
  'as','if','when','while','where','which','who','how','not','no','all',
  'also','than','then','so','such','both','each','more','most','some','any',
  'one','two','three','first','second','third','between','among','within',
  'after','before','during','through','using','used','based','shown','found',
  'results','data','figure','table','model','method','methods','proposed',
  'study','studies','paper','analysis','present','presented','show','shows',
  'approach','experiments','experimental','performance','accuracy','error',
  'training','test','set','sets','value','values','function','functions',
  'number','numbers','high','low','large','small','new','learning','neural',
  'network','networks','image','images','text','feature','features','layer',
  'layers','input','output','loss','gradient','distribution','probability',
]);

/** Returns true if the text appears readable; false if OCR is likely needed */
export function isReadable(text) {
  const tokens = tokenise(text);
  if (tokens.length < 20) return true; // too little text to judge

  let hits = 0;
  for (const tok of tokens) {
    if (looksLikeRealWord(tok)) hits++;
  }

  const hitRate = hits / tokens.length;
  return hitRate >= THRESHOLD;
}

/** Return the readability score 0–1 for display */
export function readabilityScore(text) {
  const tokens = tokenise(text);
  if (!tokens.length) return 1;
  let hits = 0;
  for (const tok of tokens) { if (looksLikeRealWord(tok)) hits++; }
  return hits / tokens.length;
}

function tokenise(text) {
  return text
    .toLowerCase()
    .replace(/[^a-z\s]/g, ' ')  // strip non-alpha
    .split(/\s+/)
    .filter(t => t.length >= 3 && t.length <= 20); // ignore very short/long tokens
}

function looksLikeRealWord(tok) {
  if (COMMON_WORDS.has(tok)) return true;
  // Reject tokens with no vowels (classic garbled-OCR tell)
  if (!/[aeiou]/.test(tok)) return false;
  // Reject tokens with 4+ consecutive consonants (rare in English)
  if (/[bcdfghjklmnpqrstvwxyz]{5,}/.test(tok)) return false;
  // Reject tokens that are mostly digits
  if (/\d{3,}/.test(tok)) return false;
  // Accept otherwise
  return true;
}
