// Emberwick: The Sunken Garden — hand-in program for the make.fun maze bounty.
// Copies the static game and its screenshots into the output directory, then
// writes dossier.json with the kit library so the judge sees exactly the
// files that were handed in. Node 22 standard library only; no network.
import { cpSync, existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const repoRoot = dirname(fileURLToPath(import.meta.url));
const outputDir = resolve(process.env.MAKEFUN_OUTPUT_DIR ?? '/output');

// The grader mounts /output itself, so clear its contents but never remove
// the directory. Outside the grader MAKEFUN_OUTPUT_DIR stands in for it.
function prepareOutputDirectory(dir: string): void {
  mkdirSync(dir, { recursive: true });
  for (const entry of readdirSync(dir)) {
    rmSync(join(dir, entry), { recursive: true, force: true });
  }
}

function copyHandInTree(name: string): void {
  const source = join(repoRoot, name);
  if (!existsSync(source)) throw new Error(`missing ${name}/ beside main.ts`);
  cpSync(source, join(outputDir, name), { recursive: true });
}

prepareOutputDirectory(outputDir);
copyHandInTree('game');
copyHandInTree('screenshots');

const dossier = buildDossier(outputDir, {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 48 * 1024 * 1024,
  game_path_max_bytes: 1000,
});
writeFileSync(join(outputDir, 'dossier.json'), dossier);
const shotCount = readdirSync(join(outputDir, 'screenshots')).filter((name) => !name.startsWith('.')).length;
console.log(`emberwick: handed in game/, ${shotCount} screenshots and dossier.json (${dossier.length} bytes) -> ${outputDir}`);
