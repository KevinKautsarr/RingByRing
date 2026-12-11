import {
  AdditiveBlending, CanvasTexture, DoubleSide, Mesh, MeshBasicMaterial, RingGeometry, Sprite, SpriteMaterial,
} from 'three';
import { seedJourney } from '../core/seedJourney.js';

const BIRD_SCALE = 2.4; // burung pembawa dilihat dari kamera intro yang jauh

function glintTexture() {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext?.('2d');
  if (!g) return null;
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255,240,200,1)');
  grad.addColorStop(0.25, 'rgba(242,211,138,0.6)');
  grad.addColorStop(1, 'rgba(242,211,138,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  return new CanvasTexture(c);
}

/**
 * Burung yang membawa biji di bab intro, kilau kecil di sekitar biji, dan riak debu saat biji mendarat.
 * Posisi seluruhnya dari seedJourney (progres scroll); hanya kepakan sayap yang berbasis waktu.
 */
export function createSeedCarrier(island, birdTemplate, seed, motion) {
  const bird = birdTemplate.clone(true);
  bird.name = 'CarrierBird';
  bird.visible = false;
  bird.scale.setScalar(BIRD_SCALE);
  island.add(bird);

  const glint = new Sprite(new SpriteMaterial({
    map: glintTexture(), color: '#F2D38A', transparent: true, blending: AdditiveBlending, depthWrite: false,
  }));
  glint.name = 'SeedGlint';
  glint.visible = false;
  island.add(glint);

  const ripple = new Mesh(
    new RingGeometry(0.9, 1, 48),
    new MeshBasicMaterial({ color: '#F4E9D8', transparent: true, depthWrite: false, side: DoubleSide }),
  );
  ripple.name = 'SeedRipple';
  ripple.rotation.x = -Math.PI / 2;
  ripple.visible = false;
  island.add(ripple);

  let base = { pitch: 0 };
  return {
    bird, glint, ripple,
    apply(state) {
      const j = seedJourney(state.chapter);
      bird.visible = j.bird.visible;
      if (j.bird.visible) {
        const [x, y, z] = j.bird.pos;
        const [dx, dy, dz] = j.bird.dir;
        bird.position.set(x, y, z);
        bird.rotation.set(0, Math.atan2(-dz, dx), 0);
        base = { pitch: Math.atan2(dy, Math.hypot(dx, dz)) };
        bird.rotation.z = base.pitch;
      }
      glint.visible = j.seed.glint > 0.01;
      glint.position.set(...j.seed.pos);
      glint.material.opacity = j.seed.glint;
      glint.scale.setScalar(0.35 + 0.15 * j.seed.glint);

      ripple.visible = j.ripple > 0;
      ripple.position.set(j.seed.pos[0], j.seed.pos[1] + 0.01, j.seed.pos[2]);
      ripple.scale.setScalar(0.05 + 0.55 * j.ripple);
      ripple.material.opacity = 0.7 * (1 - j.ripple);
    },
    update(t) {
      if (!bird.visible || motion.reducedMotion) return;
      // kepak: tubuh naik-turun & sedikit berguling, seirama kepakan
      const flap = Math.sin(t * 14);
      bird.position.y += flap * 0.012;
      bird.rotation.z = base.pitch + flap * 0.12;
      bird.rotation.x = Math.sin(t * 7) * 0.08;
    },
  };
}
