// Plays 24 kHz PCM pushed from the page. Two outputs: 0 = what is heard, 1 = the same audio `lookMs` earlier, for the mouth.
class PcmPlayer extends AudioWorkletProcessor {
  constructor(o) {
    super();
    const p = o.processorOptions || {};
    this.cap = sampleRate * 90; this.ring = new Float32Array(this.cap);
    this.start = Math.round((p.startMs ?? 120) * sampleRate / 1000);
    this.look = Math.round((p.lookMs ?? 0) * sampleRate / 1000);
    this.fade = Math.round((p.fadeMs ?? 12) * sampleRate / 1000);
    this.w = 0; this.r = 0; this.on = false; this.ended = false; this.cut = 0; this.epoch = 0; this.last = 0; this.ramp = 0;
    this.port.onmessage = ({ data }) => {
      if (data.pcm) {
        if (data.epoch !== this.epoch) return; // late audio from before an interruption
        for (let i = 0; i < data.pcm.length; i++) this.ring[(this.w + i) % this.cap] = data.pcm[i] / 32768;
        this.w += data.pcm.length; this.ended = false;
      } else if (data.t === 'end') this.ended = true;
      else if (data.t === 'clear') { this.epoch = data.epoch; if (this.on) this.cut = this.fade; else { this.r = this.w; } this.ended = false; this.wAtClear = this.w; }
    };
  }
  process(_, outs) {
    const out = outs[0][0], tap = outs[1][0]; const n = out.length;
    if (!this.on && (this.w - this.r >= this.start || (this.ended && this.w > this.r))) { this.on = true; this.port.postMessage({ t: 'start', at: currentTime }); }
    if (!this.on) { if (this.ended && this.r >= this.w) { this.ended = false; this.port.postMessage({ t: 'done', at: currentTime }); } return true; }
    for (let i = 0; i < n; i++) {
      if (this.cut > 0) {
        const g = this.cut / this.fade; const s = this.r < this.wAtClear ? this.ring[this.r % this.cap] : 0;
        out[i] = s * g; tap[i] = 0; this.r++; this.cut--;
        if (this.cut === 0) { this.r = this.wAtClear; this.on = false; this.port.postMessage({ t: 'cut', at: currentTime + i / sampleRate }); break; }
        continue;
      }
      if (this.r >= this.w) { // ran dry
        this.on = false; this.port.postMessage({ t: this.ended ? 'done' : 'underrun', at: currentTime + i / sampleRate, played: this.r }); this.ended = false; break;
      }
      out[i] = this.ring[this.r % this.cap];
      const a = this.r + this.look; tap[i] = a < this.w ? this.ring[a % this.cap] : 0;
      this.r++;
    }
    return true;
  }
}
registerProcessor('pcm-player', PcmPlayer);
