import { LookupTable } from '@microeinhundert/effect-kit';
import { Function, Iterable, MutableHashSet, Number, Option, Predicate, Schema, String } from 'effect';

import { type FilePath, type Found, foundBy } from '#src/shared/model/reading-rules.ts';

/**
 * An array or an object that is open where the scan stands.
 */
interface Frame {
  /**
   * The index or the key of the value that the scan is at.
   */
  readonly at: number | string;

  /**
   * The keys of an object so far, and nothing for an array.
   */
  readonly keys: MutableHashSet.MutableHashSet<string> | undefined;

  /**
   * What it stands in, and nothing for the outermost one.
   */
  readonly parent: Frame | undefined;
}

/**
 * What a scan says of a text.
 */
export interface Scanned {
  /**
   * How many commas it has, and so about how many values.
   */
  readonly commas: number;

  /**
   * How deep it is nested, up to one more than it may be.
   */
  readonly deepest: number;

  /**
   * The first places that it is refused for.
   */
  readonly found: readonly Found[];

  /**
   * How many such places there are beside those.
   */
  readonly more: number;
}

/**
 * How far a scan has come.
 */
interface Scan extends Scanned {
  readonly depth: number;
  readonly frame: Frame | undefined;
}

/**
 * A scan before the first token.
 */
const START: Scan = {
  commas: 0,
  deepest: 0,
  depth: 0,
  found: [],
  frame: undefined,
  more: 0,
};

/**
 * The most places that a scan keeps. It counts the others.
 */
const MOST_FOUND = 100;

/**
 * How deep a file may be nested. The scan looks no further into one that is deeper.
 */
export const MOST_NESTED = 32;

/**
 * An escape in a string of a JSON text. Only the first two characters of a long one matter: the others end no string.
 */
const ESCAPES = /\\["\\/bfnrtu]/gu;

/**
 * What stands for an escape, as long as it is, so that every place in the text stays the same.
 * Without escapes the scan finds the end of a string in one step: a pattern that skips them
 * itself runs out of stack on a long string, and takes minutes for one that is never closed.
 */
const MASK = '__';

/**
 * What of a JSON text without escapes the scan looks at: a string, with the colon after it where it is a key,
 * an object without a field, a bracket and a comma. Numbers and the three words say nothing here.
 */
const TOKENS = /"(?<text>[^"]*)(?:"(?<colon>\s*:)?|$)|\{\s*\}|[{}[\],]/gu;

/**
 * Where the value that the scan is at stands in the file.
 */
const pathOf = (frame: Frame | undefined): FilePath => {
  if (Predicate.isUndefined(frame)) {
    return [];
  }

  return [...pathOf(frame.parent), frame.at];
};

/**
 * A scan with one more place that the file is refused for.
 */
const telling = (scan: Scan, found: Found): Scan => {
  if (scan.found.length >= MOST_FOUND) {
    return {
      ...scan,
      more: scan.more + 1,
    };
  }

  return {
    ...scan,
    found: [...scan.found, found],
  };
};

/**
 * A scan that goes into an array or an object.
 */
const opened = (scan: Scan, inner: Omit<Frame, 'parent'>): Scan => {
  const depth = scan.depth + 1;

  return {
    ...scan,
    deepest: Number.max(scan.deepest, depth),
    depth,
    frame: {
      ...inner,
      parent: scan.frame,
    },
  };
};

/**
 * A scan that comes out of an array or an object.
 */
const closed = (scan: Scan): Scan => {
  return {
    ...scan,
    depth: scan.depth - 1,
    frame: scan.frame?.parent,
  };
};

/**
 * A scan that goes on to the next element. A comma in an object has its key after it.
 */
const advanced = (scan: Scan): Scan => {
  const { frame } = scan;
  const commas = scan.commas + 1;

  if (Predicate.isUndefined(frame) || !Predicate.isNumber(frame.at)) {
    return {
      ...scan,
      commas,
    };
  }

  return {
    ...scan,
    commas,
    frame: {
      ...frame,
      at: frame.at + 1,
    },
  };
};

/**
 * Whether an object without a field stands in the list of the framing blades, whose places count.
 */
const isBlade = (frame: Frame) => {
  return Predicate.isNumber(frame.at) && frame.parent?.at === 'Framing';
};

/**
 * A scan past an object without a field. The client's schemas take many of
 * them for a field that is left out, so no Schema sees them all.
 */
const pastEmpty = (scan: Scan): Scan => {
  const { frame } = scan;

  if (Predicate.isUndefined(frame) || isBlade(frame)) {
    return scan;
  }

  return telling(
    scan,
    foundBy('no-empty-object', {
      message: 'an empty object says nothing: leave the field out',
      path: pathOf(frame),
    }),
  );
};

/**
 * The begin of an escape in a string of a JSON text.
 */
const ESCAPE = /\\/u;

/**
 * Reads a string of a JSON text that has an escape in it.
 */
const readString = Schema.decodeOption(Schema.fromJsonString(Schema.String));

/**
 * What a key says, whether or not it is written with an escape.
 */
const keyOf = (written: string) => {
  if (!ESCAPE.test(written)) {
    return written;
  }

  return Option.getOrElse(readString(`"${written}"`), Function.constant(written));
};

/**
 * A scan at the value of a key. A JSON parser takes the later of two values and says nothing.
 */
const keyed = (scan: Scan, written: string): Scan => {
  const { frame } = scan;

  if (Predicate.isUndefined(frame) || Predicate.isUndefined(frame.keys)) {
    return scan;
  }

  const key = keyOf(written);

  const moved = {
    ...scan,
    frame: {
      ...frame,
      at: key,
    },
  };

  if (MutableHashSet.has(frame.keys, key)) {
    return telling(
      moved,
      foundBy('one-key-once', {
        message: 'the object has this key twice',
        path: pathOf(moved.frame),
      }),
    );
  }

  MutableHashSet.add(frame.keys, key);

  return moved;
};

/**
 * What each bracket and a comma does to a scan.
 */
const STEPS = LookupTable.make({
  ',': advanced,
  '[': (scan: Scan) => {
    return opened(scan, {
      at: 0,
      keys: undefined,
    });
  },
  ']': closed,
  '{': (scan: Scan) => {
    return opened(scan, {
      at: '',
      keys: MutableHashSet.empty(),
    });
  },
  '}': closed,
});

/**
 * A scan after a bracket, a comma or an object without a field.
 */
const stepped = (scan: Scan, token: string): Scan => {
  return Option.match(STEPS.lookup(token), {
    onNone: () => {
      return pastEmpty(scan);
    },
    onSome: (step) => {
      return step(scan);
    },
  });
};

/**
 * What takes a scan of a text past one more token.
 */
const scannerOf = (text: string) => {
  return (scan: Scan, { 0: token, 1: masked, 2: colon, index = 0 }: RegExpMatchArray): Scan => {
    if (scan.deepest > MOST_NESTED) {
      return scan;
    }

    if (Predicate.isUndefined(masked)) {
      return stepped(scan, token);
    }

    if (Predicate.isUndefined(colon)) {
      return scan;
    }

    const start = index + 1;

    return keyed(scan, String.slice(text, start, start + masked.length));
  };
};

/**
 * What a JSON text says that no parser tells: how deep it is nested, which keys stand twice in an object and which
 * objects are empty. Its work grows with the length of the text, whatever the text is, and it keeps no more than the
 * keys of the objects that are open. For a text that is no JSON it says nothing of use, and the parser refuses it.
 */
export const scanJson = (text: string): Scanned => {
  const masked = String.replaceAll(text, ESCAPES, MASK);

  return Iterable.reduce(String.matchAll(masked, TOKENS), START, scannerOf(text));
};
