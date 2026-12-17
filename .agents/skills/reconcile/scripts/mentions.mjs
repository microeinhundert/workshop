// Compares the working tree's mentions of what the target removed with the target's own: every line that names a
// removed workspace (its package name or folder), a removed project, or an extra needle, and that the target does not
// hold at the same path. A source change that still imports, documents or configures removed code shows up here,
// although it merged cleanly. The line numbers are ignored, so a mention the target holds too never shows.
//
// Usage: node mentions.mjs <base> <target> [needle...]
import { clip, git, lines, root, workspacesAt } from './git-lib.mjs';

const [base, target, ...extra] = process.argv.slice(2);
if (!base || !target) {
  console.error('usage: node mentions.mjs <base> <target> [needle...]');
  process.exit(2);
}
process.chdir(root());

const kept = new Set(workspacesAt(target).map((workspace) => workspace.folder));
const removed = workspacesAt(base).filter((workspace) => !kept.has(workspace.folder));
const projectsAt = (ref) => new Set(lines(git(['ls-tree', '-d', '--name-only', `${ref}:projects`], '')));
const keptProjects = projectsAt(target);
const removedProjects = [...projectsAt(base)].filter((project) => !keptProjects.has(project));

const needles = [...new Set([...removed.flatMap((workspace) => [workspace.name, workspace.folder]), ...removedProjects.map((project) => `projects/${project}`), ...removedProjects, ...extra])];
if (needles.length === 0) {
  console.log('the target removed no workspace or project; pass the names to look for as needles');
  process.exit(0);
}
console.log(`needles: ${needles.join(', ')}\n`);

const grep = (ref) => {
  const args = ['grep', '-n', '-I', '-i', '-F', ...needles.flatMap((needle) => ['-e', needle])];
  const scope = ['--', '.', ':!package-lock.json', ':!**/CHANGELOG.md'];
  return lines(git(ref ? [...args, ref, ...scope] : [...args, ...scope], '')).map((hit) => {
    const rest = ref ? hit.slice(ref.length + 1) : hit;
    const [file, line, ...text] = rest.split(':');
    return { file, line, text: text.join(':') };
  });
};

const theirs = new Map();
for (const hit of grep(target)) {
  const key = `${hit.file}\0${hit.text}`;
  theirs.set(key, (theirs.get(key) ?? 0) + 1);
}
const extras = [];
for (const hit of grep(null)) {
  const key = `${hit.file}\0${hit.text}`;
  const left = theirs.get(key) ?? 0;
  if (left > 0) {
    theirs.set(key, left - 1);
  } else {
    extras.push(hit);
  }
}
for (const hit of extras) {
  console.log(`${hit.file}:${hit.line}: ${clip(hit.text.trim(), 180)}`);
}
console.log(`\n${extras.length} mentions the target does not hold. Done when this is 0, or each one left is named in the pull request with its reason.`);
