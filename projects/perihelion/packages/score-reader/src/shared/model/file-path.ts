import { isJsonArray, isJsonObject, LookupTable } from '@microeinhundert/effect-kit';
import { Array, Function, Option, pipe, Predicate, Record, type Schema, String } from 'effect';

import type { FilePath } from '#src/shared/model/reading-rules.ts';

/**
 * The names of the channels of a colour, which the file shortens to a letter.
 */
const CHANNELS = LookupTable.make({
  blue: 'B',
  green: 'G',
  red: 'R',
});

/**
 * How a name of a yes or no begins in the code, `isStepped`, where the file writes `bIsStepped`.
 */
const SWITCH = /^is[A-Z]/u;

/**
 * How a name of a yes or no begins in the file.
 */
const FILE_SWITCH = /^bIs[A-Z]/u;

/**
 * The name that the file gives a field: a capital first, and the letter of Unreal before
 * a yes or no. The Schemas give a field that is missing by the file's name already.
 */
const fileNameOf = (name: string) => {
  if (FILE_SWITCH.test(name)) {
    return name;
  }

  return Option.getOrElse(CHANNELS.lookup(name), () => {
    const capitalised = String.capitalize(name);

    if (!SWITCH.test(name)) {
      return capitalised;
    }

    return `b${capitalised}`;
  });
};

/**
 * How far a path has been followed through the JSON of a file.
 */
interface Followed {
  readonly path: FilePath;
  readonly value: Schema.Json | undefined;
}

/**
 * The value of a key, where a value is an object that has it.
 */
const heldAt = (value: Schema.Json | undefined, key: string) => {
  return Option.flatMap(Option.liftPredicate(value, isJsonObject), Record.get(key));
};

/**
 * The next step into an object: by a key of the file, or by a name of the code.
 */
const steppedInto = ({ path, value }: Followed, name: string): Followed => {
  const key = Option.isSome(heldAt(value, name)) ? name : fileNameOf(name);

  return {
    path: [...path, key],
    value: Option.getOrUndefined(heldAt(value, key)),
  };
};

/**
 * A path a step further in, where the file repeats the name of a field: `"Beats": { "Beats": 4 }`.
 */
const intoRepeated = ({ path, value }: Followed): Option.Option<Followed> => {
  return pipe(
    Array.last(path),
    Option.filter(Predicate.isString),
    Option.flatMap((key) => {
      return Option.map(heldAt(value, key), (held) => {
        return {
          path: [...path, key],
          value: held,
        };
      });
    }),
  );
};

/**
 * A path a step further in, at the one value of a channel: `"Color": { "Values": [{ "Preset": "Key" }] }`.
 */
const intoSingle = ({ path, value }: Followed): Option.Option<Followed> => {
  return pipe(
    heldAt(value, 'Values'),
    Option.filter(isJsonArray),
    Option.flatMap(Array.head),
    Option.map((single) => {
      return {
        path: [...path, 'Values', 0],
        value: single,
      };
    }),
  );
};

/**
 * What a path has come to, further in where only there is the next name: the file has steps that the code has not.
 */
const furtherIn = (at: Followed, name: string): Followed => {
  const places = [at, ...Option.toArray(intoRepeated(at)), ...Option.toArray(intoSingle(at))];

  const holding = Array.findFirst(places, ({ value }) => {
    return Option.isSome(heldAt(value, name)) || Option.isSome(heldAt(value, fileNameOf(name)));
  });

  return Option.getOrElse(holding, Function.constant(at));
};

/**
 * One step of a path through the JSON of a file.
 */
const followed = (at: Followed, step: PropertyKey): Followed => {
  if (!Predicate.isNumber(step)) {
    const name = String.String(step);

    return steppedInto(furtherIn(at, name), name);
  }

  const element = Option.flatMap(Option.liftPredicate(at.value, isJsonArray), Array.get(step));

  return {
    path: [...at.path, step],
    value: Option.getOrUndefined(element),
  };
};

/**
 * A path as the file has it. The Schemas name a field that is wrong by itself as the file
 * does, and fields that do not fit together as the code does, so a path may have both.
 */
export const filePathOf = (json: Schema.Json, path: readonly PropertyKey[]): FilePath => {
  const start: Followed = {
    path: [],
    value: json,
  };

  return Array.reduce(path, start, followed).path;
};

/**
 * The most characters of a key or an ID that a refusal repeats, as many as the longest ID has.
 */
const MOST_REPEATED = 64;

/**
 * A key or an ID of a file as a refusal repeats it. One that the format
 * refuses may be as long as the file, and a hundred refusals may have it.
 */
const repeated = (given: string) => {
  if (given.length <= MOST_REPEATED) {
    return given;
  }

  return `${String.slice(given, 0, MOST_REPEATED)}…`;
};

/**
 * A path in one text: `Lanes[0].Clips[2].StartBeat`.
 */
export const pathText = (path: FilePath) => {
  return Array.reduce(path, '', (text, step) => {
    if (Predicate.isNumber(step)) {
      return `${text}[${step}]`;
    }

    if (String.isEmpty(text)) {
      return repeated(step);
    }

    return `${text}.${repeated(step)}`;
  });
};

/**
 * How many steps of a path lead to a Clip: `Lanes`, its Lane, `Clips` and its place there.
 */
const CLIP_STEPS = 4;

/**
 * The ID of the Clip that a path leads into, if it leads into one that has an ID.
 */
export const clipOf = (json: Schema.Json, path: FilePath) => {
  const start: Followed = {
    path: [],
    value: json,
  };

  const { path: way, value } = Array.reduce(Array.take(path, CLIP_STEPS), start, followed);

  return pipe(
    heldAt(value, 'Id'),
    Option.filter(Predicate.isString),
    Option.filter(() => {
      return way.length === CLIP_STEPS && Array.contains(way, 'Clips');
    }),
    Option.map(repeated),
  );
};
