import { BufferGeometry, ConeGeometry, Float32BufferAttribute, Group, Mesh, MeshBasicMaterial, Vector3 } from 'three';

// Kawanan burung di bab terakhir (Full Circle): datang dari kejauhan, lalu berputar pelan tinggi di atas pulau
// dalam formasi V yang longgar. Tiap burung bergoyang sendiri di dalam formasi, menghadap arah terbangnya,
// miring saat berbelok, dan bergantian mengepak lalu meluncur — seperti kawanan sungguhan.

const UP = new Vector3(0, 1, 0);
const sm = x => { const u = Math.min(1, Math.max(0, x)); return u * u * (3 - 2 * u); };
const FAR = new Vector3(-1, 0.3, -0.6).normalize().multiplyScalar(30);

/** 1 = mengepak penuh, 0 = meluncur dengan sayap terbentang. Burung berbeda punya ritme berbeda. */
export function flapAmount(i, t) {
  const period = 4.2 + (i % 3) * 0.9;
  const ph = (((t + i * 1.7) % period) + period) % period;
  const on = period * 0.55;
  return sm(ph / 0.35) * (1 - sm((ph - on) / 0.45));
}

/**
 * Pusat kawanan: lingkaran lonjong lambat di langit sangat jauh di belakang pulau —
 * tetap di bidang pandang kamera bab terakhir saat menjauh — yang mengembang-mengempis dan naik-turun halus.
 */
function centre(t, out) {
  const a = t * 0.045;
  const r = 1 + 0.12 * Math.sin(t * 0.11);
  return out.set(-12 + Math.cos(a) * 13 * r, 4.6 + 0.5 * Math.sin(t * 0.17), -32 + Math.sin(a) * 4 * r);
}

function birdMesh(mat) {
  const g = new Group();
  const body = new Mesh(new ConeGeometry(0.07, 0.42, 5).rotateX(Math.PI / 2), mat); // ujung runcing ke depan
  const tail = new Mesh(new ConeGeometry(0.06, 0.16, 3).rotateX(-Math.PI / 2).translate(0, 0, -0.24), mat);
  tail.scale.set(1.4, 0.3, 1);
  g.add(body, tail);
  const wings = [-1, 1].map(s => {
    const pivot = new Group();
    pivot.position.set(s * 0.04, 0.02, 0.02);
    const w = new BufferGeometry();
    // sayap meruncing: pangkal lebar, ujung menyapu ke belakang
    w.setAttribute('position', new Float32BufferAttribute([
      0, 0, 0.1, s * 0.5, 0, -0.08, 0, 0, -0.1,
      0, 0, 0.1, s * 0.25, 0, 0.04, s * 0.5, 0, -0.08,
    ], 3));
    w.computeVertexNormals();
    pivot.add(new Mesh(w, mat));
    g.add(pivot);
    return pivot;
  });
  g.rotation.order = 'YXZ';
  g.userData = { wings };
  return g;
}

export function createFlock(parent, { count = 9, reducedMotion = false } = {}) {
  const group = new Group();
  group.name = 'Flock';
  group.visible = false;
  // sangat jauh: hanya siluet samar yang larut ke warna langit, seperti bayang-bayang
  const mat = new MeshBasicMaterial({ color: '#5E6470', transparent: true, opacity: 0.45, side: 2, fog: false });
  const birds = Array.from({ length: count }, () => birdMesh(mat));
  birds.forEach(b => { b.scale.setScalar(1.1); group.add(b); });
  parent.add(group);

  let arrive = 1;
  const c0 = new Vector3(), c1 = new Vector3(), tan = new Vector3(), side = new Vector3();
  const posOf = (i, t, out) => {
    centre(t, c0);
    centre(t + 0.1, c1);
    tan.subVectors(c1, c0).normalize();
    side.crossVectors(UP, tan).normalize();
    // formasi V longgar: pemimpin di depan, sisanya bergantian kiri-kanan di belakangnya
    const row = Math.ceil(i / 2), s = i === 0 ? 0 : (i % 2 ? 1 : -1);
    out.copy(c0).addScaledVector(tan, -row * 1.3).addScaledVector(side, s * row * 1.15);
    // goyangan pribadi tiap burung
    out.x += 0.22 * Math.sin(t * 0.7 + i * 2.1) + 0.1 * Math.sin(t * 1.9 + i);
    out.y += 0.18 * Math.sin(t * 0.9 + i * 1.3) + row * 0.05;
    out.z += 0.22 * Math.cos(t * 0.6 + i * 1.7);
    return out.addScaledVector(FAR, 1 - arrive);
  };

  const p = new Vector3(), q = new Vector3(), r = new Vector3(), v = new Vector3(), v2 = new Vector3();
  return {
    group,
    birds,
    apply(state) {
      const { id, local } = state.chapter;
      group.visible = id === 'rumah';
      // datang dari kejauhan saat kamera mulai mundur memperlihatkan langit
      arrive = sm((local - 0.3) / 0.35);
    },
    update(time) {
      if (!group.visible) return;
      const t = reducedMotion ? 12 : time;
      birds.forEach((b, i) => {
        posOf(i, t, p);
        posOf(i, t + 0.05, q);
        posOf(i, t + 0.1, r);
        v.subVectors(q, p).normalize();
        v2.subVectors(r, q).normalize();
        const yaw = Math.atan2(v.x, v.z);
        const pitch = -Math.asin(Math.max(-1, Math.min(1, v.y)));
        // miring ke dalam belokan
        const turn = Math.atan2(v2.x, v2.z) - yaw;
        const bank = Math.max(-0.6, Math.min(0.6, -Math.atan2(Math.sin(turn), Math.cos(turn)) * 18));
        const f = reducedMotion ? 0 : flapAmount(i, t);
        const beat = Math.sin(t * 10 + i * 1.3);
        b.position.copy(p);
        b.position.y += beat * 0.03 * f;
        b.rotation.set(pitch, yaw, bank);
        b.userData.wings.forEach((w, k) => { w.rotation.z = (k ? -1 : 1) * (f * beat * 0.85 + (1 - f) * -0.12); });
      });
    },
  };
}
