import { Array, Function, HashMap, Number, Option, pipe, Record, String, Tuple } from 'effect';

/**
 * Lines of a file that follow each other, counted from 1.
 */
export interface LineRange {
  readonly first: number;
  readonly last: number;
}

/**
 * The line a file's part of a difference starts with.
 */
const FILE_START = 'diff --git ';

/**
 * The head of a file in a difference: the path it has now, behind the prefix the difference is asked for with. A name
 * git quotes, for a quote, a backslash or a control character in it, is taken as git writes it, prefix and quotes
 * included, so it is never the path of a file.
 */
const FILE_HEAD = /^\+\+\+ (?:b\/|(?="))([^\t]*)/u;

/**
 * The head of a change: how many lines it takes away, where the lines it leaves start, and how many they are; a count
 * of one is not written.
 */
const CHANGE_HEAD = /^@@ -\d+(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/u;

/**
 * Where the reading of a difference stands: the file under way, and how many lines of the change under way are left.
 */
interface Reading {
  readonly file: string;
  readonly left: number;
}

/**
 * The lines of a file that a change leaves.
 */
interface FileChange {
  readonly file: string;
  readonly range: LineRange;
}

/**
 * What the head of a change says.
 */
interface ChangeHead {
  readonly change: Option.Option<FileChange>;
  /**
   * How many lines of the difference belong to it.
   */
  readonly lines: number;
}

/**
 * A count in the head of a change, one where it is not written.
 */
const countOf = (written: string | undefined) => {
  return pipe(Option.fromUndefinedOr(written), Option.flatMap(Number.parse), Option.getOrElse(Function.constant(1)));
};

/**
 * The change a line heads in the file under way: how many of the lines after it belong to it, and the lines it leaves
 * in the file, none where it only takes some away. None for a line that heads no change.
 */
const headedChange = ({ file }: Reading, line: string): Option.Option<ChangeHead> => {
  return Option.map(String.match(line, CHANGE_HEAD), ([, gone, start, count]) => {
    const first = countOf(start);
    const left = countOf(count);

    const change: FileChange = {
      file,
      range: {
        first,
        last: first + left - 1,
      },
    };

    return {
      change: left === 0 || String.isEmpty(file) ? Option.none() : Option.some(change),
      lines: countOf(gone) + left,
    };
  });
};

/**
 * The file a line heads, or the one under way where it heads none; none is under way where a file's part starts.
 */
const headedFile = ({ file }: Reading, line: string) => {
  if (String.startsWith(line, FILE_START)) {
    return '';
  }

  return pipe(
    String.match(line, FILE_HEAD),
    Option.flatMap(([, path]) => {
      return Option.fromUndefinedOr(path);
    }),
    Option.getOrElse(Function.constant(file)),
  );
};

/**
 * How many lines of the change under way are left after one of them; the note that a file ends without a line break is
 * none of them.
 */
const leftAfter = ({ left }: Reading, line: string) => {
  if (String.startsWith(line, '\\')) {
    return left;
  }

  return left - 1;
};

/**
 * The reading after a line of a difference, and the change the line heads where it leaves lines in the file. The lines
 * of a change are passed over by their number, so none is taken for a head, whatever it says.
 */
const readLine = (reading: Reading, line: string): readonly [Reading, Option.Option<FileChange>] => {
  if (reading.left > 0) {
    return Tuple.make(
      {
        ...reading,
        left: leftAfter(reading, line),
      },
      Option.none(),
    );
  }

  const head = headedChange(reading, line);

  return Tuple.make(
    {
      file: headedFile(reading, line),
      left: Option.match(head, {
        onNone: Function.constant(0),
        onSome: ({ lines }) => {
          return lines;
        },
      }),
    },
    Option.flatMap(head, ({ change }) => {
      return change;
    }),
  );
};

/**
 * The lines each file of a difference has gained or changed, by the file's path: a difference without context
 * (`git diff --unified=0`) whose new side is prefixed `b/`. A file whose name git quotes stands under the quoted name,
 * which starts with a quote.
 */
export const changedLinesIn = (diff: string): HashMap.HashMap<string, readonly LineRange[]> => {
  const start: Reading = {
    file: '',
    left: 0,
  };

  const [, changes] = Array.mapAccum(String.split(diff, '\n'), start, readLine);

  return pipe(
    Array.getSomes(changes),
    Array.groupBy(({ file }) => {
      return file;
    }),
    Record.map(
      Array.map(({ range }) => {
        return range;
      }),
    ),
    Record.toEntries,
    HashMap.fromIterable,
  );
};

/**
 * Whether lines have all changed.
 */
export const haveChanged = (changes: readonly LineRange[], { first, last }: LineRange) => {
  return Array.some(changes, (change) => {
    return change.first <= first && last <= change.last;
  });
};
