/** Makeup painted on the VRoid face texture (front projection, coordinates for a 1024 px square). */
export function makeup(g, c) {
  const k = c.width / 1024; g.save(); g.scale(k, k);
  const blob = (x, y, rx, ry, col, a, rot = 0) => {
    g.save(); g.translate(x, y); g.rotate(rot); g.scale(rx, ry);
    const r = g.createRadialGradient(0, 0, 0, 0, 0, 1); r.addColorStop(0, col + a); r.addColorStop(0.55, col + a); r.addColorStop(1, col + '00');
    g.fillStyle = r; g.beginPath(); g.arc(0, 0, 1, 0, 7); g.fill(); g.restore();
  };
  // cheekbones and jaw: shade the sides so the face looks less round
  blob(150, 770, 150, 230, '#c98a72', '38', -0.25); blob(874, 770, 150, 230, '#c98a72', '38', 0.25);
  blob(512, 985, 300, 70, '#c98a72', '40');
  // eyelids
  for (const [x, s] of [[348, -1], [677, 1]]) { blob(x, 520, 84, 34, '#9c5f50', '55', s * -0.08); blob(x + s * 40, 526, 46, 26, '#7a4238', '55', s * -0.35); blob(x, 604, 58, 14, '#b9826f', '30'); }
  // nose: one soft side and a base
  blob(512, 692, 22, 9, '#b9745e', '58'); blob(531, 650, 8, 46, '#d9a58f', '30');
  // lips
  g.filter = 'blur(2px)'; g.fillStyle = '#bb655ca0';
  g.beginPath(); g.moveTo(441, 774); g.quadraticCurveTo(474, 763, 497, 761); g.quadraticCurveTo(512, 765, 527, 761); g.quadraticCurveTo(550, 763, 583, 774); g.closePath(); g.fill();
  g.fillStyle = '#c8736aa8'; g.beginPath(); g.moveTo(446, 776); g.quadraticCurveTo(512, 806, 578, 776); g.closePath(); g.fill();
  g.fillStyle = '#efb3a880'; g.beginPath(); g.ellipse(512, 785, 28, 4, 0, 0, 7); g.fill(); g.filter = 'none';
  g.restore();
}
/** Mouth texture: top left = teeth, top right = tongue, bottom half = inside of the mouth. */
export function mouth(g, c) {
  const w = c.width, h = c.height; g.save(); g.globalCompositeOperation = 'multiply';
  const q = g.createLinearGradient(w / 2, 0, w, 0); q.addColorStop(0, '#b98584'); q.addColorStop(0.45, '#d3a19d'); q.addColorStop(1, '#b98584'); g.fillStyle = q; g.fillRect(w / 2, 0, w / 2, h / 2); // tongue deeper, darkest at the back
  const r = g.createLinearGradient(0, h / 2, 0, h); r.addColorStop(0, '#8a5a5c'); r.addColorStop(1, '#a87a78'); g.fillStyle = r; g.fillRect(0, h / 2, w, h / 2); g.restore();
}
export const LOOK = { hair: '#8f7d78', top: '#5f8d93', mouth, makeup };
