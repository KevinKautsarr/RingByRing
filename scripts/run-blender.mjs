// Menjalankan script Python Blender lewat CLI (tanpa GUI).
// Pemakaian: node scripts/run-blender.mjs <script.py> [argumen tambahan...]
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';

const DEFAULT_EXE = 'C:\\Program Files\\Blender Foundation\\Blender 5.2\\blender.exe';
const exe = process.env.BLENDER_EXE || (existsSync(DEFAULT_EXE) ? DEFAULT_EXE : null);
if (!exe) {
  console.error('Set BLENDER_EXE to blender.exe path');
  process.exit(1);
}

const [script, ...rest] = process.argv.slice(2);
if (!script) {
  console.error('Pemakaian: node scripts/run-blender.mjs <script.py> [args]');
  process.exit(1);
}

const args = [
  '--background', '--factory-startup',
  '--python', resolve('scripts/blender', script),
  '--', '--out', resolve('public/models'), ...rest,
];
const result = spawnSync(exe, args, { stdio: 'inherit' });
process.exit(result.status ?? 1);
