import {
  AdditiveBlending, BackSide, BufferGeometry, CanvasTexture, Color, DataTexture, Float32BufferAttribute, LinearFilter,
  Mesh, Points, RepeatWrapping,
  PointsMaterial, ShaderMaterial, SphereGeometry, Sprite, SpriteMaterial, Vector2, Vector3,
} from 'three';
import { sunDirection } from './stage.js';
import { hash01 } from '../core/easing.js';

const DOME_R = 70;
const BODY_DIST = 55;
const UP = new Vector3(0, 1, 0);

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

const NOISE_N = 128;
let noiseTex = null;
/**
 * Noise nilai acak 128² (4 kanal tak berkaitan) yang dibuat di kode & berulang tanpa sambungan.
 * Satu pembacaan tekstur menggantikan ±16 operasi hash per oktaf — langit tetap murah di laptop & HP.
 */
function noiseTexture() {
  if (noiseTex) return noiseTex;
  const data = new Uint8Array(NOISE_N * NOISE_N * 4);
  for (let k = 0; k < data.length; k++) data[k] = Math.floor(hash01(k * 1.37 + 11) * 256) & 255;
  noiseTex = new DataTexture(data, NOISE_N, NOISE_N);
  noiseTex.wrapS = noiseTex.wrapT = RepeatWrapping;
  noiseTex.magFilter = noiseTex.minFilter = LinearFilter;
  noiseTex.generateMipmaps = false;
  noiseTex.needsUpdate = true;
  return noiseTex;
}

/**
 * Kubah langit bergaya lukisan (spec langit 2026-12-14): gradasi 4 warna, awan lembut yang melayang
 * tertiup angin, berkas sinar matahari, bima sakti, bulan sabit, dan celah terang badai — semua dari
 * `state.sky` yang dibaurkan antar bab. Satu draw call. Ditambah matahari, bulan (badai) & bintang.
 * Opsi: `mobile` (noise 3 lapis), `reducedMotion` (awan diam).
 */
export function createSky(scene, { mobile = false, reducedMotion = false } = {}) {
  const uniforms = {
    stops: { value: [new Color(), new Color(), new Color(), new Color()] },
    stopH: { value: [1, 0.55, 0.2, 0] },
    sunDir: { value: new Vector3(0, 1, 0) },
    sunColor: { value: new Color() },
    sunGlow: { value: 0 },
    cloudCover: { value: 0 },
    cloudStretch: { value: 0 },
    cloudSoft: { value: 0.5 },
    cloudHeight: { value: 0.3 },
    cloudLit: { value: new Color() },
    cloudShade: { value: new Color() },
    cloudRim: { value: new Color() },
    rays: { value: 0 },
    milky: { value: 0 },
    moonDir: { value: new Vector3(0, 1, 0) },
    moonBite: { value: new Vector3(0, 1, 0) },
    moonSize: { value: 0 },
    stormDir: { value: new Vector3(0, 1, 0) },
    stormGap: { value: 0 },
    drift: { value: new Vector2() },
    noiseTex: { value: noiseTexture() },
  };
  const dome = new Mesh(
    new SphereGeometry(DOME_R, 48, 24),
    new ShaderMaterial({
      uniforms,
      defines: { OCTAVES: mobile ? 3 : 4 },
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
uniform vec3 stops[4];
uniform float stopH[4];
uniform vec3 sunDir;
uniform vec3 sunColor;
uniform float sunGlow;
uniform float cloudCover;
uniform float cloudStretch;
uniform float cloudSoft;
uniform float cloudHeight;
uniform vec3 cloudLit;
uniform vec3 cloudShade;
uniform vec3 cloudRim;
uniform float rays;
uniform float milky;
uniform vec3 moonDir;
uniform vec3 moonBite;
uniform float moonSize;
uniform vec3 stormDir;
uniform float stormGap;
uniform vec2 drift;
varying vec3 vDir;

uniform sampler2D noiseTex;
// noise nilai dari tekstur: interpolasi halus (smoothstep) dengan satu pembacaan bilinear
vec4 tnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  // LOD eksplisit: tanpa turunan layar, jadi cabang if (awan/sinar/bulan mati) benar-benar dilewati GPU
  // dan tidak "diratakan" menjadi dikerjakan semua (ANGLE/D3D di Windows)
  return textureLod(noiseTex, (i + f + 0.5) * (1.0 / 128.0), 0.0);
}
// x = fbm penuh (OCTAVES lapis), y = dua lapis pertama (bentuk kasar, untuk arah cahaya)
vec2 fbm(vec2 p) {
  float s = 0.0, low = 0.0, a = 0.5;
  for (int k = 0; k < OCTAVES; k++) {
    s += a * tnoise(p).r;
    if (k == 1) low = s;
    p = p * 2.03 + vec2(17.1, 9.2);
    a *= 0.5;
  }
  return vec2(s, low);
}

vec3 gradient(float y) {
  // stops[0] = puncak (h=1) … stops[3] = cakrawala (h=0)
  float h = clamp(y, 0.0, 1.0);
  vec3 c = stops[3];
  c = mix(c, stops[2], smoothstep(stopH[3], stopH[2], h));
  c = mix(c, stops[1], smoothstep(stopH[2], stopH[1], h));
  c = mix(c, stops[0], smoothstep(stopH[1], stopH[0], h));
  return c;
}

void main() {
  vec3 dir = normalize(vDir);
  vec3 sd = normalize(sunDir);
  float up = max(dir.y, 0.0);
  vec3 col = gradient(up);
  // kabut terang tipis di cakrawala
  float haze = exp(-abs(dir.y) * 9.0);
  col = mix(col, mix(stops[3], vec3(1.0), 0.25), haze * 0.3);
  float sunD = max(dot(dir, sd), 0.0);

  // bima sakti: pita berbintik sepanjang satu lingkaran besar
  if (milky > 0.001) {
    vec3 n = normalize(vec3(0.35, 0.55, 0.76));
    float bx = dot(dir, n) * 4.0;   // tanpa pangkat: basis negatif tak terdefinisi di Metal/sebagian GPU HP
    float band = exp(-bx * bx);
    vec2 q = dir.xz * 7.0 + dir.y * 3.0;
    float m = band * (0.55 + 0.45 * (tnoise(q).g * 0.66 + tnoise(q * 2.1).b * 0.34)) * smoothstep(0.0, 0.25, dir.y);
    col += vec3(0.55, 0.62, 0.85) * m * milky * 0.35;
  }

  // berkas sinar matahari: garis-garis radial lembut di sekitar matahari
  if (rays > 0.001) {
    vec3 t1 = normalize(cross(sd, vec3(0.0, 1.0, 0.0)) + 1e-4);
    vec3 t2 = cross(t1, sd);
    float ang = atan(dot(dir, t2), dot(dir, t1) + 1e-6); // +1e-6: sudut vektor nol tak terdefinisi tepat di pusat matahari
    vec2 ring = vec2(cos(ang), sin(ang));
    float streak = tnoise(ring * 9.0 + 40.0).r * tnoise(ring * 23.0 + 80.0).g;
    float fall = pow(sunD, 5.0);
    col += sunColor * rays * streak * fall * 0.3;
  }

  // awan dilukis di bidang langit: gumpal (stretch 0) ↔ sapuan memanjang (stretch 1).
  // Bentuk = fbm yang dibengkokkan (domain warp) supaya bergumpal seperti lukisan; volume = sampel kedua
  // digeser ke arah matahari (sisi yang menghadap matahari lebih terang, sisi lain teduh).
  float cloudA = 0.0;
  if (cloudCover > 0.001 && dir.y > -0.02) { // di bawah cakrawala tak ada awan (tertutup daratan)
    vec2 p = dir.xz / (max(dir.y, 0.0) + cloudHeight);
    p = p * vec2(mix(1.0, 0.3, cloudStretch), mix(1.0, 1.8, cloudStretch)) * 3.2 + drift;
    vec2 w = tnoise(p * 0.6 + 3.1).gb * 0.62 + tnoise(p * 1.25 + 8.3).gb * 0.38;
    vec2 q = p + (w - 0.5) * mix(1.4, 0.5, cloudStretch);
    vec2 nn = fbm(q);
    float n = nn.x;
    float sg2 = 2.0 * (1.0 - dot(dir, normalize(stormDir)));   // ≈ sudut² dari pusat celah (tanpa acos)
    float rag = 2.6 * (0.7 + 0.6 * tnoise(p * 0.5 + 4.0).a);   // tepi celah tak beraturan
    float storm = stormGap * exp(-sg2 * rag * rag);
    float thresh = mix(0.72, 0.3, cloudCover) + storm * 0.5;
    float edge = mix(0.012, 0.11, cloudSoft);
    cloudA = smoothstep(thresh - edge, thresh + edge, n);
    cloudA *= smoothstep(0.0, 0.16, dir.y); // memudar ke cakrawala
    vec2 toSun = normalize(sd.xz + 1e-4) * 0.12;
    vec2 qs = q + toSun;
    float n2 = 0.5 * tnoise(qs).r + 0.25 * tnoise(qs * 2.03 + vec2(17.1, 9.2)).r;
    float lightK = clamp(0.55 + (nn.y - n2) * 6.0, 0.0, 1.0);             // tepi menghadap matahari terang
    lightK = clamp(lightK * (0.7 + 0.5 * pow(sunD, 1.5)), 0.0, 1.0);
    float body = smoothstep(thresh, thresh + 0.25, n);                     // inti awan tebal lebih teduh
    vec3 cc = mix(cloudShade, cloudLit, clamp(lightK - body * 0.35 + 0.15, 0.0, 1.0));
    float rim = (1.0 - smoothstep(thresh, thresh + edge * 2.0 + 0.04, n)) * pow(sunD, 3.0);
    cc = mix(cc, cloudRim, clamp(rim * 1.8, 0.0, 1.0));
    col = mix(col, cc, cloudA);
    // celah badai: cahaya terang menerobos
    col = mix(col, mix(stops[3], vec3(0.92, 0.95, 1.0), 0.7), clamp(storm * 1.2, 0.0, 1.0) * (1.0 - cloudA));
  }

  // cahaya lembut di sekitar matahari (lebar + inti), redup di balik awan
  col += sunColor * sunGlow * (pow(sunD, 10.0) * 0.12 + pow(sunD, 64.0) * 0.35) * (1.0 - cloudA * 0.6);

  // bulan sabit: cakram dikurangi cakram tergeser
  if (moonSize > 0.001) {
    vec3 md = normalize(moonDir);
    float r = 0.035 * moonSize;
    float d0 = sqrt(max(0.0, 2.0 * (1.0 - dot(dir, md))));   // sudut kecil tanpa acos
    vec3 off = moonBite; // pusat cakram penggigit (dihitung di JS, aman di arah mana pun)
    float d1 = sqrt(max(0.0, 2.0 * (1.0 - dot(dir, off))));
    float disk = 1.0 - smoothstep(r * 0.85, r, d0);
    float bite = 1.0 - smoothstep(r * 0.85, r, d1);
    float crescent = disk * (1.0 - bite);
    col = mix(col, vec3(1.0, 0.97, 0.88), crescent * (1.0 - cloudA));
    col += vec3(0.7, 0.75, 0.9) * exp(-d0 / (r * 2.5)) * 0.12 * moonSize * (1.0 - cloudA);
  }

  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
}
`,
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

  let wind = 0, lastT = null;
  const bodyDir = new Vector3(), side = new Vector3();
  return {
    dome,
    apply(state) {
      const { atmosphere: a, sunMoonMix, sky } = state;
      sky.stops.forEach(([hex, h], k) => { uniforms.stops.value[k].set(hex); uniforms.stopH.value[k] = h; });
      const c = sky.clouds;
      uniforms.cloudCover.value = c.cover;
      uniforms.cloudStretch.value = c.stretch;
      uniforms.cloudSoft.value = c.soft;
      uniforms.cloudHeight.value = c.height;
      uniforms.cloudLit.value.set(c.lit);
      uniforms.cloudShade.value.set(c.shade);
      uniforms.cloudRim.value.set(c.rim);
      uniforms.rays.value = sky.rays;
      uniforms.milky.value = sky.milky;
      uniforms.moonSize.value = sky.moon.size;
      sunDirection(sky.moon.elev, sky.moon.azim, uniforms.moonDir.value);
      // bulan sabit = cakram dikurangi cakram yang sedikit digeser ke samping & ke atas
      const md = uniforms.moonDir.value;
      side.crossVectors(md, UP);
      if (side.lengthSq() < 1e-8) side.set(1, 0, 0); // bulan tepat di puncak langit
      uniforms.moonBite.value.copy(md).addScaledVector(side.normalize(), 0.03).addScaledVector(UP, 0.012).normalize();
      uniforms.stormGap.value = sky.storm.gap;
      sunDirection(sky.storm.elev, sky.storm.azim, uniforms.stormDir.value);
      wind = a.wind;
      sunDirection(a.sunElev, a.sunAzim, uniforms.sunDir.value);
      uniforms.sunColor.value.set(a.sunColor);
      // malam berbulan sabit: cahaya tetap dari arah matahari (pencahayaan tak berubah), tapi bolanya disembunyikan
      const sunShown = (1 - sunMoonMix) * Math.max(0, 1 - sky.moon.size);
      uniforms.sunGlow.value = sunShown * Math.min(1, 0.3 + a.sunIntensity * 0.6);
      const dir = bodyDir.copy(uniforms.sunDir.value).multiplyScalar(BODY_DIST);
      sun.position.copy(dir);
      moon.position.copy(dir);
      sun.material.color.set(a.sunColor);
      sun.material.opacity = sunShown * Math.min(1, 0.35 + a.sunIntensity / 2);
      moon.material.opacity = sunMoonMix * 0.85;
      stars.material.opacity = a.stars;
      stars.visible = a.stars > 0.01;
    },
    /** Awan langit melayang pelan searah angin bab ini; diam bila gerak dikurangi. */
    update(t) {
      if (lastT === null || reducedMotion) { lastT = t; return; }
      const dt = Math.min(0.25, Math.max(0, t - lastT));
      lastT = t;
      const k = dt * 0.004 * (0.3 + wind);
      uniforms.drift.value.x += k;
      uniforms.drift.value.y += k * 0.35;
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
