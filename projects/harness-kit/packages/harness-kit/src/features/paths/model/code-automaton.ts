import { Array, MutableHashMap, Option, Predicate, String } from 'effect';

import type { Program } from '#src/features/paths/model/code-program.ts';
import { BEFORE_NAME, characterAt, type CodeScan, compile, type Compiled, continuesName, holds, PAIR_FIRST_CHARACTER, rowOf, SCAN_STEP, type ScanProgress, type Span, startScan } from '#src/features/paths/model/code-scan.ts';

/**
 * How many characters before the end of a match the text a scan names may start at most: a match longer than this is
 * named by its last characters, so that no text of megabytes is named, and the search for where the match starts costs
 * little.
 */
const NAMED_TEXT = 1024;

/**
 * How many sets of states an automaton keeps before it forgets them and starts over: a pattern that can be in very many
 * sets of states at once costs time to find them again, but never memory without a bound.
 */
const MOST_SITUATIONS = 4096;

/**
 * The code units below this are ASCII, which have a class of their own in a table.
 */
const ASCII = 128;

/**
 * A move of the automaton: the situation after a character, and whether that character ended a match (the pattern is
 * whole after it, where the name it ends allows it).
 */
interface Move {
  readonly accepts: boolean;
  readonly to: Situation;
}

/**
 * The states a search may be in together, found once, with the moves it has made, by the class of a character and
 * whether a name character comes before it.
 */
interface Situation {
  readonly ids: Int32Array;
  readonly moves: (Move | undefined)[];
}

/**
 * What the scans of a program share: the situations found, the classes of characters (characters that the same states
 * read), and a buffer for finding moves.
 */
interface Automaton {
  readonly asciiClasses: Int32Array;
  readonly classes: MutableHashMap.MutableHashMap<string, number>;
  readonly compiled: Compiled;
  readonly marks: Int32Array;
  readonly otherClasses: MutableHashMap.MutableHashMap<number, number>;
  readonly rows: Uint8Array[];
  readonly situations: MutableHashMap.MutableHashMap<string, Situation>;
  turn: number;
}

/**
 * The automata, by program.
 */
const AUTOMATA = new WeakMap<Program, Automaton>();

/**
 * The situation of the states with the given ids, found or made.
 */
const situationOf = (automaton: Automaton, ids: Int32Array): Situation => {
  const key = ids.join(',');

  return Option.getOrElse(MutableHashMap.get(automaton.situations, key), () => {
    const made: Situation = {
      ids,
      moves: [],
    };

    MutableHashMap.set(automaton.situations, key, made);

    return made;
  });
};

/**
 * The automaton of a program, its situations as yet only the one in which no search runs.
 */
const automatonOf = (program: Program): Automaton => {
  const known = AUTOMATA.get(program);

  if (Predicate.isNotUndefined(known)) {
    return known;
  }

  const made: Automaton = {
    asciiClasses: new Int32Array(ASCII).fill(-1),
    classes: MutableHashMap.empty(),
    compiled: compile(program),
    marks: new Int32Array(program.states.length),
    otherClasses: MutableHashMap.empty(),
    rows: [],
    situations: MutableHashMap.empty(),
    turn: 0,
  };

  AUTOMATA.set(program, made);

  return made;
};

/**
 * The class of the characters that the same states read, given the row of one of them.
 */
const classOfRow = (automaton: Automaton, row: Uint8Array) => {
  const key = row.join('');

  return Option.getOrElse(MutableHashMap.get(automaton.classes, key), () => {
    const made = automaton.rows.length;

    automaton.rows.push(row);
    MutableHashMap.set(automaton.classes, key, made);

    return made;
  });
};

/**
 * The class of a character, found once for each character the code shows.
 */
const classOf = (automaton: Automaton, character: number) => {
  if (character < ASCII) {
    const known = automaton.asciiClasses[character] ?? -1;

    if (known >= 0) {
      return known;
    }

    const made = classOfRow(automaton, rowOf(automaton.compiled, character));

    automaton.asciiClasses[character] = made;

    return made;
  }

  return Option.getOrElse(MutableHashMap.get(automaton.otherClasses, character), () => {
    const made = classOfRow(automaton, rowOf(automaton.compiled, character));

    MutableHashMap.set(automaton.otherClasses, character, made);

    return made;
  });
};

/**
 * The states that follow those of a situation, together with those a search starts in, after a character that the given
 * row says which states read; and whether one of the states that read it ends the pattern.
 */
const advance = (automaton: Automaton, ids: Int32Array, reading: { readonly afterName: boolean; readonly row: Uint8Array }) => {
  const { compiled, marks } = automaton;
  const next: number[] = [];
  let accepts = false;

  automaton.turn += 1;

  for (const id of [...ids, ...compiled.starts]) {
    if (marks[id] === automaton.turn || reading.row[id] !== 1 || (reading.afterName && compiled.notAfterName[id] === 1)) {
      continue;
    }

    marks[id] = automaton.turn;
    accepts ||= compiled.accepts[id] === 1;

    for (let at = compiled.followFrom[id] ?? 0; at < (compiled.followFrom[id + 1] ?? 0); at += 1) {
      next.push(compiled.followIds[at] ?? 0);
    }
  }

  return {
    accepts,
    next: Int32Array.from(Array.dedupe(next)).sort(),
  };
};

/**
 * The move of a situation for a class of characters. When the automaton holds more situations than it keeps, it forgets
 * them first.
 */
const moveOf = (automaton: Automaton, from: Situation, reading: { readonly afterName: boolean; readonly class: number }): Move => {
  const slot = reading.class * 2 + (reading.afterName ? 1 : 0);
  const known = from.moves[slot];

  if (Predicate.isNotUndefined(known)) {
    return known;
  }

  const { accepts, next } = advance(automaton, from.ids, {
    afterName: reading.afterName,
    row: automaton.rows[reading.class] ?? new Uint8Array(),
  });

  if (MutableHashMap.size(automaton.situations) >= MOST_SITUATIONS) {
    MutableHashMap.clear(automaton.situations);
  }

  const made: Move = {
    accepts,
    to: situationOf(automaton, next),
  };

  from.moves[slot] = made;

  return made;
};

/**
 * The span of a match that ends at the given place: the match that starts first among those within the last characters
 * before it (`NAMED_TEXT`); those characters themselves when no match starts within them.
 */
const spanEndingAt = (program: Program, code: string, end: number): Span => {
  const from = Math.max(0, end - NAMED_TEXT);

  const { found } = startScan(program, code, {
    from,
    limit: end,
  }).step();

  return Option.getOrElse(found, () => {
    return {
      end,
      start: from,
    };
  });
};

/**
 * A scan of the code by the program that costs a table read for each character, however many states the pattern has:
 * the sets of states a search may be in are found as the code shows them, each once, with the set each character moves
 * them to. The first place where a match ends is found that way, and the text of the match from there
 * (`spanEndingAt`). The code is read in steps of at most `SCAN_STEP` characters, and nothing is read between two
 * occurrences of the character a pattern starts with while no search runs.
 */
export const startAutomatonScan = (program: Program, code: string): CodeScan => {
  const automaton = automatonOf(program);
  let situation = situationOf(automaton, new Int32Array());
  let index = 0;
  let found = Option.none<Span>();

  /**
   * Reads the next characters of the code, up to a step's worth, until the code is read or a match ends.
   */
  const step = (): ScanProgress => {
    const stop = Math.min(code.length, index + SCAN_STEP);

    while (index < stop && Option.isNone(found)) {
      if (situation.ids.length === 0 && String.isNonEmpty(automaton.compiled.literalStart)) {
        const jump = code.indexOf(automaton.compiled.literalStart, index);

        index = jump === -1 ? code.length : jump;

        if (index >= code.length) {
          break;
        }
      }

      const character = characterAt(code, index);
      const width = character >= PAIR_FIRST_CHARACTER ? 2 : 1;

      const move = moveOf(automaton, situation, {
        afterName: index > 0 && holds(BEFORE_NAME, code.charCodeAt(index - 1)),
        class: classOf(automaton, character),
      });

      if (move.accepts && (!program.wholeName || !continuesName(code, index + width))) {
        found = Option.some(spanEndingAt(program, code, index + width));
      }

      situation = move.to;
      index += width;
    }

    return {
      done: Option.isSome(found) || index >= code.length,
      found,
    };
  };

  return {
    step,
  };
};
