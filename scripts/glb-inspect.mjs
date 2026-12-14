import { readFileSync, statSync } from 'node:fs';

/** Membaca chunk JSON sebuah GLB: nama node, jumlah segitiga (per mesh), dan ukuran file. */
export function inspectGlb(path) {
  const buf = readFileSync(path);
  if (buf.readUInt32LE(0) !== 0x46546c67) throw new Error(`${path} bukan file GLB`);
  const jsonLength = buf.readUInt32LE(12);
  const json = JSON.parse(buf.subarray(20, 20 + jsonLength).toString('utf8'));
  const accessors = json.accessors ?? [];
  let triangles = 0;
  for (const mesh of json.meshes ?? []) {
    for (const prim of mesh.primitives) {
      if (prim.mode !== undefined && prim.mode !== 4) continue;
      const count = prim.indices !== undefined
        ? accessors[prim.indices].count
        : accessors[prim.attributes.POSITION].count;
      triangles += count / 3;
    }
  }
  return {
    nodeNames: (json.nodes ?? []).map(n => n.name).filter(Boolean),
    triangles,
    bytes: statSync(path).size,
  };
}
