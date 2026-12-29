import { Effect, Function, Option, Path } from 'effect';

/**
 * The path of the app a packaged Launcher runs from, whose program lies in its `Contents/MacOS`;
 * none for one that is not packaged, which runs in the app of Electron itself.
 */
export const runningBundle = Effect.fnUntraced(function* (program: string, isPackaged: boolean) {
  const path = yield* Path.Path;
  const bundle = path.resolve(program, '..', '..', '..');

  return Option.liftPredicate(bundle, Function.constant(isPackaged));
});
