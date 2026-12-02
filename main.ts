// Sunset Ridge Grand Prix — the program that hands this entry in.
//
// It takes the finished game (the static files under game/) and the
// screenshots (under screenshots/) from beside this file, copies them into
// the grader's output directory, and writes /output/dossier.json there with
// the vendored make.fun helper. Run it outside the grader with:
//
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
//
// Node 22 runs this file's TypeScript as it stands; no build step, no
// dependency beyond the standard library.

import { cpSync, existsSync, lstatSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  buildDossier,
  DossierError,
  type DossierCaps,
} from './vendor/makefun-game.ts';

const repoRoot = fileURLToPath(new URL('.', import.meta.url));
const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The scorer's caps, from the kit's reference gate: at most 4 screenshots
// and 256 KiB each, at most 993 files / 48 MiB under game/, and no game path
// longer than 1000 bytes. buildDossier refuses anything over them.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function copyEntry(): void {
  mkdirSync(outDir, { recursive: true });
  cpSync(join(repoRoot, 'game'), join(outDir, 'game'), { recursive: true });
  const shots = join(repoRoot, 'screenshots');
  mkdirSync(join(outDir, 'screenshots'), { recursive: true });
  if (existsSync(shots)) cpSync(shots, join(outDir, 'screenshots'), { recursive: true });
}

// Every refusal buildDossier would raise for `dir`, one readable line each.
// buildDossier itself stops at its first refusal, so this lists them all.
function listRefusals(dir: string): string[] {
  const found: string[] = [];
  const fmt = (n: number): string => n.toLocaleString('en-US');
  const gameDir = join(dir, 'game');
  const shotsDir = join(dir, 'screenshots');

  const countFiles = (path: string): number => {
    let total = 0;
    let entries;
    try {
      entries = readdirSync(path, { withFileTypes: true });
    } catch {
      found.push(`dossier: ${path} cannot be read`);
      return 0;
    }
    for (const entry of entries) {
      const full = join(path, entry.name);
      if (entry.isDirectory()) total += countFiles(full);
      else total += 1;
      if (Buffer.byteLength(full) > caps.game_path_max_bytes) {
        found.push(`dossier cap: game_path_max_bytes: ${full} is over ${fmt(caps.game_path_max_bytes)} bytes`);
      }
    }
    return total;
  };

  const shotFiles = (() => {
    try {
      return readdirSync(shotsDir, { withFileTypes: true }).filter((e) => !e.isDirectory());
    } catch {
      return [];
    }
  })();
  if (shotFiles.length > caps.screenshots.max) {
    found.push(`dossier cap: screenshots.max: ${shotFiles.length} screenshots, max ${caps.screenshots.max}`);
  }
  for (const shot of shotFiles) {
    let size = 0;
    try {
      size = lstatSync(join(shotsDir, shot.name)).size;
    } catch {
      found.push(`dossier: screenshots/${shot.name} cannot be read`);
    }
    if (size > caps.screenshots.max_bytes) {
      found.push(`dossier cap: screenshots.max_bytes: screenshots/${shot.name} is ${fmt(size)} bytes, max ${fmt(caps.screenshots.max_bytes)}`);
    }
  }
  const files = countFiles(gameDir);
  if (files > caps.game_max_files) {
    found.push(`dossier cap: game_max_files: ${files} files, max ${fmt(caps.game_max_files)}`);
  }
  return found;
}

copyEntry();
try {
  writeFileSync(join(outDir, 'dossier.json'), buildDossier(outDir, caps));
  console.log('dossier written to', join(outDir, 'dossier.json'));
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  for (const line of listRefusals(outDir)) console.error(line);
  console.error(err.message);
  process.exitCode = 1;
}
