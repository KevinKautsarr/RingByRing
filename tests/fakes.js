import * as THREE from 'three';

const mesh = name => {
  const m = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshStandardMaterial());
  m.name = name;
  return m;
};

/** Aset sintetis dengan nama node yang sama seperti GLB (tanpa WebGL). */
export function fakeAssets() {
  const tree = new THREE.Group();
  const trunk = mesh('Trunk');
  tree.add(trunk);
  trunk.add(mesh('Roots'));
  const b1 = mesh('Branch_1_00'); trunk.add(b1);
  const b1b = mesh('Branch_1_01'); trunk.add(b1b);
  const b2 = mesh('Branch_2_00'); b1.add(b2);
  const b3 = mesh('Branch_3_00'); b2.add(b3);
  const leaves = [];
  for (let i = 0; i < 3; i++) {
    const l = mesh(`Leaves_${String(i).padStart(2, '0')}`);
    b3.add(l);
    leaves.push(l);
  }
  leaves[0].add(mesh('Blossom_00'));
  leaves[1].add(mesh('Blossom_01'));

  const seed = new THREE.Group();
  seed.add(mesh('Seed_L'), mesh('Seed_R'));
  const sprout = new THREE.Group();
  const stem = mesh('Sprout_Stem');
  sprout.add(stem);
  stem.add(mesh('Sprout_Leaf_0'), mesh('Sprout_Leaf_1'), mesh('Sprout_Root'));
  const terrain = new THREE.Group();
  terrain.add(mesh('Terrain'), mesh('Underside'), mesh('Cutaway'));
  return { tree, seed, sprout, terrain };
}

export function getIn(assets, name) {
  for (const root of Object.values(assets)) {
    const o = root.getObjectByName?.(name);
    if (o) return o;
  }
  throw new Error(`node ${name} tidak ada`);
}

/** Ringkasan keadaan setiap node bernama: dipakai untuk uji "tanpa riwayat". */
export function snapshot(assets) {
  const out = {};
  for (const [key, root] of Object.entries(assets)) {
    root.traverse(o => {
      out[`${key}/${o.name || 'root'}`] = {
        visible: o.visible,
        position: o.position.toArray().map(v => +v.toFixed(6)),
        scale: o.scale.toArray().map(v => +v.toFixed(6)),
        rotation: [o.rotation.x, o.rotation.y, o.rotation.z].map(v => +v.toFixed(6)),
        color: o.material?.color?.getHexString(),
      };
    });
  }
  return out;
}
