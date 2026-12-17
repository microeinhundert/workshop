// Shows what each side changed in a conflicted file, word by word against the merge base, from the index stages
// (:1 base, :2 ours = the target, :3 theirs = the source). For conflicts whose hunks cannot be read as lines: a
// Markdown paragraph or a table row thousands of characters long, where both sides edited different words.
//
// Usage: node conflict-words.mjs <path> [--width <n>]     (run during the merge, path relative to the repository root)
import { git, root } from './git-lib.mjs';

const args = process.argv.slice(2);
const path = args.find((arg) => !arg.startsWith('--'));
const widthAt = args.indexOf('--width');
const width = widthAt === -1 ? 160 : Number(args[widthAt + 1]);
if (!path) {
  console.error('usage: node conflict-words.mjs <path> [--width <n>]');
  process.exit(2);
}
process.chdir(root());

const stage = (n) => {
  const text = git(['show', `:${n}:${path}`], null);
  return text === null ? null : text.split('\n');
};
const [base, ours, theirs] = [stage(1), stage(2), stage(3)];

// The longest common subsequence of two lists, as a list of edit operations (equal, delete, insert).
const diff = (a, b) => {
  const rows = a.length + 1;
  const cols = b.length + 1;
  if (rows * cols > 4e7) {
    return [{ a: a.slice(), b: b.slice(), op: 'replace' }];
  }
  const table = Array.from({ length: rows }, () => new Uint32Array(cols));
  for (let i = a.length - 1; i >= 0; i -= 1) {
    for (let j = b.length - 1; j >= 0; j -= 1) {
      table[i][j] = a[i] === b[j] ? table[i + 1][j + 1] + 1 : Math.max(table[i + 1][j], table[i][j + 1]);
    }
  }
  const ops = [];
  let i = 0;
  let j = 0;
  const push = (op, x, y) => {
    const last = ops.at(-1);
    if (last && last.op === op) {
      last.a.push(...x);
      last.b.push(...y);
    } else {
      ops.push({ a: [...x], b: [...y], op });
    }
  };
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && a[i] === b[j]) {
      push('equal', [a[i]], [b[j]]);
      i += 1;
      j += 1;
    } else if (j < b.length && (i === a.length || table[i][j + 1] >= table[i + 1][j])) {
      push('change', [], [b[j]]);
      j += 1;
    } else {
      push('change', [a[i]], []);
      i += 1;
    }
  }
  return ops;
};

const clip = (text) => (text.length > width ? `${text.slice(0, width - 1)}…` : text);

const report = (label, from, to) => {
  if (to === null) {
    console.log(`--- ${label}: deleted the file`);
    return;
  }
  let line = 1;
  for (const op of diff(from, to)) {
    if (op.op === 'equal') {
      line += op.a.length;
      continue;
    }
    console.log(`--- ${label}, base lines ${line}-${line + Math.max(op.a.length - 1, 0)}`);
    const before = op.a.join('\n').split(' ');
    const after = op.b.join('\n').split(' ');
    let context = [];
    for (const word of diff(before, after)) {
      if (word.op === 'equal') {
        context = word.a.slice(-6);
        continue;
      }
      console.log(`  …${clip(context.join(' '))} | -${JSON.stringify(clip(word.a.join(' ')))} +${JSON.stringify(clip(word.b.join(' ')))}`);
    }
    line += op.a.length;
  }
};

if (base === null) {
  console.log('no base stage: both sides added the file (add/add), so each is shown against an empty file');
}
report('TARGET (ours)', base ?? [], ours);
report('SOURCE (theirs)', base ?? [], theirs);
