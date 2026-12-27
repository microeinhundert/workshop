import { enterRoot, git } from './git-lib.mjs';
import { argumentsOr, clip, exitWith, lines, print } from './script-lib.mjs';

/**
 * How many characters of a change or its context a line shows, unless `--width` says otherwise.
 */
const DEFAULT_WIDTH = 160;

/**
 * How many words before a change a line shows, to place it in a line thousands of characters long.
 */
const CONTEXT_WORDS = 6;

/**
 * The two sides of the merge, as their index stages (`:2` ours, the target; `:3` theirs, the source); `:1` is the
 * merge base.
 */
const SIDES = [
  {
    label: 'TARGET (ours)',
    stage: 2,
  },
  {
    label: 'SOURCE (theirs)',
    stage: 3,
  },
];

/**
 * A hunk header of `git diff`, with the first line and the number of lines it covers on the old side.
 */
const HUNK_HEADER = /^@@ -(?<start>\d+)(?:,(?<count>\d+))? /u;

/**
 * The index stages a path holds during a merge (1, 2 and 3 where all three sides have it).
 */
const stagesOf = (path) => {
  const entries = lines(git(['ls-files', '-u', '--', path], ''));

  return new Set(
    entries.map((entry) => {
      const stage = entry.split(/\s+/u).at(2);

      return Number(stage);
    }),
  );
};

/**
 * The word diff of one stage against another, in git's porcelain form: one line per run of words, marked ` `, `-` or
 * `+`, and `~` for a line break.
 */
const wordDiff = (path, from, to) => {
  const args = ['diff', '--no-color', '--no-ext-diff', '-U0', '--word-diff=porcelain', `:${from}:${path}`, `:${to}:${path}`];

  return git(args).split('\n');
};

/**
 * The indexes of the items of a list that start a group.
 */
const startsWhere = (items, isStart) => {
  return [...items.keys()].filter((index) => {
    return isStart(items.at(index), index);
  });
};

/**
 * The hunks of a porcelain word diff, each with its header and its lines.
 */
const hunksOf = (diffLines) => {
  const starts = startsWhere(diffLines, (line) => {
    return line.startsWith('@@');
  });

  return starts.map((start, index) => {
    return {
      body: diffLines.slice(start + 1, starts.at(index + 1)).filter(Boolean),
      header: diffLines.at(start),
    };
  });
};

/**
 * The base lines a hunk covers, from its header: `base lines 3-5`, or `after base line 8` for an insertion.
 */
const baseLinesOf = (header) => {
  const { count, start } = HUNK_HEADER.exec(header).groups;
  const first = Number(start);
  const length = count === undefined ? 1 : Number(count);

  if (length === 0) {
    return `after base line ${first}`;
  }

  return `base lines ${first}-${first + length - 1}`;
};

/**
 * Whether a porcelain line removes or adds words.
 */
const isChangeLine = (line) => {
  return line.startsWith('-') || line.startsWith('+');
};

/**
 * The porcelain line before a hunk's line, or an empty text for its first line.
 */
const previousLine = (body, index) => {
  if (index === 0) {
    return '';
  }

  return body.at(index - 1);
};

/**
 * A line break of a hunk as a token: part of a change, on the side of the run before it, when it falls between two
 * changed runs, and an unchanged break otherwise.
 */
const breakToken = (body, index) => {
  const before = previousLine(body, index);
  const isInChange = isChangeLine(before) && isChangeLine(body.at(index + 1) ?? '');

  return {
    isChange: isInChange,
    kind: isInChange ? before.at(0) : ' ',
    text: '\n',
  };
};

/**
 * The tokens of a hunk: each run of words with its kind (` `, `-` or `+`) and whether it belongs to a change.
 */
const tokensOf = (body) => {
  return body.map((line, index) => {
    if (line.startsWith('~')) {
      return breakToken(body, index);
    }

    return {
      isChange: isChangeLine(line),
      kind: line.at(0),
      text: line.slice(1),
    };
  });
};

/**
 * The tokens of a hunk split into runs of changed and unchanged tokens, in order.
 */
const runsOf = (tokens) => {
  const starts = startsWhere(tokens, (token, index) => {
    return index === 0 || token.isChange !== tokens.at(index - 1).isChange;
  });

  return starts.map((start, index) => {
    return tokens.slice(start, starts.at(index + 1));
  });
};

/**
 * The text of the tokens of one kind of a run.
 */
const textOf = (run, kind) => {
  return run
    .filter((token) => {
      return token.kind === kind;
    })
    .map((token) => {
      return token.text;
    })
    .join('');
};

/**
 * Each change of a hunk as a line: the words before it, then what it removed and what it added.
 */
const changeLines = (body, width) => {
  const runs = runsOf(tokensOf(body));

  return runs.flatMap((run, index) => {
    const [first] = run;

    if (!first.isChange) {
      return [];
    }

    const before = index === 0 ? '' : textOf(runs.at(index - 1), ' ');
    const context = before.trim().split(/\s+/u).slice(-CONTEXT_WORDS).join(' ');
    const removed = JSON.stringify(clip(textOf(run, '-'), width));
    const added = JSON.stringify(clip(textOf(run, '+'), width));

    return [`  …${clip(context, width)} | -${removed} +${added}`];
  });
};

/**
 * Prints what one stage changed against another, hunk by hunk, word by word.
 */
const printChanges = (label, diffLines, width) => {
  const hunks = hunksOf(diffLines);

  if (hunks.length === 0) {
    print(`--- ${label}: no change`);

    return;
  }

  print(
    ...hunks.flatMap((hunk) => {
      return [`--- ${label}, ${baseLinesOf(hunk.header)}`].concat(changeLines(hunk.body, width));
    }),
  );
};

/**
 * Prints one side's change against the base, or what it did with the file where the base or the side lacks it. The
 * conflict is the file's path, its stages and the width of the report.
 */
const printSide = (conflict, side) => {
  const { path, stages, width } = conflict;

  if (!stages.has(side.stage)) {
    print(`--- ${side.label}: ${stages.has(1) ? 'deleted the file' : 'does not hold the file'}`);

    return;
  }

  if (!stages.has(1)) {
    const length = git(['show', `:${side.stage}:${path}`]).split('\n').length;

    print(`--- ${side.label}: added the file (${length} lines)`);

    return;
  }

  printChanges(side.label, wordDiff(path, 1, side.stage), width);
};

/**
 * The conflict the arguments name: the path, its index stages and the width of the report (`--width <n>`).
 */
const conflictOf = (args) => {
  const path = args.find((arg) => {
    return !arg.startsWith('--');
  });

  const widthAt = args.indexOf('--width');

  return {
    path,
    stages: stagesOf(path),
    width: widthAt === -1 ? DEFAULT_WIDTH : Number(args.at(widthAt + 1)),
  };
};

/**
 * Prints both sides' changes, or, where both sides added the file (add/add), the source's version against the
 * target's.
 */
const printConflict = (conflict) => {
  const { path, stages, width } = conflict;

  const isAddedTwice =
    !stages.has(1) &&
    [2, 3].every((stage) => {
      return stages.has(stage);
    });

  if (isAddedTwice) {
    print("no base stage: both sides added the file (add/add), so the source's version is shown against the target's");
    printChanges('SOURCE against TARGET', wordDiff(path, 2, 3), width);

    return;
  }

  SIDES.forEach((side) => {
    printSide(conflict, side);
  });
};

/**
 * Shows what each side changed in a conflicted file, word by word against the merge base, from the index stages. For
 * conflicts whose hunks cannot be read as lines: a Markdown paragraph or a table row thousands of characters long,
 * where both sides edited different words. Where both sides added the file (add/add), it shows the source's version
 * against the target's.
 *
 * Usage: `node conflict-words.mjs <path> [--width <n>]`, during the merge, the path relative to the repository root.
 */
const main = () => {
  const args = argumentsOr(1, 'node conflict-words.mjs <path> [--width <n>]');

  if (args === null) {
    return;
  }

  enterRoot();

  const conflict = conflictOf(args);

  if (conflict.stages.size === 0) {
    exitWith(1, `${conflict.path} is not conflicted: the index holds no merge stages for it.`);

    return;
  }

  printConflict(conflict);
};

main();
