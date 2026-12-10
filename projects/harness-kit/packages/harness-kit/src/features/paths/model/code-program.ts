import { Array, Data, Function, Match, pipe, type Predicate, String } from 'effect';

/**
 * What one part of a pattern stands for in code: a character a test accepts (`Character`, with the character itself
 * when it reads one only, and whether a name character before it makes the name it starts a member of a longer one), a
 * run of characters of a file name, which may be empty (`Run`), and any number of folders, each ending in its slash,
 * which may be none (`Folders`).
 */
export type Element = Data.TaggedEnum<{
  readonly Character: {
    readonly literal: string;
    readonly notAfterName: boolean;
    readonly test: Predicate.Predicate<string>;
  };
  readonly Folders: {
    readonly [Key in never]: never;
  };
  readonly Run: {
    readonly [Key in never]: never;
  };
}>;

/**
 * Builds the elements of a pattern.
 */
export const Element = Data.taggedEnum<Element>();

/**
 * A state of the automaton: the characters it consumes, the states that follow, and whether the pattern is whole after
 * it.
 */
export interface State {
  readonly accepts: boolean;
  readonly follow: readonly number[];
  readonly literal: string;
  readonly notAfterName: boolean;
  readonly test: Predicate.Predicate<string>;
}

/**
 * A pattern compiled to a nondeterministic automaton that reads the code once, a character at a time, however many
 * wildcards the pattern has: the states a search is in are at most as many as the pattern has parts.
 */
export interface Program {
  readonly accepts: boolean;
  /**
   * The texts the pattern holds as written, in order, which code that lacks any of them, or holds them in another
   * order, cannot match.
   */
  readonly literals: readonly string[];
  readonly start: readonly number[];
  readonly states: readonly State[];
  /**
   * Whether the match must end a name (no name character or member after it).
   */
  readonly wholeName: boolean;
}

/**
 * The states a position of a pattern leads to without reading a character, and whether the pattern may end there.
 */
interface Entry {
  readonly accepts: boolean;
  readonly ids: readonly number[];
}

/**
 * Where an element stands: its index, the entry of its own position and the entry of the rest after it.
 */
interface Position {
  readonly entry: Entry;
  readonly index: number;
  readonly rest: Entry;
}

/**
 * The two states of an element: the one that reads its characters and, for folders, the one that reads the slash that
 * ends a folder.
 */
type States = readonly [State, State];

/**
 * A code character: any but a quote, which ends the string that holds a name, and a newline.
 */
const isCodeCharacter: Predicate.Predicate<string> = (character) => {
  return !Array.contains(["'", '"', '\n'], character);
};

/**
 * A slash.
 */
const isSlash: Predicate.Predicate<string> = (character) => {
  return character === '/';
};

/**
 * A character of a file name as code writes it, which a wildcard of a glob stands for: any code character but a slash
 * (a wildcard never crosses a folder).
 */
export const isNameCharacter: Predicate.Predicate<string> = (character) => {
  return isCodeCharacter(character) && !isSlash(character);
};

/**
 * The state id of an element's own state.
 */
const mainId = (index: number) => {
  return index * 2;
};

/**
 * The state id of the slash that ends a folder of an element.
 */
const slashId = (index: number) => {
  return index * 2 + 1;
};

/**
 * A state that reads nothing, for the slot an element has no second state in.
 */
const UNUSED: State = {
  accepts: false,
  follow: [],
  literal: '',
  notAfterName: false,
  test: Function.constFalse,
};

/**
 * What follows the last element of a pattern: the pattern is whole, and no state is left.
 */
const NOTHING_LEFT: Entry = {
  accepts: true,
  ids: [],
};

/**
 * The states a position of a pattern leads to: its element's own and, for an element that may match nothing, those of
 * the rest.
 */
const entryOf = (rest: Entry, { element, index }: IndexedElement): Entry => {
  return Match.valueTags(element, {
    Character: () => {
      return {
        accepts: false,
        ids: [mainId(index)],
      };
    },
    Folders: () => {
      return {
        accepts: rest.accepts,
        ids: Array.prependAll(rest.ids, [mainId(index), slashId(index)]),
      };
    },
    Run: () => {
      return {
        accepts: rest.accepts,
        ids: Array.prepend(rest.ids, mainId(index)),
      };
    },
  });
};

/**
 * An element with its index in the pattern.
 */
interface IndexedElement {
  readonly element: Element;
  readonly index: number;
}

/**
 * The states of a folder wildcard: any code character stays in the folder name, a slash ends the folder and goes on to
 * another or to the rest.
 */
const foldersStates = ({ entry, index }: Position): States => {
  return [
    {
      accepts: false,
      follow: [mainId(index), slashId(index)],
      literal: '',
      notAfterName: false,
      test: isCodeCharacter,
    },
    {
      accepts: entry.accepts,
      follow: entry.ids,
      literal: '/',
      notAfterName: false,
      test: isSlash,
    },
  ];
};

/**
 * The states of an element that reads characters of a name, which go on to the given states.
 */
const readingStates = (next: Entry, reading: Pick<State, 'literal' | 'notAfterName' | 'test'>): States => {
  return [
    {
      accepts: next.accepts,
      follow: next.ids,
      ...reading,
    },
    UNUSED,
  ];
};

/**
 * The states an element has, given where it stands.
 */
const statesOf = ({ element, index }: IndexedElement, [entry, rest]: readonly [Entry, Entry]): States => {
  return Match.valueTags(element, {
    Character: ({ literal, notAfterName, test }) => {
      return readingStates(rest, {
        literal,
        notAfterName,
        test,
      });
    },
    Folders: () => {
      return foldersStates({
        entry,
        index,
        rest,
      });
    },
    Run: () => {
      return readingStates(entry, {
        literal: '',
        notAfterName: false,
        test: isNameCharacter,
      });
    },
  });
};

/**
 * The mark between the texts of a pattern that are written as they stand: a newline, which no wildcard stands for.
 */
const NOT_WRITTEN = '\n';

/**
 * What a part of a pattern stands for in the text it must hold as written: itself, or the mark between such texts.
 */
const writtenText = (element: Element) => {
  return Match.valueTags(element, {
    Character: ({ literal }) => {
      if (String.isNonEmpty(literal)) {
        return literal;
      }

      return NOT_WRITTEN;
    },
    Folders: Function.constant(NOT_WRITTEN),
    Run: Function.constant(NOT_WRITTEN),
  });
};

/**
 * The texts of a pattern that are written as they stand, in order.
 */
const literalTexts = (elements: readonly Element[]) => {
  return pipe(elements, Array.map(writtenText), Array.join(''), String.split(NOT_WRITTEN), Array.filter(String.isNonEmpty));
};

/**
 * The automaton of a pattern: its elements in order, and whether the match must end a name. The entries of the
 * positions are found from the end of the pattern backwards, the states of each element from its own entry and the one
 * after it.
 */
export const compileProgram = (elements: readonly Element[], wholeName: boolean): Program => {
  const indexed = Array.map(elements, (element, index): IndexedElement => {
    return {
      element,
      index,
    };
  });

  const entries = pipe(indexed, Array.scanRight(NOTHING_LEFT, entryOf));
  const start = Array.headNonEmpty(entries);

  return {
    accepts: start.accepts,
    literals: literalTexts(elements),
    start: start.ids,
    states: pipe(
      Array.zip(indexed, Array.zip(entries, Array.drop(entries, 1))),
      Array.flatMap(([element, around]) => {
        return statesOf(element, around);
      }),
    ),
    wholeName,
  };
};
