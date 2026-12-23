import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const path = resolve(root, 'public/models/shibu-sample.vrm');
const parts = await Promise.all([1,2,3].map(n => readFile(resolve(root, 'assets/model/shibu-sample.vrm.part'+String(n).padStart(2,'0')))));
const model = Buffer.concat(parts);
const digest = createHash('sha256').update(model).digest('hex');
if (digest !== 'b7bcad5e5890abc4d7c65f9afc31da2445db03197d44f1ec10447f9db5abeaff') throw new Error('The model parts failed SHA-256 verification.');
const existing = await readFile(path).catch(() => null);
if (!existing || !existing.equals(model)) {
  await mkdir(dirname(path), {recursive:true});
  await writeFile(path, model);
}
console.log('CC0 model asset verified.');
