// Emberhold's hand-in program (Node 22, standard library only).
//
// The game itself is plain static files in game/ — no build step, no network, no library — and the
// screenshots in screenshots/ are real frames of it. This program copies both into the directory
// the grader reads (/output, or $MAKEFUN_OUTPUT_DIR when run locally) and writes dossier.json,
// the summary the judge sees, with the vendored make.fun library so the bytes match the gate's.
//
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
//
// The grader mounts /output itself and hands the program a user that may write inside it but not
// remove it, and every file it copies out of the read-only /bot keeps that read-only mode. So the
// program clears the entries inside the output directory (never the mount point), then hands the
// tree modes any reader can use: 0755 for directories, 0644 for files.

import { chmodSync, cpSync, existsSync, mkdirSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const ROOT = fileURLToPath(new URL('.', import.meta.url));
const OUT = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

/** The gate's own numbers (reference/gate.json): text, screenshots, game tree, index.html. */
const CAPS: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function copyTree(from: string, to: string): void {
  if (!existsSync(from)) throw new Error(`missing ${from}`);
  cpSync(from, to, { recursive: true });
}

/** Empty the output directory's entries; /output is a mount point and must not be removed. */
function clearInside(dir: string): void {
  for (const name of readdirSync(dir)) {
    const target = join(dir, name);
    try {
      chmodSync(target, 0o755);
    } catch {
      // a file already writable, or one that is not ours to chmod; the remove below reports it
    }
    rmSync(target, { recursive: true, force: true });
  }
}

/** Directories 0755 and files 0644: the grader reads this tree as another user. */
function openPermissions(dir: string): void {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) {
      chmodSync(path, 0o755);
      openPermissions(path);
    } else if (entry.isFile()) {
      chmodSync(path, 0o644);
    }
  }
}

/** Count the files and bytes a directory holds, for the build log. */
function measure(dir: string): { files: number; bytes: number } {
  let files = 0;
  let bytes = 0;
  const walk = (path: string): void => {
    for (const entry of readdirSync(path, { withFileTypes: true })) {
      const child = join(path, entry.name);
      if (entry.isDirectory()) walk(child);
      else if (entry.isFile()) {
        files += 1;
        bytes += statSync(child).size;
      }
    }
  };
  walk(dir);
  return { files, bytes };
}

function main(): void {
  // The mount point already exists in the grader; mkdir keeps a local run working too.
  mkdirSync(OUT, { recursive: true });
  clearInside(OUT);

  copyTree(join(ROOT, 'game'), join(OUT, 'game'));
  copyTree(join(ROOT, 'screenshots'), join(OUT, 'screenshots'));
  openPermissions(OUT);

  const game = measure(join(OUT, 'game'));
  const shots = measure(join(OUT, 'screenshots'));
  if (shots.files < 3 || shots.files > CAPS.screenshots!.max) {
    throw new Error(`screenshots/ holds ${shots.files} images; the gate takes 3 or 4`);
  }

  const started = performance.now();
  const dossier = buildDossier(OUT, CAPS);
  const dossierPath = join(OUT, 'dossier.json');
  writeFileSync(dossierPath, dossier);
  chmodSync(dossierPath, 0o644);
  const ms = Math.round(performance.now() - started);

  // One line a human can read in a build log: what went in and how big it came out.
  const kib = (bytes: number): string => `${(bytes / 1024).toFixed(1)} KiB`;
  console.log(`emberhold: game/ ${game.files} files, ${kib(game.bytes)} · screenshots/ ${shots.files} images, ${kib(shots.bytes)}`);
  console.log(`emberhold: dossier.json ${kib(dossier.length)} in ${ms} ms`);
}

try {
  main();
} catch (err) {
  if (err instanceof DossierError) {
    console.error(`emberhold: the gate would refuse this entry: ${err.message}`);
  } else {
    console.error(`emberhold: ${(err as Error).message}`);
  }
  process.exitCode = 1;
}
