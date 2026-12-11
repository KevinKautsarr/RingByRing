import {
  AdditiveBlending, BackSide, BufferGeometry, CanvasTexture, Color, Float32BufferAttribute, Mesh, Points,
  PointsMaterial, ShaderMaterial, SphereGeometry, Sprite, SpriteMaterial,
} from 'three';
import { sunDirection } from './stage.js';
import { hash01 } from '../core/easing.js';

const DOME_R = 70;
const BODY_DIST = 55;

function glowTexture() {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.25, 'rgba(255,255,255,0.9)');
  grad.addColorStop(0.45, 'rgba(255,255,255,0.25)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  return new CanvasTexture(c);
}

/** Kubah langit bergradien, matahari, bulan, dan bintang (spec §3, §13.1). */
export function createSky(scene) {
  const uniforms = { top: { value: new Color() }, bottom: { value: new Color() } };
  const dome = new Mesh(
    new SphereGeometry(DOME_R, 32, 16),
    new ShaderMaterial({
      uniforms,
      side: BackSide,
      depthWrite: false,
      fog: false,
      vertexShader: /* glsl */ `
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 top;
        uniform vec3 bottom;
        varying vec3 vDir;
        void main() {
          float h = smoothstep(-0.05, 0.75, vDir.y);
          gl_FragColor = vec4(mix(bottom, top, h), 1.0);
          #include <colorspace_fragment>
        }`,
    }),
  );
  dome.name = 'SkyDome';
  dome.renderOrder = -10;
  dome.frustumCulled = false;
  scene.add(dome);

  const glow = glowTexture();
  const body = (color, scale) => {
    const s = new Sprite(new SpriteMaterial({ map: glow, color, transparent: true, depthWrite: false, fog: false, blending: AdditiveBlending }));
    s.scale.setScalar(scale);
    s.renderOrder = -9;
    scene.add(s);
    return s;
  };
  const sun = body('#FFF1D6', 9);
  const moon = body('#E8ECF5', 5);

  const positions = [];
  for (let i = 0; i < 300; i++) {
    const a = hash01(i + 21) * Math.PI * 2;
    const y = 0.12 + hash01(i + 521) * 0.88;
    const r = Math.sqrt(1 - y * y);
    positions.push(Math.cos(a) * r * (DOME_R - 5), y * (DOME_R - 5), Math.sin(a) * r * (DOME_R - 5));
  }
  const starGeo = new BufferGeometry();
  starGeo.setAttribute('position', new Float32BufferAttribute(positions, 3));
  const stars = new Points(starGeo, new PointsMaterial({ color: '#FFFFFF', size: 2, sizeAttenuation: false, transparent: true, depthWrite: false, fog: false }));
  stars.renderOrder = -9;
  scene.add(stars);

  return {
    apply(state) {
      const { palette, atmosphere: a, sunMoonMix } = state;
      uniforms.top.value.set(palette.skyTop);
      uniforms.bottom.value.set(palette.skyBottom);
      const dir = sunDirection(a.sunElev, a.sunAzim).multiplyScalar(BODY_DIST);
      sun.position.copy(dir);
      moon.position.copy(dir);
      sun.material.color.set(a.sunColor);
      sun.material.opacity = (1 - sunMoonMix) * Math.min(1, 0.35 + a.sunIntensity / 2);
      moon.material.opacity = sunMoonMix * 0.85;
      stars.material.opacity = a.stars;
      stars.visible = a.stars > 0.01;
    },
    /** Kubah mengikuti kamera agar tidak pernah terpotong. */
    follow(camera) {
      dome.position.copy(camera.position);
      stars.position.copy(camera.position);
      sun.position.add(camera.position);
      moon.position.add(camera.position);
    },
  };
}
