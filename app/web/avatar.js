import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { VRMLoaderPlugin, VRMUtils, VRMExpression, VRMExpressionMorphTargetBind } from '@pixiv/three-vrm';

const E = new THREE.Euler();

/** A VRM body with one rotation convention (VRM 1.0: facing +Z, her left = +X) for both file versions. */
export class Avatar {
  static async load(url, opts = {}) {
    const t0 = performance.now();
    const loader = new GLTFLoader();
    loader.register((p) => new VRMLoaderPlugin(p));
    const gltf = await loader.loadAsync(url);
    const t1 = performance.now();
    const vrm = gltf.userData.vrm;
    VRMUtils.rotateVRM0(vrm);
    if (opts.optimise !== false) {
      VRMUtils.removeUnnecessaryVertices(gltf.scene);
      VRMUtils.combineSkeletons(gltf.scene);
    }
    vrm.scene.traverse((o) => { o.frustumCulled = false; });
    const a = new Avatar(vrm);
    a.loadMs = t1 - t0;
    a.prepMs = performance.now() - t1;
    return a;
  }

  constructor(vrm) {
    this.vrm = vrm;
    this.v0 = vrm.meta?.metaVersion === '0';
    this.bones = {};
    for (const n of ['hips', 'spine', 'chest', 'upperChest', 'neck', 'head', 'leftShoulder', 'rightShoulder', 'leftUpperArm', 'rightUpperArm', 'leftLowerArm', 'rightLowerArm', 'leftHand', 'rightHand']) {
      this.bones[n] = vrm.humanoid.getNormalizedBoneNode(n);
    }
    this.hipsRest = this.bones.hips.position.clone();
    this.morphs = this.collectMorphs();
  }

  /** Rotation in radians, VRM 1.0 axes; mirrored for VRM 0.x bodies. */
  rot(bone, x, y, z) {
    const b = this.bones[bone];
    if (!b) return false;
    const s = this.v0 ? -1 : 1;
    b.quaternion.setFromEuler(E.set(s * x, y, s * z, 'YXZ'));
    return true;
  }

  collectMorphs() {
    const out = {};
    this.vrm.scene.traverse((o) => {
      if (!o.isMesh || !o.morphTargetDictionary) return;
      for (const [name, index] of Object.entries(o.morphTargetDictionary)) {
        const short = name.replace(/^.*?(Fcl_|EyeExtra)/, '$1');
        (out[short] ??= []).push({ mesh: o, index });
      }
    });
    return out;
  }

  /** Make a new expression out of raw face morphs: { Fcl_EYE_Joy: 1, ... } */
  addExpression(name, parts, overrides = {}) {
    const ex = new VRMExpression(name);
    let found = 0;
    for (const [morph, weight] of Object.entries(parts)) {
      const hits = this.morphs[morph];
      if (!hits) continue;
      found++;
      const byIndex = new Map();
      for (const h of hits) (byIndex.get(h.index) ?? byIndex.set(h.index, []).get(h.index)).push(h.mesh);
      for (const [index, primitives] of byIndex) ex.addBind(new VRMExpressionMorphTargetBind({ primitives, index, weight }));
    }
    ex.overrideBlink = overrides.blink ?? 'none';
    ex.overrideMouth = overrides.mouth ?? 'none';
    ex.overrideLookAt = overrides.lookAt ?? 'none';
    this.vrm.expressionManager.registerExpression(ex);
    return found;
  }

  ex(name, w) { this.vrm.expressionManager.setValue(name, w); }

  restPose() {
    this.rot('leftUpperArm', 0.05, 0, -1.25);
    this.rot('rightUpperArm', 0.05, 0, 1.25);
    this.rot('leftLowerArm', 0, -0.25, -0.08);
    this.rot('rightLowerArm', 0, 0.25, 0.08);
  }
}

export function makeStage(canvas, w, h, dpr, bg = '#e9e4df') {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(dpr);
  renderer.setSize(w, h, true);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(bg);
  const camera = new THREE.PerspectiveCamera(24, w / h, 0.1, 20);
  // Soft light: a warm key from the front-left, plus even fill from everywhere.
  const key = new THREE.DirectionalLight('#fff4ea', 2.0);
  key.position.set(-0.8, 1.6, 2.2);
  const fill = new THREE.HemisphereLight('#ffffff', '#d8c8c0', 1.6);
  scene.add(key, fill);
  return { renderer, scene, camera, key, fill };
}

/** Upper-body framing from the model's own head height. */
export function frameUpperBody(stage, avatar, { span = 0.62, drop = 0.12 } = {}) {
  avatar.vrm.scene.updateMatrixWorld(true);
  const head = avatar.vrm.humanoid.getRawBoneNode('head').getWorldPosition(new THREE.Vector3());
  const box = new THREE.Box3().setFromObject(avatar.vrm.scene);
  const y = head.y - drop;
  const dist = (span / 2) / Math.tan(THREE.MathUtils.degToRad(stage.camera.fov / 2));
  stage.camera.position.set(0, y + 0.03, dist);
  stage.camera.lookAt(0, y, 0);
  stage.camera.updateProjectionMatrix();
  return { headY: head.y, height: box.max.y - box.min.y };
}
