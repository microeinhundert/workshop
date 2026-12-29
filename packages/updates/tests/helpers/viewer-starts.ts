import { Array, Deferred, Effect, Function, Match, MutableRef, Option, Record } from 'effect';

import type { VersionInstall, VersionTrial } from '#src/features/install/model/version-install.ts';

/**
 * How a start of a stand-in viewer goes: it runs, it ends by itself with a fault before it runs, it is ended from
 * outside before it runs, or it never begins, as where something else holds what it needs.
 */
export type Manner = 'breaks-off' | 'fails' | 'never-begins' | 'works';

/**
 * How the starts of the Versions of a stand-in viewer go, by their numbers. One that is not named works.
 */
type Manners = { readonly [Version in string]: Manner };

/**
 * Tells of a start what its manner says.
 */
const toldOf = (manner: Manner, { begun, failed, working }: VersionTrial) => {
  return Match.value(manner).pipe(
    Match.when('breaks-off', Function.constant(begun)),
    Match.when('fails', () => {
      return Effect.andThen(begun, failed);
    }),
    Match.when('never-begins', Function.constant(Effect.void)),
    Match.when('works', () => {
      return Effect.andThen(begun, working);
    }),
    Match.exhaustive,
  );
};

/**
 * Starts the viewer once, as a person does who presses the button once, and gives
 * the numbers of the Versions that were started for it, one after the other.
 */
export const startViewer = Effect.fnUntraced(function* ({ starter }: VersionInstall, manners: Manners = {}) {
  const started = MutableRef.make<readonly string[]>([]);
  const viewer = yield* Effect.flatMap(starter, Effect.fromOption);

  yield* viewer.run((trial) => {
    MutableRef.update(started, Array.append<string>(trial.version));

    return toldOf(Option.getOrElse(Record.get(manners, trial.version), Function.constant<Manner>('works')), trial);
  });

  return MutableRef.get(started);
});

/**
 * Starts the viewer, says of the start what its manner does, and keeps the viewer running for as long as the effect
 * runs, which gets the number of its Version. The start is cut short then, as where a person cancels it.
 */
export const whileStarted = Effect.fnUntraced(function* <Value, Failure, Requirements>({ starter }: VersionInstall, manner: Manner, use: (version: string) => Effect.Effect<Value, Failure, Requirements>) {
  const viewer = yield* Effect.flatMap(starter, Effect.fromOption);
  const running = yield* Deferred.make<string>();

  const start = viewer.run((trial) => {
    return toldOf(manner, trial).pipe(Effect.andThen(Deferred.succeed(running, trial.version)), Effect.andThen(Effect.never));
  });

  return yield* Effect.raceFirst(start, Effect.flatMap(Deferred.await(running), use));
});

/**
 * The Version that a start would run now, none while there is none. Nothing begins for it.
 */
export const nextVersion = Effect.fnUntraced(function* ({ starter }: VersionInstall) {
  const viewer = yield* starter;

  return yield* Effect.transposeOption(
    Option.map(viewer, ({ run }) => {
      return run(({ executable, version }) => {
        return Effect.succeed({
          executable,
          version,
        });
      });
    }),
  );
});
