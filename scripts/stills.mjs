// Render 10 gambar statis (fallback tanpa WebGL):
// 1) hitung SceneState di setiap kunci kamera dengan kode yang sama seperti situs (lewat Vite SSR),
// 2) Blender merender PNG 1600×1000, 3) sharp mengonversi ke WebP di public/stills/.
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { createServer } from 'vite';
import sharp from 'sharp';

const server = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'error' });
let payload;
try {
  const { getSceneState } = await server.ssrLoadModule('/src/core/sceneState.js');
  const { sampleCamera } = await server.ssrLoadModule('/src/core/cameraPath.js');
  const { scatterLayout } = await server.ssrLoadModule('/src/scene/environment.js');
  const keys = (await server.ssrLoadModule('/src/core/data/cameraKeys.json')).default;
  const pose = await server.ssrLoadModule('/src/core/treePose.js');
  const N = 160; // lebih dari jumlah gugus/bunga di tree.glb; Blender memakai indeks yang ada
  const treePose = s => ({
    branch: { 1: pose.branchScale(1, s.growth, s.decay), 2: pose.branchScale(2, s.growth, s.decay), 3: pose.branchScale(3, s.growth, s.decay) },
    leafScale: Array.from({ length: N }, (_, i) => pose.leafScaleFor(i, s)),
    leafColor: Array.from({ length: N }, (_, i) => pose.leafColorFor(i, s)),
    blossom: Array.from({ length: N }, (_, j) => pose.blossomScaleFor(j, s)),
    opacity: pose.treeOpacity(s),
  });
  const chapterIds = new Set((await server.ssrLoadModule('/src/core/data/chapters.json')).default.map(c => c.id));
  const chapters = keys.filter(k => chapterIds.has(k.id)).map(k => {
    const s = getSceneState(k.at);
    return { id: k.id, camera: sampleCamera(k.at), state: s, tree: treePose(s) };
  });
  payload = { chapters, layout: scatterLayout() };
} finally {
  await server.close();
}

const work = mkdtempSync(join(tmpdir(), 'lingkar-stills-'));
const json = join(work, 'stills.json');
writeFileSync(json, JSON.stringify(payload));

const only = process.argv.slice(2);
const r = spawnSync(process.execPath, ['scripts/run-blender.mjs', 'render_stills.py', '--stills', work, ...only], {
  stdio: 'inherit',
  env: { ...process.env, LINGKAR_STILLS_JSON: json },
});
if (r.status !== 0) process.exit(r.status ?? 1);

const outDir = resolve('public/stills');
mkdirSync(outDir, { recursive: true });
for (const c of payload.chapters) {
  if (only.length && !only.includes(c.id)) continue;
  const info = await sharp(join(work, `${c.id}.png`)).webp({ quality: 78 }).toFile(join(outDir, `${c.id}.webp`));
  console.log(`[stills] ${c.id}.webp ${(info.size / 1024).toFixed(0)} KB`);
}
rmSync(work, { recursive: true, force: true });
