import {
  ACESFilmicToneMapping, Color, DirectionalLight, Fog, HemisphereLight, PCFSoftShadowMap,
  PerspectiveCamera, PointLight, Scene, SRGBColorSpace, Vector3, WebGLRenderer,
} from 'three';
import { fitFov } from '../core/cameraPath.js';
import { lerpHex } from '../core/color.js';

const DEG = Math.PI / 180;
const SUN_DISTANCE = 20;

/** Arah matahari dari elevasi & azimut (spec §13.2: azimut 0° = +Z, 90° = +X). */
export function sunDirection(elevDeg, azimDeg, target = new Vector3()) {
  const e = elevDeg * DEG, a = azimDeg * DEG;
  return target.set(Math.cos(e) * Math.sin(a), Math.sin(e), Math.cos(e) * Math.cos(a));
}

export function createStage(canvas, motion) {
  const renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.2;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFSoftShadowMap;

  const scene = new Scene();
  scene.background = new Color('#4A3628');
  scene.fog = new Fog('#4A3628', 10, 30);

  const camera = new PerspectiveCamera(35, 1, 0.05, 700); // cukup jauh untuk cakrawala dunia bawah
  let baseFov = 35;
  const size = { w: 1, h: 1 };
  let pixelRatio = Math.min(window.devicePixelRatio || 1, motion.pixelRatioCap);

  const sun = new DirectionalLight('#ffffff', 1);
  sun.castShadow = true;
  sun.shadow.mapSize.set(motion.shadowSize, motion.shadowSize);
  Object.assign(sun.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8, near: 1, far: 50 });
  sun.shadow.bias = -0.0005;
  sun.shadow.normalBias = 0.02;
  scene.add(sun, sun.target);

  const hemi = new HemisphereLight('#ffffff', '#2B2440', 0.5);
  scene.add(hemi);

  // Cahaya hangat dari biji di dalam tanah (bab biji & tunas).
  const seedGlow = new PointLight('#F2D38A', 0, 3.5, 1.6);
  seedGlow.position.set(0, -0.45, 0.35);
  scene.add(seedGlow);

  let hemiBase = 0.5;
  let lightning = 0;
  const target = new Vector3();

  const stage = {
    scene, camera, renderer, sun, hemi,

    setPalette(palette) {
      scene.background.set(palette.skyBottom);
      scene.fog.color.set(palette.skyBottom);
      hemi.color.set(lerpHex(palette.skyTop, '#ffffff', 0.35));
    },

    setAtmosphere(a, shadowTint) {
      sunDirection(a.sunElev, a.sunAzim, sun.position).multiplyScalar(SUN_DISTANCE);
      sun.color.set(a.sunColor);
      sun.intensity = a.sunIntensity * 2;
      hemiBase = 0.75 + a.hemiIntensity * 1.3;
      hemi.groundColor.set(shadowTint);
      hemi.intensity = hemiBase + lightning * 3;
      scene.fog.near = a.fogNear;
      scene.fog.far = a.fogFar;
    },

    setSeedGlow(v, color) {
      seedGlow.intensity = v * 4;
      if (color) seedGlow.color.set(color);
    },

    setLightning(v) {
      lightning = v;
      hemi.intensity = hemiBase + v * 3;
    },

    setCamera({ position, target: t, fov }, offset = [0, 0, 0]) {
      camera.position.set(position[0] + offset[0], position[1] + offset[1], position[2] + offset[2]);
      camera.lookAt(target.set(t[0], t[1], t[2]));
      if (fov !== baseFov) {
        baseFov = fov;
        camera.fov = fitFov(baseFov, camera.aspect);
        camera.updateProjectionMatrix();
      }
    },

    /** Rasio piksel maksimum untuk perangkat ini (devicePixelRatio, dibatasi anggaran gerak). */
    maxPixelRatio: Math.min(window.devicePixelRatio || 1, motion.pixelRatioCap),

    /** Resolusi adaptif: ubah rasio piksel tanpa mengubah ukuran tampilan. */
    setPixelRatio(ratio) {
      if (ratio === pixelRatio) return;
      pixelRatio = ratio;
      renderer.setPixelRatio(ratio);
      renderer.setSize(size.w, size.h, false);
    },

    resize(width, height) {
      size.w = width; size.h = height;
      renderer.setPixelRatio(pixelRatio);
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      camera.fov = fitFov(baseFov, camera.aspect);
      // Desktop: teks di kiri, jadi subjek digeser ±14% lebar ke kanan.
      if (width >= 768) camera.setViewOffset(width, height, -width * 0.14, 0, width, height);
      else camera.clearViewOffset();
      camera.updateProjectionMatrix();
    },

    render() {
      renderer.render(scene, camera);
    },
  };
  return stage;
}
