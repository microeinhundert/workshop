import { areaOf, git, gitStatus } from './git-lib.mjs';
import { argumentsOr, countBy, lines, print } from './script-lib.mjs';

/**
 * How alike, in percent, a rename's two files must be before the survey trusts git's pairing.
 */
const TRUSTED_SIMILARITY = 80;

/**
 * The start of a conflict message of `git merge-tree`, followed by the conflict's kind in parentheses.
 */
const CONFLICT_PREFIX = 'CONFLICT (';

/**
 * A commit as one line: its short hash, its commit date and its subject.
 */
const commitLine = (ref) => {
  return git(['log', '-1', '--format=%h %cI %s', ref]).trim();
};

/**
 * Prints where the source forked from the target, how far each moved since, and the target's commits.
 */
const printFork = (target, source, base) => {
  const targetCommits = lines(git(['log', '--oneline', '--first-parent', `${base}..${target}`]));
  const sourceCommits = lines(git(['rev-list', '--first-parent', `${base}..${source}`]));

  print(
    `merge base  ${commitLine(base)}`,
    `target tip  ${commitLine(target)}`,
    `source tip  ${commitLine(source)}  (last commit: is the source still being pushed to?)`,
    `\ntarget is ${targetCommits.length} commits ahead, source ${sourceCommits.length}. The target's commits since the fork:`,
    ...targetCommits.map((commit) => {
      return `  ${commit}`;
    }),
  );
};

/**
 * The areas the target removed whole (no tree left at the target), each with the number of files it deleted there.
 */
const goneAreasOf = (changes, target) => {
  const deleted = changes
    .filter(([status]) => {
      return status === 'D';
    })
    .map(([, path]) => {
      return path;
    });

  return countBy(deleted, areaOf).filter(([area]) => {
    return git(['ls-tree', '-d', '--name-only', target, area], '').trim() === '';
  });
};

/**
 * Prints the areas the target removed whole, with the number of files it deleted in each.
 */
const printGoneAreas = (goneAreas) => {
  print(
    '\nareas the target removed whole (no tree left at the target), with the files deleted:',
    ...goneAreas.map(([area, count]) => {
      return `  ${area}  (${count})`;
    }),
  );
};

/**
 * How many paths of the target hold each blob, by the blob's hash.
 */
const blobCountsAt = (target) => {
  const blobs = lines(git(['ls-tree', '-r', target])).map((entry) => {
    const blob = entry.split(/\s+/u).at(2);

    return blob;
  });

  const counts = countBy(blobs, (blob) => {
    return blob;
  });

  return new Map(counts);
};

/**
 * The file name at the end of a path.
 */
const fileNameOf = (path) => {
  return path.split('/').at(-1);
};

/**
 * Why git's pairing of a rename may be wrong: the files differ in name, are under 80% alike, or the content is at
 * other paths of the target too. Empty when nothing is suspect.
 */
const suspicionsOf = (rename, target, blobCounts) => {
  const [status, from, to] = rename;
  const similarity = Number(status.slice(1));
  const copies = blobCounts.get(git(['rev-parse', `${target}:${to}`]).trim()) ?? 1;

  return [similarity < TRUSTED_SIMILARITY && `${similarity}% alike`, fileNameOf(from) !== fileNameOf(to) && 'renamed file', copies > 1 && `same content at ${copies - 1} other paths`].filter(Boolean);
};

/**
 * One rename as a line, marked "suspect" with its reasons where git may have paired unrelated files.
 */
const renameLine = (rename, target, blobCounts) => {
  const [, from, to] = rename;
  const reasons = suspicionsOf(rename, target, blobCounts);

  if (reasons.length === 0) {
    return `  move    ${from} -> ${to}`;
  }

  return `  suspect ${from} -> ${to}  (${reasons.join(', ')})`;
};

/**
 * Prints the target's renames, flagging the pairings git may have made wrongly.
 */
const printRenames = (changes, target) => {
  const blobCounts = blobCountsAt(target);

  const renames = changes.filter(([status]) => {
    return status.startsWith('R');
  });

  print(
    '\nthe target\'s renames. A "suspect" pairing joins files of different names, under 80% alike, or whose content the',
    'target holds at other paths too (a CLAUDE.md symlink, a stock tsconfig.json): git may have paired unrelated files,',
    "so the conflict hunks at the new path can come from the wrong file. Read the source's change at the old path instead:",
    ...renames.map((rename) => {
      return renameLine(rename, target, blobCounts);
    }),
  );
};

/**
 * Whether a path is one of the areas the target removed or lies inside one.
 */
const isInGoneArea = (path, goneAreas) => {
  return goneAreas.some(([area]) => {
    return path === area || path.startsWith(`${area}/`);
  });
};

/**
 * Prints the source's changes inside the areas the target removed, which go with the area.
 */
const printDroppedChanges = (source, base, goneAreas) => {
  const dropped = lines(git(['diff', '--name-only', base, source])).filter((path) => {
    return isInGoneArea(path, goneAreas);
  });

  print(
    "\nthe source's changes inside the areas the target removed (they go with the area):",
    ...countBy(dropped, areaOf).map(([area, count]) => {
      return `  ${area}  (${count} files)`;
    }),
  );
};

/**
 * Whether a conflict message of `git merge-tree` names a path.
 */
const isNamedIn = (message, path) => {
  const isInside = [` ${path} `, ` ${path}.`].some((part) => {
    return message.includes(part);
  });

  return isInside || message.endsWith(` ${path}`);
};

/**
 * The output of `git merge-tree --name-only` split into its conflicted paths and its conflict messages. A blank line
 * separates the two; a merge without messages has none.
 */
const mergeTreeParts = (stdout) => {
  const [, ...rest] = stdout.split('\n');
  const blank = rest.indexOf('');

  if (blank === -1) {
    return {
      messages: [],
      paths: rest.filter(Boolean),
    };
  }

  return {
    messages: rest.slice(blank + 1).filter((line) => {
      return line.startsWith(CONFLICT_PREFIX);
    }),
    paths: rest.slice(0, blank).filter(Boolean),
  };
};

/**
 * The conflicted files of a trial merge, each with the kind its last conflict message gives (`content` where no
 * message names the file).
 */
const trialMerge = (target, source) => {
  const trial = gitStatus(['merge-tree', '--write-tree', '--name-only', target, source]);
  const { messages, paths } = mergeTreeParts(trial.stdout);

  return paths.map((path) => {
    const message = messages.findLast((candidate) => {
      return isNamedIn(candidate, path);
    });

    return {
      kind: message === undefined ? 'content' : message.slice(CONFLICT_PREFIX.length, message.indexOf(')')),
      path,
    };
  });
};

/**
 * The kinds of the conflicts of one area, as `kind count` pairs.
 */
const kindsOf = (conflicts, area) => {
  const inArea = conflicts.filter((conflict) => {
    return areaOf(conflict.path) === area;
  });

  const kinds = countBy(inArea, (conflict) => {
    return conflict.kind;
  });

  return kinds
    .map(([kind, count]) => {
      return `${kind} ${count}`;
    })
    .join(', ');
};

/**
 * Prints what a trial merge conflicts on: by area and kind, then file by file, leaving out the removed areas.
 */
const printConflicts = (target, source, goneAreas) => {
  const conflicts = trialMerge(target, source);

  const live = conflicts.filter((conflict) => {
    return !isInGoneArea(conflict.path, goneAreas);
  });

  const areas = countBy(live, (conflict) => {
    return areaOf(conflict.path);
  });

  print(
    `\ntrial merge: ${conflicts.length === 0 ? 'clean' : `${conflicts.length} conflicted files`}`,
    `  ${conflicts.length - live.length} lie in areas the target removed; the rest, by area and kind:`,
    ...areas.map(([area, count]) => {
      return `  ${area}  (${count}: ${kindsOf(live, area)})`;
    }),
    ...live.map((conflict) => {
      return `    ${conflict.kind}  ${conflict.path}`;
    }),
  );
};

/**
 * Prints the whole survey of the two refs.
 */
const printSurvey = (target, source) => {
  const base = git(['merge-base', target, source]).trim();

  const changes = lines(git(['diff', '-M', '--name-status', base, target])).map((line) => {
    return line.split('\t');
  });

  const goneAreas = goneAreasOf(changes, target);

  printFork(target, source, base);
  printGoneAreas(goneAreas);
  printRenames(changes, target);
  printDroppedChanges(source, base, goneAreas);
  printConflicts(target, source, goneAreas);
};

/**
 * Surveys a reconciliation before anything is touched: where the source forked from the target, what the target did
 * since (commits, removed areas, renames, with the renames git may have paired wrongly flagged), and what a trial
 * merge conflicts on, by area and kind.
 *
 * Usage: `node survey.mjs <target> <source>` (refs, such as `origin/main origin/claude/some-branch`).
 */
const main = () => {
  const args = argumentsOr(2, 'node survey.mjs <target> <source>');

  if (args === null) {
    return;
  }

  const [target, source] = args;

  printSurvey(target, source);
};

main();
