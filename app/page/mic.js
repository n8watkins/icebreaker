// Hands the microphone to the page in pieces of 32 ms.
class Mic extends AudioWorkletProcessor {
  constructor() { super(); this.b = new Float32Array(512); this.n = 0; }
  process(i) { const c = i[0][0]; if (c) for (let k = 0; k < c.length; k++) { this.b[this.n++] = c[k]; if (this.n === 512) { this.port.postMessage(this.b); this.n = 0; this.b = new Float32Array(512); } } return true; }
}
registerProcessor('mic', Mic);
