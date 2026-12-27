// Turns the AI's stream of words into things to do: say a sentence, laugh, leave.
const ABBR = /\b(mr|mrs|ms|dr|st|vs|etc|e\.g|i\.e)\.$/i;
export const tidy = (s) => s.replace(/\*[^*]*\*/g, ' ').replace(/[*_#`~]/g, '').replace(/\p{Extended_Pictographic}|\u200d|\ufe0f/gu, '').replace(/\s*[\u2014\u2013]\s*/g, ', ').replace(/\s+/g, ' ').replace(/^[\s,;:]+/, '').trim();
const LAUGH = /^(laugh|laughs|laughter|laughing|chuckle|chuckles|giggle|giggles)\b/i, LEAVE = /^leaves?\b/i;

/** feed(text) and end() return a list of { say } | { laugh } | { leave }. Stops after `max` sentences. */
export class Splitter {
  constructor(max = 3) { this.max = max; this.buf = ''; this.n = 0; this.full = false; this.first = true; }
  feed(t) { this.buf += t; return this.take(false); }
  end() { return this.take(true); }
  take(last) {
    const out = [];
    const say = (s) => { const c = tidy(s); if (/[\p{L}\p{N}]/u.test(c) && this.n < this.max) { out.push({ say: c }); this.n++; this.first = false; } if (this.n >= this.max) this.full = true; };
    for (;;) {
      if (this.full) { const m = this.buf.match(/\[\s*leaves?\b[^\]]*\]/i); if (m) out.push({ leave: true }); if (m || last) this.buf = ''; return out; } // nothing more is said, but she may still leave
      // A closed [tag] or (stage direction) comes first if nothing that ends a sentence stands before it.
      const tag = this.buf.match(/[\[(]([^\])]*)[\])]/), stop = this.stop();
      if (tag && (stop < 0 || tag.index < stop)) {
        const before = this.buf.slice(0, tag.index); this.buf = this.buf.slice(tag.index + tag[0].length);
        if (tag[0][0] === '[' || LAUGH.test(tag[1])) { if (/\p{L}/u.test(before)) say(before); if (LAUGH.test(tag[1])) { if (!this.full) out.push({ laugh: true }); } else if (LEAVE.test(tag[1])) out.push({ leave: true }); }
        else this.buf = before + ' ' + this.buf;
        continue;
      }
      if (stop > 0) { const s = this.buf.slice(0, stop); this.buf = this.buf.slice(stop); say(s); continue; }
      if (last) { const s = this.buf.replace(/[\[(][^\])]*$/, ''); this.buf = ''; if (s.trim()) say(s); return out; }
      return out;
    }
  }
  /** Where the first finished sentence ends, or -1. A long first sentence may also break at a comma, so she starts sooner. */
  stop() {
    const re = /[.!?\u2026]+["'\u201d\u2019]?(?=\s)|\n+/g; let m;
    while ((m = re.exec(this.buf))) { const e = m.index + m[0].length, s = this.buf.slice(0, e); if (!/[\p{L}\p{N}]/u.test(s)) continue; if (m[0][0] === '.' && (ABBR.test(s) || /\b\p{Lu}\.$/u.test(s))) continue; return e; }
    return -1;
  }
}
