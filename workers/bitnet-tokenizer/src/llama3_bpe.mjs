// Llama-3 byte-level BPE, as used by BitNet-b1.58-2B-4T. No dependencies.
// Uses the merge ranks stored in the GGUF (tokenizer.ggml.merges). Plain text only: strings such as
// "<|eot_id|>" are encoded as ordinary characters, never as control tokens.
const SPLIT = /(?:'[sS]|'[tT]|'[rR][eE]|'[vV][eE]|'[mM]|'[lL][lL]|'[dD])|[^\r\n\p{L}\p{N}]?\p{L}+|\p{N}{1,3}| ?[^\s\p{L}\p{N}]+[\r\n]*|\s*[\r\n]+|\s+(?!\S)|\s+/gu;

function byteAlphabet() {
  const out = new Array(256);
  let n = 0;
  for (let b = 0; b < 256; b++) {
    const printable = (b >= 33 && b <= 126) || (b >= 161 && b <= 172) || (b >= 174);
    out[b] = String.fromCodePoint(printable ? b : 256 + n++);
  }
  return out;
}

// Applies merges lowest rank first, leftmost first on ties. A linked list plus a binary heap keeps
// this O(n log n), so long text without spaces (Chinese, Japanese, URLs) stays fast.
function mergePiece(syms, ranks) {
  const n = syms.length;
  const next = new Int32Array(n), prev = new Int32Array(n);
  for (let i = 0; i < n; i++) { next[i] = i + 1 < n ? i + 1 : -1; prev[i] = i - 1; }
  const heap = []; // [rank, left index, left text, right text]
  const less = (a, b) => a[0] < b[0] || (a[0] === b[0] && a[1] < b[1]);
  const push = (i) => {
    const j = i < 0 ? -1 : next[i];
    if (j < 0) return;
    const rank = ranks.get(syms[i] + " " + syms[j]);
    if (rank === undefined) return;
    const item = [rank, i, syms[i], syms[j]];
    let k = heap.length;
    heap.push(item);
    while (k > 0) {
      const up = (k - 1) >> 1;
      if (!less(item, heap[up])) break;
      heap[k] = heap[up]; k = up;
    }
    heap[k] = item;
  };
  const pop = () => {
    const top = heap[0], last = heap.pop();
    if (heap.length) {
      let k = 0;
      for (;;) {
        let c = 2 * k + 1;
        if (c >= heap.length) break;
        if (c + 1 < heap.length && less(heap[c + 1], heap[c])) c++;
        if (!less(heap[c], last)) break;
        heap[k] = heap[c]; k = c;
      }
      heap[k] = last;
    }
    return top;
  };
  for (let i = 0; i + 1 < n; i++) push(i);
  while (heap.length) {
    const [, i, left, right] = pop();
    const j = next[i];
    if (syms[i] !== left || j < 0 || syms[j] !== right) continue; // stale entry
    syms[i] = left + right;
    syms[j] = null;
    next[i] = next[j];
    if (next[j] >= 0) prev[next[j]] = i;
    push(prev[i]);
    push(i);
  }
  return syms.filter((s) => s !== null);
}

export function makeBpeEncoder(tokens, merges) {
  if (!merges?.length) throw new Error("tokenizer merges missing: rebuild the index with browser/build_index.mjs");
  const vocab = new Map(), ranks = new Map();
  for (let i = 0; i < tokens.length; i++) vocab.set(tokens[i], i);
  for (let i = 0; i < merges.length; i++) ranks.set(merges[i], i);
  const alphabet = byteAlphabet();
  const utf8 = new TextEncoder();
  return function encode(text) {
    const ids = [];
    for (const piece of text.match(SPLIT) ?? []) {
      const chars = Array.from(utf8.encode(piece), (b) => alphabet[b]);
      const whole = vocab.get(chars.join(""));
      if (whole !== undefined) { ids.push(whole); continue; }
      const syms = mergePiece(chars, ranks);
      for (const s of syms) {
        const id = vocab.get(s);
        if (id === undefined) throw new Error("tokenizer: unknown piece " + JSON.stringify(s));
        ids.push(id);
      }
    }
    return ids;
  };
}
