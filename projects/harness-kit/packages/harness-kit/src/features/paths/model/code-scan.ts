import { MutableHashMap, Number, Option, Predicate, String } from 'effect';

import type { Program } from '#src/features/paths/model/code-program.ts';

/**
 * How many characters of the code a step of the scan reads at most: little enough that a step is a millisecond or two
 * of work, so that the fiber that runs it gives way to a timer between steps.
 */
export const SCAN_STEP = 32_768;

/**
 * Where a match lies in the code: from its first character to the one after its last. A span, not the text, so that a
 * caller that read a folded copy of the code (case folding keeps the length) can take the text of the original.
 */
export interface Span {
  readonly end: number;
  readonly start: number;
}

/**
 * Where a scan stands after a step.
 */
export interface ScanProgress {
  /**
   * Whether the code is read to its end or a match is found.
   */
  readonly done: boolean;
  /**
   * Where the match lies, if any.
   */
  readonly found: Option.Option<Span>;
}

/**
 * The part of the code a scan reads: from a place to a limit, where the match of a scan that stops there must end.
 */
export interface ScanBounds {
  readonly from: number;
  readonly limit: number;
}

/**
 * A scan of one code by one program, which a step at a time reads more of the code.
 */
export interface CodeScan {
  readonly step: () => ScanProgress;
}

/**
 * The code units below this are ASCII, which the tables of the scan hold.
 */
const ASCII = 128;

/**
 * The first code unit of a pair that makes one character of the code (a character is a code point).
 */
const PAIR_START = 0xd8_00;

/**
 * The last code unit of a pair.
 */
const PAIR_END = 0xdb_ff;

/**
 * The first character that takes a pair.
 */
export const PAIR_FIRST_CHARACTER = 0x1_00_00;

/**
 * The code unit of a dot.
 */
const DOT = 46;

/**
 * Whether each ASCII code unit matches a pattern: a table read in the place of a regular expression test for each
 * character of the code.
 */
const unitTable = (pattern: RegExp) => {
  return Uint8Array.from(
    {
      length: ASCII,
    },
    (_, unit) => {
      if (pattern.test(globalThis.String.fromCodePoint(unit))) {
        return 1;
      }

      return 0;
    },
  );
};

/**
 * A character that makes a name in code a member of a longer one when it comes before it: a name character, a closing
 * bracket or parenthesis or a `?`, since `process.env`, `os.environ`, `import.meta.env` and `obj?.env` hold `.env` as a
 * member of a name, not as a file.
 */
export const BEFORE_NAME = unitTable(/[\w$)\]?]/u);

/**
 * A character that makes more of a name when it follows one: a word character or a hyphen (`.envrc` is no `.env`).
 */
const MORE_NAME = unitTable(/[\w-]/u);

/**
 * A word character, which makes a member of a name when it follows a dot (`.pem.length`).
 */
const WORD = unitTable(/\w/u);

/**
 * Whether a table holds a code unit.
 */
export const holds = (table: Uint8Array, unit: number) => {
  return unit < ASCII && table[unit] === 1;
};

/**
 * What a program does for the characters it reads, found once: for each state its follow states, whether the pattern is
 * whole after it and whether a name character before it stops it, and, for each character of the code as it shows up,
 * the states that read it (a row).
 */
export interface Compiled {
  readonly accepts: Uint8Array;
  readonly asciiRows: (Uint8Array | undefined)[];
  readonly followFrom: Int32Array;
  /**
   * The follow states of each state, from `followFrom[state]` to `followFrom[state + 1]`.
   */
  readonly followIds: Int32Array;
  readonly literalStart: string;
  readonly notAfterName: Uint8Array;
  readonly otherRows: MutableHashMap.MutableHashMap<number, Uint8Array>;
  readonly program: Program;
  readonly starts: Int32Array;
}

/**
 * The compilations, by program.
 */
const COMPILED = new WeakMap<Program, Compiled>();

/**
 * The character a single start state reads and nothing else, which the scan jumps to with `indexOf` while no search
 * runs; none (the empty text) when the pattern starts in more ways.
 */
const literalStartOf = (program: Program) => {
  if (program.start.length !== 1) {
    return '';
  }

  const only = program.states[program.start[0] ?? 0]?.literal ?? '';

  if (only.length === 1) {
    return only;
  }

  return '';
};

/**
 * The follow states of all the states of a program, one after the other, and where each state's begin.
 */
const followTable = (program: Program) => {
  const ends = program.states.map((_, index) => {
    return program.states.slice(0, index + 1).reduce((sum, { follow }) => {
      return sum + follow.length;
    }, 0);
  });

  return {
    followFrom: Int32Array.from([0, ...ends]),
    followIds: Int32Array.from(
      program.states.flatMap(({ follow }) => {
        return follow;
      }),
    ),
  };
};

/**
 * A flag of each state of a program as a table.
 */
const flags = (program: Program, flag: 'accepts' | 'notAfterName') => {
  return Uint8Array.from(program.states, (state) => {
    if (state[flag]) {
      return 1;
    }

    return 0;
  });
};

/**
 * The compilation of a program.
 */
export const compile = (program: Program): Compiled => {
  const found = COMPILED.get(program);

  if (Predicate.isNotUndefined(found)) {
    return found;
  }

  const compiled: Compiled = {
    accepts: flags(program, 'accepts'),
    asciiRows: Array.from({
      length: ASCII,
    }),
    ...followTable(program),
    literalStart: literalStartOf(program),
    notAfterName: flags(program, 'notAfterName'),
    otherRows: MutableHashMap.empty(),
    program,
    starts: Int32Array.from(program.start),
  };

  COMPILED.set(program, compiled);

  return compiled;
};

/**
 * The states that read a character, found by asking each once.
 */
const rowFor = ({ program }: Compiled, character: number) => {
  const text = globalThis.String.fromCodePoint(character);

  return Uint8Array.from(program.states, ({ test }) => {
    if (test(text)) {
      return 1;
    }

    return 0;
  });
};

/**
 * The row of a character, kept for the next time the code shows it.
 */
export const rowOf = (compiled: Compiled, character: number) => {
  if (character < ASCII) {
    const known = compiled.asciiRows[character];

    if (Predicate.isNotUndefined(known)) {
      return known;
    }

    const created = rowFor(compiled, character);

    compiled.asciiRows[character] = created;

    return created;
  }

  return Option.getOrElse(MutableHashMap.get(compiled.otherRows, character), () => {
    const created = rowFor(compiled, character);

    MutableHashMap.set(compiled.otherRows, character, created);

    return created;
  });
};

/**
 * Whether the code after a match, from a code unit, continues the name it names: more name characters, or a member
 * (`.length`).
 */
export const continuesName = (code: string, from: number) => {
  const next = code.codePointAt(from) ?? 0;

  if (holds(MORE_NAME, next)) {
    return true;
  }

  return next === DOT && holds(WORD, code.codePointAt(from + 1) ?? 0);
};

/**
 * The character at a place of the code: a code point, so a pair of code units is one character.
 */
export const characterAt = (code: string, index: number) => {
  const unit = code.charCodeAt(index);

  const isPairStart = Number.between(unit, {
    maximum: PAIR_END,
    minimum: PAIR_START,
  });

  if (isPairStart) {
    return code.codePointAt(index) ?? unit;
  }

  return unit;
};

/**
 * The states a search is in, each once with where its text starts, the one that started first kept.
 */
interface Threads {
  active: number;
  /**
   * The states that read the next character.
   */
  current: Int32Array;
  currentStarts: Int32Array;
  following: Int32Array;
  followingStarts: Int32Array;
  /**
   * For each state, the turn it was added in: a state is among the current ones when its entry is the turn.
   */
  readonly marks: Int32Array;
  /**
   * Tells which states are among the current ones (a state is among them when its entry in the marks is the turn).
   */
  turn: number;
}

/**
 * Adds the states a pattern starts in at a place to the states that read the character there.
 */
const startAt = (compiled: Compiled, threads: Threads, index: number) => {
  compiled.starts.forEach((id) => {
    if (threads.marks[id] !== threads.turn) {
      threads.marks[id] = threads.turn;
      threads.current[threads.active] = id;
      threads.currentStarts[threads.active] = index;
      threads.active += 1;
    }
  });
};

/**
 * Where the text of a match starts and how many threads follow it, after the threads read a character.
 */
interface Read {
  follows: number;
  matched: number;
}

/**
 * What the threads that read a character do: those whose state reads it go on to its follow states, and the first of
 * them (the one that started first) whose state ends the pattern, with a name that ends where the pattern needs it to,
 * is the match.
 */
const readCharacter = (compiled: Compiled, threads: Threads, row: Uint8Array, reading: { readonly afterName: boolean; readonly endsName: boolean }): Read => {
  const read: Read = {
    follows: 0,
    matched: -1,
  };

  for (let place = 0; place < threads.active; place += 1) {
    const id = threads.current[place] ?? 0;

    if (row[id] !== 1 || (reading.afterName && compiled.notAfterName[id] === 1)) {
      continue;
    }

    const start = threads.currentStarts[place] ?? 0;

    if (read.matched < 0 && compiled.accepts[id] === 1 && reading.endsName) {
      read.matched = start;
    }

    for (let at = compiled.followFrom[id] ?? 0; at < (compiled.followFrom[id + 1] ?? 0); at += 1) {
      const next = compiled.followIds[at] ?? 0;

      if (threads.marks[next] !== threads.turn + 1) {
        threads.marks[next] = threads.turn + 1;
        threads.following[read.follows] = next;
        threads.followingStarts[read.follows] = start;
        read.follows += 1;
      }
    }
  }

  return read;
};

/**
 * A scan of the code by the program: the code is read in steps of at most `SCAN_STEP` characters with the states a
 * search is in kept in two buffers that the steps share. A character costs a table read for each state that may read
 * it, and nothing is read between two occurrences of the character a pattern starts with while no search runs
 * (`indexOf` jumps over them).
 */
export const startScan = (program: Program, code: string, bounds: ScanBounds): CodeScan => {
  const compiled = compile(program);

  const threads: Threads = {
    active: 0,
    current: new Int32Array(program.states.length),
    currentStarts: new Int32Array(program.states.length),
    following: new Int32Array(program.states.length),
    followingStarts: new Int32Array(program.states.length),
    marks: new Int32Array(program.states.length),
    turn: 1,
  };

  let index = bounds.from;
  let found = Option.none<Span>();

  /**
   * Reads the next characters of the code, up to a step's worth, until the code is read or a match is found.
   */
  const step = (): ScanProgress => {
    const stop = Math.min(bounds.limit, index + SCAN_STEP);

    while (index < stop && Option.isNone(found)) {
      if (threads.active === 0 && String.isNonEmpty(compiled.literalStart)) {
        const jump = code.indexOf(compiled.literalStart, index);

        index = jump === -1 ? bounds.limit : jump;

        if (index >= bounds.limit) {
          break;
        }
      }

      const character = characterAt(code, index);
      const width = character >= PAIR_FIRST_CHARACTER ? 2 : 1;

      startAt(compiled, threads, index);

      const read = readCharacter(compiled, threads, rowOf(compiled, character), {
        afterName: index > 0 && holds(BEFORE_NAME, code.charCodeAt(index - 1)),
        endsName: !program.wholeName || !continuesName(code, index + width),
      });

      if (read.matched >= 0) {
        found = Option.some({
          end: index + width,
          start: read.matched,
        });
      }

      [threads.current, threads.following] = [threads.following, threads.current];
      [threads.currentStarts, threads.followingStarts] = [threads.followingStarts, threads.currentStarts];
      threads.active = read.follows;
      threads.turn += 1;
      index += width;
    }

    return {
      done: Option.isSome(found) || index >= bounds.limit,
      found,
    };
  };

  return {
    step,
  };
};
