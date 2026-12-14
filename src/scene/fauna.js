import {
  BufferGeometry, CatmullRomCurve3, DoubleSide, Float32BufferAttribute, Group, Mesh, MeshStandardMaterial, Vector3,
} from 'three';

const FLOCK_PERIOD = 25;
const WING_COLORS = ['#F2B8C6', '#FFD66B', '#FFFFFF'];

function wing(side, color) {
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute([0, 0, 0, side * 0.06, 0, 0.035, side * 0.05, 0, -0.04], 3));
  g.computeVertexNormals();
  return new Mesh(g, new MeshStandardMaterial({ color, side: DoubleSide, roughness: 0.8 }));
}

/**
 * Burung hinggap (semi, panas), kawanan burung terbang (semi, panas, rumah), kupu-kupu (semi, panas),
 * semuanya bergerak berdasarkan waktu.
 */
export function createFauna(scene, critters, motion, { tree, island, flowerCenters = [] }) {
  const birdTpl = critters.getObjectByName('Bird');
  birdTpl.visible = false;
  const tmp = new Vector3();

  // --- burung hinggap di ujung dua cabang tingkat 2
  const perches = ['Branch_2_00', 'Branch_2_03'].map(name => tree.getObjectByName(name)).filter(Boolean).map(branch => {
    branch.geometry?.computeBoundingBox?.();
    const tipY = branch.geometry?.boundingBox ? branch.geometry.boundingBox.max.y * 0.95 : 1;
    const bird = birdTpl.clone();
    bird.visible = true;
    island.add(bird);
    return { branch, tipY, bird };
  });

  // --- kawanan burung pada busur tertutup
  const loop = new CatmullRomCurve3(
    Array.from({ length: 8 }, (_, i) => {
      const a = (i / 8) * Math.PI * 2;
      return new Vector3(Math.cos(a) * 9, 6.5 + Math.sin(a * 2) * 1, Math.sin(a) * 9);
    }),
    true,
  );
  const flock = new Group();
  flock.name = 'Flock';
  const flockBirds = Array.from({ length: 5 }, (_, i) => {
    const b = birdTpl.clone();
    b.visible = true;
    b.scale.setScalar(0.9 + (i % 3) * 0.1);
    flock.add(b);
    return b;
  });
  scene.add(flock);

  // --- kupu-kupu di sekitar bunga
  const butterflies = Array.from({ length: 3 }, (_, i) => {
    const g = new Group();
    const l = wing(-1, WING_COLORS[i]), r = wing(1, WING_COLORS[i]);
    g.add(l, r);
    island.add(g);
    const c = flowerCenters[i % Math.max(1, flowerCenters.length)] ?? { x: 1.5, z: -1 };
    return { g, l, r, c, phase: i * 2.1 };
  });

  let show = { perched: false, flock: false, butterflies: false };

  return {
    apply(state) {
      show = {
        perched: state.perchedBirds && state.treeVisible && state.leafScale > 0.5,
        flock: state.flock && !motion.reducedMotion,
        butterflies: state.butterflies && state.flowerScale > 0.3,
      };
      for (const p of perches) p.bird.visible = show.perched;
      flock.visible = show.flock;
      for (const b of butterflies) b.g.visible = show.butterflies;
    },
    update(t) {
      const still = motion.reducedMotion;
      if (show.perched) {
        perches.forEach((p, i) => {
          island.worldToLocal(p.branch.localToWorld(tmp.set(0, p.tipY, 0)));
          p.bird.position.copy(tmp);
          p.bird.rotation.y = Math.atan2(tmp.z, tmp.x) * -1 + Math.PI / 2;
          p.bird.rotation.z = still ? 0 : Math.pow(Math.max(0, Math.sin(t * 1.9 + i * 2.3)), 12) * 0.5;
        });
      }
      if (show.flock) {
        flockBirds.forEach((b, i) => {
          const u = ((t / FLOCK_PERIOD + i * 0.012) % 1 + 1) % 1;
          loop.getPointAt(u, b.position);
          b.position.y += Math.sin(t * 3 + i) * 0.12;
          b.position.x += (i % 2 ? 1 : -1) * 0.35 * Math.ceil(i / 2);
          const ahead = loop.getPointAt((u + 0.01) % 1);
          b.lookAt(ahead);
          b.rotateY(-Math.PI / 2);
        });
      }
      if (show.butterflies) {
        for (const b of butterflies) {
          const k = still ? 0 : t;
          const ground = -0.3 * Math.min(1, (b.c.x ** 2 + b.c.z ** 2) / 16);
          b.g.position.set(b.c.x + Math.cos(k * 0.8 + b.phase) * 0.4, ground + 0.35 + Math.sin(k * 1.7 + b.phase) * 0.1, b.c.z + Math.sin(k * 0.8 + b.phase) * 0.4);
          b.g.rotation.y = -(k * 0.8 + b.phase);
          const flap = still ? 0.3 : 0.2 + 0.9 * Math.abs(Math.sin(k * 6 * Math.PI));
          b.l.rotation.z = flap;
          b.r.rotation.z = -flap;
        }
      }
    },
  };
}
