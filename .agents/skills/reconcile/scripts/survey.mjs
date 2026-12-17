// Surveys a reconciliation before anything is touched: where the source forked from the target, what the target did
// since (commits, deleted areas, renames, with the renames git paired wrongly flagged), and what a trial merge
// conflicts on, by area and kind.
//
// Usage: node survey.mjs <target> <source>     (refs, e.g. origin/main origin/claude/some-branch)
import { areaOf, countBy, git, gitStatus, lines } from './git-lib.mjs';

const [target, source] = process.argv.slice(2);
if (!target || !source) {
  console.error('usage: node survey.mjs <target> <source>');
  process.exit(2);
}

const base = git(['merge-base', target, source]).trim();
const logLine = (ref) => git(['log', '-1', '--format=%h %cI %s', ref]).trim();
console.log(`merge base  ${logLine(base)}`);
console.log(`target tip  ${logLine(target)}`);
console.log(`source tip  ${logLine(source)}  (last commit: is the source still being pushed to?)`);

const targetCommits = lines(git(['log', '--oneline', '--first-parent', `${base}..${target}`]));
const sourceCommits = lines(git(['rev-list', '--first-parent', `${base}..${source}`]));
console.log(`\ntarget is ${targetCommits.length} commits ahead, source ${sourceCommits.length}. The target's commits since the fork:`);
for (const commit of targetCommits) {
  console.log(`  ${commit}`);
}

const targetChanges = lines(git(['diff', '-M', '--name-status', base, target])).map((line) => line.split('\t'));
const deleted = targetChanges.filter(([status]) => status === 'D').map(([, path]) => path);
const deletedAreas = countBy(deleted, areaOf);
const goneAreas = deletedAreas.filter(([area]) => git(['ls-tree', '-d', '--name-only', target, area], '').trim() === '');

console.log('\nareas the target removed whole (no tree left at the target), with the files deleted:');
for (const [area, count] of goneAreas) {
  console.log(`  ${area}  (${count})`);
}

const renames = targetChanges.filter(([status]) => status.startsWith('R'));
const basename = (path) => path.split('/').pop();
const blobCounts = new Map();
for (const entry of lines(git(['ls-tree', '-r', target]))) {
  const blob = entry.split(/\s+/)[2];
  blobCounts.set(blob, (blobCounts.get(blob) ?? 0) + 1);
}
console.log('\nthe target\'s renames. A "suspect" pairing joins files of different names, under 80% alike, or whose content the');
console.log('target holds at other paths too (a CLAUDE.md symlink, a stock tsconfig.json): git may have paired unrelated files,');
console.log("so the conflict hunks at the new path can come from the wrong file. Read the source's change at the old path instead:");
for (const [status, from, to] of renames) {
  const similarity = Number(status.slice(1));
  const copies = blobCounts.get(git(['rev-parse', `${target}:${to}`]).trim()) ?? 1;
  const reasons = [similarity < 80 && `${similarity}% alike`, basename(from) !== basename(to) && 'renamed file', copies > 1 && `same content at ${copies - 1} other paths`].filter(Boolean);
  console.log(`  ${reasons.length > 0 ? 'suspect' : 'move   '} ${from} -> ${to}${reasons.length > 0 ? `  (${reasons.join(', ')})` : ''}`);
}

const sourceChanged = lines(git(['diff', '--name-only', base, source]));
const droppedWithAreas = countBy(
  sourceChanged.filter((path) => goneAreas.some(([area]) => path === area || path.startsWith(`${area}/`))),
  areaOf,
);
console.log("\nthe source's changes inside the areas the target removed (they go with the area):");
for (const [area, count] of droppedWithAreas) {
  console.log(`  ${area}  (${count} files)`);
}

const trial = gitStatus(['merge-tree', '--write-tree', '--name-only', target, source]);
const [, ...rest] = trial.stdout.split('\n');
const blank = rest.indexOf('');
const conflicted = (blank === -1 ? rest : rest.slice(0, blank)).filter(Boolean);
const messages = (blank === -1 ? [] : rest.slice(blank + 1)).filter((line) => line.startsWith('CONFLICT ('));
const kindOf = new Map();
for (const message of messages) {
  const kind = message.slice('CONFLICT ('.length, message.indexOf(')'));
  for (const path of conflicted) {
    if (message.includes(` ${path} `) || message.endsWith(` ${path}`) || message.includes(` ${path}.`)) {
      kindOf.set(path, kind);
    }
  }
}

console.log(`\ntrial merge: ${trial.code === 0 ? 'clean' : `${conflicted.length} conflicted files`}`);
const inGone = (path) => goneAreas.some(([area]) => path.startsWith(`${area}/`));
const live = conflicted.filter((path) => !inGone(path));
console.log(`  ${conflicted.length - live.length} lie in areas the target removed; the rest, by area and kind:`);
for (const [area, count] of countBy(live, areaOf)) {
  const kinds = countBy(
    live.filter((path) => areaOf(path) === area),
    (path) => kindOf.get(path) ?? 'content',
  )
    .map(([kind, n]) => `${kind} ${n}`)
    .join(', ');
  console.log(`  ${area}  (${count}: ${kinds})`);
}
for (const path of live) {
  console.log(`    ${kindOf.get(path) ?? 'content'}  ${path}`);
}
