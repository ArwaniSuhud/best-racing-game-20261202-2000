// Senja Circuit's hand-in program (Node 22, standard library only): it copies
// game/ and screenshots/ from beside this file to /output and writes
// /output/dossier.json with the vendored make.fun library, exactly as the kit's
// starter does. Outside the grader's container, MAKEFUN_OUTPUT_DIR stands in
// for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
// The program is deterministic: two runs over the same repository write the
// same bytes, because it only copies files and lets buildDossier summarise them.

import { cpSync, existsSync, lstatSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The scorer's own caps: only text_max_bytes shapes the dossier's bytes; the
// others refuse an entry the scorer would refuse anyway (more than 4
// screenshots or one over 256 KiB; game/ over 993 files or 48 MiB, or a path
// under game/ over 1000 bytes).
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error(refusalReport(out, err));
  process.exitCode = 1;
}

// ---- refusal report: every reason buildDossier would refuse, in one go ----

// Walk a directory tree the way buildDossier walks it and list each file with
// its size, so the report can name the files behind a count or bytes cap.
function walkTree(dir: string): { path: string; bytes: number; isDir: boolean }[] {
  const found: { path: string; bytes: number; isDir: boolean }[] = [];
  const stack: string[] = [''];
  while (stack.length > 0) {
    const rel = stack.pop()!;
    const abs = rel === '' ? dir : join(dir, rel);
    let entries;
    try {
      entries = readdirSync(abs, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const e of entries) {
      const path = rel === '' ? e.name : `${rel}/${e.name}`;
      if (e.isDirectory()) {
        found.push({ path, bytes: 0, isDir: true });
        stack.push(path);
      } else if (e.isFile()) {
        found.push({ path, bytes: lstatSync(join(dir, path)).size, isDir: false });
      } else {
        found.push({ path, bytes: -1, isDir: false });
      }
    }
  }
  return found;
}

function refusalReport(dir: string, err: Error): string {
  const lines: string[] = [];
  const n = (v: number): string => v.toLocaleString('en-US');
  try {
    const game = walkTree(join(dir, 'game'));
    const files = game.filter((f) => !f.isDir);
    const entries = game.length;
    if (entries > 993) lines.push(`dossier cap: game/ has ${n(entries)} files and directories (max 993)`);
    const total = files.reduce((sum, f) => sum + Math.max(0, f.bytes), 0);
    if (total > 50331648) lines.push(`dossier cap: game/'s files come to ${n(total)} bytes (max 50,331,648)`);
    for (const f of files) {
      if (Buffer.byteLength(f.path) > 1000) lines.push(`dossier cap: game/${f.path} is a path over 1000 bytes`);
      if (f.bytes < 0) lines.push(`dossier: game/${f.path} is a symbolic link or special file`);
    }
    const index = files.find((f) => f.path === 'index.html');
    if (!index) lines.push('dossier: game/index.html is missing');
    else if (index.bytes > 1048576) lines.push(`dossier cap: game/index.html is ${n(index.bytes)} bytes (max 1,048,576)`);

    const shots = readdirSync(join(dir, 'screenshots'), { withFileTypes: true })
      .filter((e) => e.isFile() && !e.name.startsWith('.'))
      .map((e) => e.name)
      .sort();
    if (shots.length === 0) lines.push('dossier: screenshots/ holds no image (the first by name is the cover)');
    if (shots.length > 4) lines.push(`dossier cap: screenshots/ has ${n(shots.length)} files (max 4)`);
    for (const name of shots) {
      const bytes = lstatSync(join(dir, 'screenshots', name)).size;
      if (bytes > 262144) lines.push(`dossier cap: screenshots/${name} is ${n(bytes)} bytes (max 262,144)`);
    }
  } catch {
    // A file that went away mid-walk: buildDossier's own words still follow.
  }
  if (lines.length === 0) return `main.ts: no dossier.json written: ${err.message}`;
  return [
    `main.ts: no dossier.json written: buildDossier refuses this entry (${lines.length} ${lines.length === 1 ? 'reason' : 'reasons'}):`,
    ...lines.map((line) => `  ${line}`),
    `(buildDossier stopped at the first it met: ${err.message})`,
  ].join('\n');
}
