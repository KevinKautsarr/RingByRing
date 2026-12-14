import { Vector3 } from 'three';

const s = new Vector3();

/**
 * Matikan bayangan objek yang sangat kecil di dunia (kelopak, daun mungil, ruas cacing, …): bayangannya
 * hanya beberapa piksel di peta bayangan dan tak terlihat, tapi tiap objek tetap satu draw call ekstra
 * per frame. Objek yang sedang berskala ~0 (akan tumbuh nanti) dibiarkan. Mengembalikan jumlah yang dimatikan.
 */
export function trimShadowCasters(root, minRadius = 0.1) {
  root.updateMatrixWorld(true);
  let n = 0;
  root.traverse(o => {
    if (!o.isMesh || o.isInstancedMesh || !o.castShadow || !o.geometry) return;
    if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
    o.getWorldScale(s);
    const k = Math.max(Math.abs(s.x), Math.abs(s.y), Math.abs(s.z));
    if (k < 1e-3) return;
    if (o.geometry.boundingSphere.radius * k < minRadius) { o.castShadow = false; n++; }
  });
  return n;
}
