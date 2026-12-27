// The stand-in on screen: made to look clearly adult, blinking, talking, laughing.
import * as THREE from 'three';
import { VRMSpringBoneCollider, VRMSpringBoneColliderShapeCapsule } from '@pixiv/three-vrm';
import { Avatar, frameUpperBody, makeStage } from './avatar.js';
import { Face } from './face.js';
import { LOOK } from './look.js';
import { ADULT, dress, reshape } from './reshape.js';

/** Her hair would sink into the loose top without two extra shapes that match the cloth. */
function hairOverTop(av, r1 = 0.08, r2 = 0.086) {
  const h = av.vrm.humanoid, add = (bone, y, z, x, radius) => { const c = new VRMSpringBoneCollider(new VRMSpringBoneColliderShapeCapsule({ offset: new THREE.Vector3(-x, y, z), tail: new THREE.Vector3(x, y, z), radius })); h.getRawBoneNode(bone).add(c); return c; };
  const colliders = [add('upperChest', 0.005, 0.038, 0.07, r1), add('chest', 0.03, 0.03, 0.07, r2), add('chest', -0.05, 0.03, 0.06, r2)];
  for (const j of av.vrm.springBoneManager.joints) if (/Hair/.test(j.bone.name)) j.colliderGroups = [...j.colliderGroups, { name: 'top', colliders }];
}

export async function showHer(canvas, mouth) {
  const box = canvas.parentElement, size = () => [Math.max(200, box.clientWidth), Math.max(200, box.clientHeight)], st = makeStage(canvas, ...size(), Math.min(1.5, devicePixelRatio));
  const av = await Avatar.load('/face.vrm', { optimise: false }); reshape(av); dress(av, ADULT, LOOK); av.restPose(); st.scene.add(av.vrm.scene); hairOverTop(av);
  av.vrm.scene.traverse((m) => { if (m.isMesh) for (const x of [].concat(m.material)) if (x.isOutline) { x.polygonOffset = true; x.polygonOffsetFactor = 2; x.polygonOffsetUnits = 60; } });
  const face = new Face(av); for (let i = 0; i < 90; i++) face.update(1 / 60, { still: true });
  const fit = () => { const [w, h] = size(); st.renderer.setSize(w, h, true); st.camera.aspect = w / h; frameUpperBody(st, av, { span: 0.56, drop: 0.045 }); }; fit(); new ResizeObserver(fit).observe(box);
  let then = performance.now(), due = 0;
  const draw = (now) => { requestAnimationFrame(draw); if (now < due) return; due = now + 1000 / (mouth.fps ?? 60) - 4; const dt = Math.min(0.1, (now - then) / 1000); then = now; const m = mouth.now?.(); if (m) face.mouth = m; face.update(dt); st.renderer.render(st.scene, st.camera); };
  requestAnimationFrame(draw); return face;
}
