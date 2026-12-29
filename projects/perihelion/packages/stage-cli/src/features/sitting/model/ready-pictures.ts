import { Array, DateTime, Function, HashMap, Option, Result } from 'effect';

import { SittingLate } from '#src/features/sitting/model/sitting-failures.ts';
import { picturesBegun, type Sitting } from '#src/features/sitting/model/sitting.ts';

/**
 * How a picture was made ready: when the stage had all that is sent for it, and
 * the second of the Show it stood at where it played into it, none where it is held.
 */
export interface PictureReady {
  readonly sentAt: DateTime.Utc;
  readonly stoodAt: Option.Option<number>;
}

/**
 * The pictures the stage was made ready for, by name.
 */
export type ReadyPictures = HashMap.HashMap<string, PictureReady>;

/**
 * The failure of a picture that is begun before the stage is ready for it.
 */
export const lateFor = (name: string) => {
  return SittingLate.make({
    message: `The picture ${name} was begun before the stage was ready for it. Where a first start compiled shaders, run it again; where the picture before it settles for many frames, give that one fewer.`,
  });
};

/**
 * Fails with `SittingLate`, naming them, where the run ended before the stage was made ready for some of its pictures.
 */
export const requireReady = ({ pictures }: Pick<Sitting, 'pictures'>, ready: ReadyPictures): Result.Result<void, SittingLate> => {
  const unready = Array.filterMap(pictures, ({ name }) => {
    if (HashMap.has(ready, name)) {
      return Result.failVoid;
    }

    return Result.succeed(name);
  });

  if (Array.isReadonlyArrayEmpty(unready)) {
    return Result.void;
  }

  return Result.fail(
    SittingLate.make({
      message: `The run ended before the stage had all that was to be sent for: ${Array.join(unready, ', ')}.`,
    }),
  );
};

/**
 * Fails with `SittingLate` where the finished log says that a picture was begun before the stage had all that was sent
 * for it: while the engine runs, a line it has logged may take it a fifth of a second to reach the file.
 */
export const requireInTime = ({ pictures }: Pick<Sitting, 'pictures'>, ready: ReadyPictures, logged: string): Result.Result<void, SittingLate> => {
  const begun = Array.drop(picturesBegun(logged), 1);

  const late = Array.findFirst(Array.zip(pictures, begun), ([{ name }, begunAt]) => {
    return Option.exists(HashMap.get(ready, name), ({ sentAt }) => {
      return DateTime.isLessThan(begunAt, sentAt);
    });
  });

  return Option.match(late, {
    onNone: Function.constant(Result.void),
    onSome: ([{ name }]) => {
      return Result.fail(lateFor(name));
    },
  });
};
