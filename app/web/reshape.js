import * as THREE from 'three';

const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

export const ADULT = {
  eyeX: 0.0425, eyeY: 1.4435, chinY: 1.342, browY: 1.482, mouthY: 1.376,
  eyeSX: 0.93, eyeSY: 0.74, eyeIn: 0.0025, eyeUp: 0.0015,
  lower: 1.115, jaw: 0.035, chinWide: 0.16, browDown: 0.0045, headScale: 0.915, neckUp: 0.016, shoulderOut: 0.008,
};

/** Bend the face the way VRoid Studio's own sliders do: smaller, flatter eyes, longer lower face, narrower jaw. */
export function warpFn(P) {
  return (x, y, z, out) => {
    const front = smooth(-0.02, 0.03, z);            // only the front of the head
    let nx = x, ny = y;
    // brows closer to the eyes
    const brow = smooth(P.browY - 0.022, P.browY - 0.006, y) * (1 - smooth(P.browY + 0.012, P.browY + 0.035, y)) * front;
    ny -= P.browDown * brow;
    // eyes
    const sgn = x < 0 ? -1 : 1;
    const dx = x - sgn * P.eyeX, dy = y - P.eyeY;
    const r = Math.hypot(dx / 0.030, dy / 0.024);
    const w = (1 - smooth(0.85, 1.55, r)) * front;
    nx += (dx * (P.eyeSX - 1) - sgn * P.eyeIn) * w;
    ny += (dy * (P.eyeSY - 1) + P.eyeUp) * w;
    // lower face: longer from the eyes down, then fade the shift out along the neck
    const full = (P.eyeY - 0.018 - P.chinY) * (P.lower - 1);
    let down = 0;
    if (y < P.eyeY - 0.018) down = y > P.chinY ? (P.eyeY - 0.018 - y) * (P.lower - 1) : full * smooth(P.chinY - 0.075, P.chinY, y);
    const headish = smooth(-0.075, -0.01, z);
    ny -= down * headish;
    // narrower jaw
    const jaw = smooth(P.eyeY - 0.01, P.chinY + 0.01, y) * 0 + (1 - smooth(P.chinY + 0.005, P.eyeY - 0.005, y)) * smooth(P.chinY - 0.06, P.chinY, y);
    nx *= 1 - P.jaw * jaw * headish;
    // a less pointed chin
    const ch = (1 - smooth(P.chinY + 0.006, P.chinY + 0.034, y)) * smooth(P.chinY - 0.03, P.chinY - 0.004, y) * smooth(0.0, 0.05, z);
    nx *= 1 + P.chinWide * ch;
    out[0] = nx; out[1] = ny; out[2] = z;
  };
}

export function reshape(avatar, P = ADULT, onlyMesh = /^(Face|Body_1|Hair|Body_5)/) {
  const f = warpFn(P); const fJoy = warpFn({ ...P, eyeSY: 1.12, eyeUp: 0.0005 }); const o = [0, 0, 0], q = [0, 0, 0];
  const done = new Set();
  avatar.vrm.scene.traverse((m) => {
    if (!m.isMesh || !onlyMesh.test(m.name) || done.has(m.geometry)) return;
    done.add(m.geometry);
    const hair = /^(Hair|Body_5)/.test(m.name);
    const g = m.geometry, pos = g.attributes.position, morph = g.morphAttributes.position ?? [];
    const base = pos.array.slice();
    const names = Object.entries(m.morphTargetDictionary ?? {}); 
    for (const [k, t] of morph.entries()) {
      // happy closed eyes keep their full curve, otherwise the smaller eye flattens the smile out of them
      const g2 = /EYE_Joy|ALL_Joy/.test(names.find(([, i]) => i === k)?.[0] ?? '') ? fJoy : f;
      for (let i = 0; i < t.count; i++) {
        const x = base[i * 3], y = base[i * 3 + 1], z = base[i * 3 + 2]; const dx = t.getX(i), dy = t.getY(i), dz = t.getZ(i);
        if (dx === 0 && dy === 0 && dz === 0) continue;
        f(x, y, z, o); g2(x + dx, y + dy, z + dz, q);
        t.setXYZ(i, q[0] - o[0], q[1] - o[1], q[2] - o[2]);
      }
    }
    if (!hair) for (let i = 0; i < pos.count; i++) { f(base[i * 3], base[i * 3 + 1], base[i * 3 + 2], o); pos.setXYZ(i, o[0], o[1], o[2]); }
    pos.needsUpdate = true; for (const t of morph) t.needsUpdate = true;
  });
  const h = avatar.vrm.humanoid;
  const head = h.getRawBoneNode('head'); head.scale.setScalar(P.headScale); head.position.y += P.neckUp;
  for (const [n, s] of [['leftUpperArm', 1], ['rightUpperArm', -1]]) h.getRawBoneNode(n).position.x += s * P.shoulderOut;
}

/** Soft makeup and plain colours, painted on copies of the textures. */
export function dress(avatar, P = ADULT, look = {}) {
  const uv = (m, test) => { // UV box of the vertices that pass `test` in rest pose
    const p = m.geometry.attributes.position, u = m.geometry.attributes.uv; const b = [1, 1, 0, 0];
    for (let i = 0; i < p.count; i++) if (test(p.getX(i), p.getY(i), p.getZ(i))) { b[0] = Math.min(b[0], u.getX(i)); b[1] = Math.min(b[1], u.getY(i)); b[2] = Math.max(b[2], u.getX(i)); b[3] = Math.max(b[3], u.getY(i)); }
    return b;
  };
  const info = {};
  avatar.vrm.scene.traverse((m) => {
    if (!m.isMesh) return;
    for (const mat of [].concat(m.material)) {
      if (/HAIR/.test(mat.name) && look.hair) { mat.color?.multiply(new THREE.Color(look.hair)); mat.shadeColorFactor?.multiply(new THREE.Color(look.hair)); }
      if (/FaceMouth/.test(mat.name) && look.mouth && mat.map?.image && !mat.userData.painted) { // darker mouth wall, teeth stay white
        const tex = mat.map, img = tex.image, c = document.createElement('canvas'); c.width = img.width; c.height = img.height; const g = c.getContext('2d'); g.drawImage(img, 0, 0); look.mouth(g, c);
        const nt = new THREE.CanvasTexture(c); for (const k of ['flipY', 'colorSpace', 'wrapS', 'wrapT', 'minFilter', 'magFilter', 'generateMipmaps', 'anisotropy', 'channel']) nt[k] = tex[k];
        for (const k of ['map', 'shadeMultiplyTexture']) if (mat[k]) mat[k] = nt; mat.userData.painted = true; mat.needsUpdate = true;
      }
      if (/Tops/.test(mat.name) && look.top && !/Outline/.test(mat.name)) { mat.color?.multiply(new THREE.Color(look.top)); mat.shadeColorFactor?.multiply(new THREE.Color(look.top)); }
    }
    if (/Face_3/.test(m.name)) info.face = m;
  });
  if (info.face && look.makeup) {
    const m = info.face;
    const mats = [].concat(m.material).filter((x) => x.map);
    const tex = mats[0].map; const img = tex.image;
    const c = document.createElement('canvas'); c.width = img.width; c.height = img.height; const g = c.getContext('2d'); g.drawImage(img, 0, 0);
    look.makeup(g, c, (test) => { const b = uv(m, test); return tex.flipY ? [b[0] * c.width, (1 - b[3]) * c.height, b[2] * c.width, (1 - b[1]) * c.height] : [b[0] * c.width, b[1] * c.height, b[2] * c.width, b[3] * c.height]; });
    const nt = new THREE.CanvasTexture(c); for (const k of ['flipY', 'colorSpace', 'wrapS', 'wrapT', 'minFilter', 'magFilter', 'generateMipmaps', 'anisotropy', 'channel']) nt[k] = tex[k];
    for (const mt of mats) { for (const k of ['map', 'shadeMultiplyTexture']) if (mt[k]) mt[k] = nt; mt.needsUpdate = true; }
    info.texSize = [c.width, c.height];
  }
  return info;
}
