// Her sound out, his sound in.
import { BandMouth, MixMouth, WMouth } from './mouth.js';

export class Speaker {
  static async make() {
    const s = new Speaker(), ctx = s.ctx = new AudioContext({ sampleRate: 24000, latencyHint: 'interactive' }); if (ctx.state !== 'running') await ctx.resume(); await ctx.audioWorklet.addModule('/pcm-player.js');
    s.node = new AudioWorkletNode(ctx, 'pcm-player', { numberOfInputs: 0, numberOfOutputs: 2, outputChannelCount: [1, 1], processorOptions: { startMs: 100, lookMs: 70 } });
    const tap = ctx.createGain(); s.out = ctx.createGain(); s.node.connect(s.out, 0); s.node.connect(tap, 1); s.out.connect(ctx.destination);
    const mouth = new MixMouth(await WMouth.make(ctx, tap, { maxVolume: -1.0 }), await BandMouth.make(ctx, tap), 45); s.mouth = () => mouth.read();
    s.epoch = 0; s.on = false; s.before = 0; s.gaps = 0;
    s.node.port.onmessage = ({ data: e }) => {
      if (e.t === 'start') { s.on = true; s.at = e.at; const now = performance.now() + (e.at - ctx.currentTime) * 1000 + (ctx.outputLatency || ctx.baseLatency || 0) * 1000; s.onstart?.(now); }
      else if (s.on) { s.on = false; s.before += (e.at - s.at) * 1000; if (e.t === 'underrun') s.gaps++; if (e.t !== 'underrun') s.onstop?.(e.t); }
      else if (e.t === 'done') s.onstop?.(e.t); // her sound had run out before the server said it was the end
    };
    return s;
  }
  /** How much of this reply has been played, in ms. */
  get played() { return this.before + (this.on ? Math.max(0, this.ctx.currentTime - this.at) * 1000 : 0); }
  begin() { this.before = 0; this.gaps = 0; this.on = false; }
  push(pcm) { this.node.port.postMessage({ pcm, epoch: this.epoch }); }
  end() { this.node.port.postMessage({ t: 'end' }); }
  cut() { const p = this.played; this.epoch++; this.node.port.postMessage({ t: 'clear', epoch: this.epoch }); return p; }
}

export class Mic {
  static async make(onframe) {
    const m = new Mic(); m.stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: false, autoGainControl: true } });
    m.ctx = new AudioContext({ sampleRate: 16000 }); if (m.ctx.state !== 'running') await m.ctx.resume(); await m.ctx.audioWorklet.addModule('/mic.js');
    const n = new AudioWorkletNode(m.ctx, 'mic', { numberOfInputs: 1, numberOfOutputs: 0, channelCount: 1, channelCountMode: 'explicit' }); n.port.onmessage = ({ data }) => { let e = 0; for (const v of data) e += v * v; m.level = Math.sqrt(e / 512); onframe(data); }; m.ctx.createMediaStreamSource(m.stream).connect(n); return m;
  }
  stop() { for (const t of this.stream.getTracks()) t.stop(); this.ctx.close(); }
}

/** 24 kHz 16-bit sound to 16 kHz numbers. */
export async function to16k(pcm) { const c = new OfflineAudioContext(1, Math.ceil((pcm.length * 2) / 3), 16000), b = c.createBuffer(1, pcm.length, 24000), d = b.getChannelData(0); for (let i = 0; i < pcm.length; i++) d[i] = pcm[i] / 32768; const s = c.createBufferSource(); s.buffer = b; s.connect(c.destination); s.start(); return (await c.startRendering()).getChannelData(0); }
