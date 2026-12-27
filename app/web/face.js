import * as THREE from 'three';
const TAU = Math.PI * 2;
const ease = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
/** 0 -> 1 -> 0: `up` seconds to rise, `hold` at the top, `down` to fall. */
const swell = (t, up, hold, down) => ease(t / up) * (1 - ease((t - up - hold) / down));
class Spring { constructor(hz, damp, x = 0) { this.w = TAU * hz; this.z = damp; this.x = x; this.v = 0; } to(target, dt) { const n = Math.max(1, Math.ceil(dt / 0.004)), h = dt / n; for (let i = 0; i < n; i++) { this.v += (this.w * this.w * (target - this.x) - 2 * this.z * this.w * this.v) * h; this.x += this.v * h; } return this.x; } }

/** Turns "what she is doing" into face shapes and bone turns. Call update(dt) once per drawn frame. */
export class Face {
  constructor(avatar, seed = 5) {
    this.a = avatar; this.t = 0; this.s = seed; this.mouth = { w: {}, vol: 0 };
    const X = (n, p) => avatar.addExpression(n, p);
    this.found = { smileMouth: X('x_smileMouth', { Fcl_MTH_Fun: 1, Fcl_MTH_Large: 0.18 }), smileEyes: X('x_smileEyes', { Fcl_EYE_Fun: 1 }), laughEyes: X('x_laughEyes', { Fcl_EYE_Joy: 0.87 }), laughMouth: X('x_laughMouth', { Fcl_MTH_Joy: 1, Fcl_MTH_Large: 0.65 }), teeth: X('x_teeth', { Fcl_HA_ShortLow: 1, Fcl_HA_Short_Low: 1 }), laughBrows: X('x_laughBrows', { Fcl_BRW_Joy: 1 }), browUp: X('x_browUp', { Fcl_BRW_Surprised: 1 }), wide: X('x_wide', { Fcl_MTH_Large: 1 }) };
    const la = avatar.vrm.lookAt; if (la) { la.target = null; la.autoUpdate = false; }
    this.smile = new Spring(0.55, 1, 0.12); this.smileTarget = 0.12;
    this.gy = new Spring(9, 1); this.gp = new Spring(9, 1); this.hy = new Spring(1.5, 0.95); this.hp = new Spring(1.5, 0.95); this.hr = new Spring(1.1, 0.95); this.gaze = [0, 0]; this.gazeUntil = 0; this.micro = [0, 0]; this.nextMicro = 0.7;
    this.nextBlink = 3.1; this.blinkAt = -9; this.nod = new Spring(2.2, 0.7); this.brow = new Spring(3, 0.9); this.energy = 0; this.lt = -1; this.pulse = null; this.sh = new Spring(6.5, 0.42); this.ch = new Spring(5.5, 0.5); this.hd = new Spring(4.2, 0.45);
    this.log = {};
  }
  rnd() { this.s = (this.s * 16807) % 2147483647; return this.s / 2147483647; }
  blink() { if (this.lt < 0 || this.lt > 2.4) this.blinkAt = this.t; }
  /** Look to the side (degrees-ish, + = her left), then come back. */
  glance(yaw, pitch, hold = 0.8) { this.gaze = [yaw, pitch]; this.gazeUntil = this.t + hold; this.blinkAt = this.t; }
  /** size 0..1; dur = seconds of audible laughing. */
  laugh(size = 1, dur = 1.9) { this.lt = 0; this.lsize = size; this.ldur = dur; this.phase = 0; this.side = this.rnd() > 0.5 ? 1 : -1; }

  /** She was talked over: let the laugh go at once instead of finishing it silently. */
  hush() { if (this.lt >= 0 && this.lt < this.ldur) { this.ldur = Math.max(0.2, this.lt / 0.98); } this.pulse = 0; this.mouth = { w: {}, vol: 0 }; this.smileTarget = 0.35; }

  update(dt, { still = false } = {}) {
    this.t += dt; const t = this.t, a = this.a, S = {}; const q = still ? 0 : 1;
    // --- laugh ---
    let L = { eyes: 0, mouth: 0, brows: 0, body: 0, back: 0, fwd: 0, tilt: 0, breath: 0, after: 0, p: 0 };
    if (this.lt >= 0) {
      this.lt += dt; const x = this.lt, D = this.ldur, k = this.lsize;
      this.phase += dt * (5.1 - 0.9 * Math.min(1, x / D)); // about five "ha" a second, slowing a little
      const synth = Math.pow(0.5 - 0.5 * Math.cos(TAU * this.phase), 1.3); const p = this.pulse ?? synth;
      const env = ease(x / 0.12) * (x < 0.55 * D ? 1 : Math.max(0, 1 - (x - 0.55 * D) / (0.75 * D)));
      L.p = p; L.body = k * env; L.eyes = ease(x / 0.13) * (1 - ease((x - D * 0.98) / 0.5)); L.brows = ease(x / 0.12) * (1 - ease((x - D) / 0.7));
      L.mouth = k * ease(x / 0.1) * (1 - ease((x - D * 0.86) / 0.42)) * (0.5 + 0.2 * env + 0.25 * p * env);
      L.back = k * swell(x, 0.2, 0.42 * D, 0.35 * D); L.fwd = k * swell(x - 0.5 * D, 0.32 * D, 0.12 * D, 0.55 * D); L.tilt = k * swell(x, 0.35, 0.8 * D, 0.9);
      L.breath = swell(x - D * 1.02, 0.35, 0.05, 0.6); L.after = ease((x - D * 0.75) / 0.5);
      if (x < D) this.smileTarget = 0.95; if (x > D + 2.6) { this.smileTarget = 0.4; this.lt = -1; }
    }
    const shoulder = this.sh.to(L.body * L.p, dt), chest = this.ch.to(L.body * L.p, dt), headB = this.hd.to(L.body * L.p, dt);
    // --- mouth and mood ---
    const talk = 1 - Math.min(1, L.eyes * 1.2) * (this.lt >= 0 && this.lt < this.ldur ? 1 : 0.6); const v = Math.min(1, this.mouth.vol) * talk; const w = this.mouth.w;
    this.energy += (v - this.energy) * (1 - Math.exp(-dt / 0.18));
    const smile = this.smile.to(this.smileTarget, dt); const G = 0.7; // full-strength shapes look like shouting
    S.aa = (w.aa ?? 0) * v * G; S.oh = (w.oh ?? 0) * v * G * 0.85; S.ee = (w.ee ?? 0) * v * 0.85; S.ih = ((w.ih ?? 0) + 0.7 * (w.S ?? 0)) * v * 0.9; S.ou = (w.ou ?? 0) * v * 0.85;
    const open = S.aa + S.oh + 0.5 * S.ee; S.x_smileMouth = smile * (1 - 0.75 * Math.min(1, open * 1.4)) * (1 - Math.min(1, L.mouth * 1.25)); S.x_teeth = 1; S.x_smileEyes = Math.min(1, smile * 0.8) * (1 - L.eyes);
    S.x_laughEyes = L.eyes; S.x_laughMouth = L.mouth; S.x_laughBrows = Math.max(L.brows, smile * 0.35);
    // --- blink ---
    if (!still && t > this.nextBlink) { this.blinkAt = t; this.nextBlink = t + (this.rnd() < 0.12 ? 0.28 : 2.2 + 2.8 * this.rnd()); }
    const b = t - this.blinkAt; const bl = b < 0.075 ? ease(b / 0.075) : b < 0.11 ? 1 : 1 - ease((b - 0.11) / 0.15); S.blink = Math.max(0, bl) * (1 - L.eyes) * (1 - 0.25 * S.x_smileEyes);
    // --- eyes ---
    if (this.gazeUntil && t > this.gazeUntil) { this.gaze = [0, 0]; this.gazeUntil = 0; }
    if (!still && t > this.nextMicro) { this.micro = [(this.rnd() - 0.5) * 7, (this.rnd() - 0.5) * 5]; this.nextMicro = t + 0.5 + 1.3 * this.rnd(); }
    const ey = this.gy.to(this.gaze[0] + this.micro[0], dt), ep = this.gp.to(this.gaze[1] + this.micro[1], dt);
    const la = a.vrm.lookAt; if (la) { la.yaw = ey; la.pitch = ep; }
    // --- head and body --- (head follows the eyes, later and less)
    const hy = this.hy.to(this.gaze[0] * 0.0042, dt), hp = this.hp.to(this.gaze[1] * 0.0035, dt);
    const nod = this.nod.to(this.energy, dt), brow = this.brow.to(this.energy > 0.55 ? 0.6 : 0, dt); S.x_browUp = brow * (1 - L.eyes) * 0.7;
    const n1 = Math.sin(t * 0.83) * 0.5 + Math.sin(t * 1.37 + 1) * 0.5, n2 = Math.sin(t * 0.61 + 2) * 0.6 + Math.sin(t * 1.13) * 0.4, br = Math.sin(t * TAU * 0.24);
    const warm = still ? 0 : Math.max(0, smile - 0.45) * 0.13 * (1 - Math.min(1, L.tilt)); // a real smile tilts the head a little
    const roll = this.hr.to((this.side ?? 1) * (L.tilt * 0.13 + warm), dt);
    const headX = -0.21 * L.back + 0.17 * L.fwd - 0.075 * headB + 0.05 * nod + hp + q * 0.012 * n1, headY = hy + q * 0.03 * n2 + (this.side ?? 0) * 0.07 * L.fwd, headZ = roll + q * 0.018 * n1;
    a.rot('head', headX * 0.6, headY * 0.65, headZ * 0.6); a.rot('neck', headX * 0.4, headY * 0.35, headZ * 0.4);
    const lean = 0.05 * L.fwd - 0.035 * L.back;
    a.rot('spine', lean + 0.03 * chest + q * 0.006 * n1, q * 0.01 * n2, q * 0.008 * n1); a.rot('chest', lean * 0.8 + 0.035 * chest - q * 0.010 * br - 0.03 * L.breath, 0, roll * -0.18); a.rot('upperChest', 0.02 * chest - q * 0.006 * br - 0.02 * L.breath, 0, 0);
    const up = 0.17 * shoulder + 0.035 * L.body + 0.05 * L.breath + q * 0.012 * br; a.rot('leftShoulder', 0, 0, up); a.rot('rightShoulder', 0, 0, -up);
    a.rot('leftUpperArm', 0.05, 0, -1.25 - up * 0.55); a.rot('rightUpperArm', 0.05, 0, 1.25 + up * 0.55); a.rot('leftLowerArm', 0, -0.25, -0.08); a.rot('rightLowerArm', 0, 0.25, 0.08);
    a.bones.hips.position.y = a.hipsRest.y - 0.007 * chest;
    for (const [k, x] of Object.entries(S)) a.ex(k, Math.max(0, Math.min(1, x)));
    a.vrm.update(dt); this.log = { ...S, headX, headY, headZ, up, chest, smile, ey };
  }
}
