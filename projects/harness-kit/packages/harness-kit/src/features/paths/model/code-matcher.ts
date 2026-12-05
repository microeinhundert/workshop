import { Array, Option, pipe, String } from 'effect';

import type { Program, State } from '#src/features/paths/model/code-program.ts';

/**
 * A character that makes a name in code a member of a longer one when it comes before it: a name character, a closing
 * bracket or parenthesis or a `?`, since `process.env`, `os.environ`, `import.meta.env` and `obj?.env` hold `.env` as a
 * member of a name, not as a file.
 */
const BEFORE_NAME = /[\w$)\]?]/u;

/**
 * A character that makes more of a name when it follows one: a word character or a hyphen (`.envrc` is no `.env`).
 */
const MORE_NAME = /[\w-]/u;

/**
 * A word character, which makes a member of a name when it follows a dot (`.pem.length`).
 */
const WORD = /\w/u;

/**
 * A search in progress: a state of the automaton, and where the text it has read so far starts.
 */
interface Thread {
  readonly id: number;
  readonly start: number;
}

/**
 * Where a search stands after a character: its threads, one for each state, the one that started first kept, and the
 * text found once there is one.
 */
interface Search {
  readonly found: Option.Option<string>;
  readonly threads: readonly Thread[];
}

/**
 * The character being read, where it stands in the code and what came before it.
 */
interface Reading {
  readonly character: string;
  readonly index: number;
  readonly previous: string;
}

/**
 * A search that has read nothing.
 */
const NOT_STARTED: Search = {
  found: Option.none(),
  threads: [],
};

/**
 * Whether the characters after a match continue the name it names: more name characters, or a member (`.length`).
 */
const continuesName = (characters: readonly string[], end: number) => {
  const next = characters[end + 1] ?? '';

  if (MORE_NAME.test(next)) {
    return true;
  }

  return next === '.' && WORD.test(characters[end + 2] ?? '');
};

/**
 * Whether a state may read a character after the one before it: it needs no name character before it, or none comes.
 */
const startsAfter = ({ notAfterName }: State, previous: string) => {
  return !notAfterName || !BEFORE_NAME.test(previous);
};

/**
 * Whether a state accepts the character being read: its test, and no name character before it when the state needs none.
 */
const accepting = (state: State, { character, previous }: Reading) => {
  return state.test(character) && startsAfter(state, previous);
};

/**
 * Whether the name the pattern names ends after a character: the pattern need not end one, or no more of the name follows.
 */
const endsName = (program: Program, characters: readonly string[], index: number) => {
  return !program.wholeName || !continuesName(characters, index);
};

/**
 * Whether the program is whole after a state that read a character of the code: the state ends the pattern, and the name
 * ends too when the pattern must end one.
 */
const completes = (program: Program, characters: readonly string[], index: number) => {
  return (state: State) => {
    return state.accepts && endsName(program, characters, index);
  };
};

/**
 * The threads that read the character: those of the search and one more that starts at it.
 */
const readers = (program: Program, search: Search, reading: Reading) => {
  const started = Array.map(program.start, (id): Thread => {
    return {
      id,
      start: reading.index,
    };
  });

  return Array.filter([...search.threads, ...started], ({ id }) => {
    return Option.exists(Array.get(program.states, id), (state) => {
      return accepting(state, reading);
    });
  });
};

/**
 * The threads that follow the ones that read a character, one for each state, the one that started first kept.
 */
const followers = (program: Program, read: readonly Thread[]) => {
  return pipe(
    read,
    Array.flatMap(({ id, start }) => {
      return pipe(
        Array.get(program.states, id),
        Option.toArray,
        Array.flatMap(({ follow }) => {
          return follow;
        }),
        Array.map((next): Thread => {
          return {
            id: next,
            start,
          };
        }),
      );
    }),
    Array.dedupeWith((left, right) => {
      return left.id === right.id;
    }),
  );
};

/**
 * The search after one more character: each thread that reads it moves on, a new one starts at it, and the first match to
 * end there is the text found.
 */
const advance = (program: Program, characters: readonly string[]) => {
  return (search: Search, character: string, index: number): Search => {
    if (Option.isSome(search.found)) {
      return search;
    }

    const read = readers(program, search, {
      character,
      index,
      previous: characters[index - 1] ?? '',
    });

    const ended = Array.findFirst(read, ({ id }) => {
      return Option.exists(Array.get(program.states, id), completes(program, characters, index));
    });

    return {
      found: Option.map(ended, ({ start }) => {
        return pipe(characters, Array.drop(start), Array.take(index + 1 - start), Array.join(''));
      }),
      threads: followers(program, read),
    };
  };
};

/**
 * The first text of the code that the program matches, the one that starts first, found in a time proportional to the
 * length of the code and the size of the pattern; none when the code holds none.
 */
export const findMatch = (program: Program, code: string): Option.Option<string> => {
  if (program.accepts) {
    return Option.some('');
  }

  if (!pipe(code, String.includes(program.required))) {
    return Option.none();
  }

  const characters = Array.fromIterable(code);

  return pipe(characters, Array.reduce(NOT_STARTED, advance(program, characters)), ({ found }) => {
    return found;
  });
};
