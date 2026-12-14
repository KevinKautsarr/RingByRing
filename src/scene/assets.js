import { LoadingManager } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';

// critters kecil (~8 KB) dan dibutuhkan sejak bab intro (burung pembawa biji)
const EARLY = ['terrain', 'environment', 'seed', 'sprout', 'tree', 'critters'];
const LATE = ['log'];

function prepare(root) {
  root.traverse(o => {
    if (o.isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
      if (o.material) o.material.flatShading = true;
    }
  });
  return root;
}

/**
 * Memuat aset 3D. Resolve setelah aset utama siap; `late` memuat batang tumbang & makhluk
 * di latar belakang (spec §14.2).
 */
export function loadAssets(baseUrl = '/models/', onProgress = () => {}) {
  // three r187 membawa decoder-nya sendiri (new URL(..., import.meta.url)), Vite menyertakannya.
  const draco = new DRACOLoader();
  const make = manager => new GLTFLoader(manager).setDRACOLoader(draco);
  const load = (loader, name) => loader.loadAsync(`${baseUrl}${name}.glb`).then(g => [name, prepare(g.scene)]);

  const manager = new LoadingManager();
  manager.onProgress = (_url, loaded, total) => onProgress(total ? loaded / total : 0);
  const early = make(manager);

  return Promise.all(EARLY.map(n => load(early, n))).then(entries => {
    onProgress(1);
    const lateLoader = make(new LoadingManager());
    const late = Promise.all(LATE.map(n => load(lateLoader, n))).then(Object.fromEntries);
    return { ...Object.fromEntries(entries), late };
  });
}
