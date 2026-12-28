import { PROCESS_GRACE, runBoundedProcess } from '@microeinhundert/effect-kit';
import { Context, Duration, Effect, Function, Layer, Option, Schema, String } from 'effect';
import { ChildProcess, ChildProcessSpawner } from 'effect/process';

import { wordsOfPath } from '#src/shared/lib/words-of-path.ts';
import { ManifestBroken, ManifestUnread } from '#src/shared/model/manifest-failures.ts';

/**
 * The Mac's own program for property lists, which reads each of the forms an app may be packaged with.
 */
const PLUTIL = '/usr/bin/plutil';

/**
 * How long reading may take: the file has a few kilobytes.
 */
const READING_DEADLINE = Duration.minutes(1);

/**
 * What an app of macOS says of itself, none for what it leaves out.
 */
export interface AppFacts {
  readonly identifier: Option.Option<string>;
  /**
   * The oldest system the app runs on, such as `13.0`. A Mac with an older one does not open it.
   */
  readonly minimumSystem: Option.Option<string>;
  readonly version: Option.Option<string>;
}

/**
 * What an app of macOS says of itself.
 */
interface AppManifestPort {
  /**
   * Reads what an app says of itself, by the path of the app. It fails where the app says nothing readable, and where
   * it could not be read.
   */
  readonly read: (app: string) => Effect.Effect<AppFacts, ManifestBroken | ManifestUnread>;
}

/**
 * Reads the keys of an app's `Info.plist` out of its JSON.
 */
const decodeKeys = Schema.decodeEffect(
  Schema.fromJsonString(
    Schema.Struct({
      CFBundleIdentifier: Schema.OptionFromOptionalKey(Schema.String),
      CFBundleShortVersionString: Schema.OptionFromOptionalKey(Schema.String),
      LSMinimumSystemVersion: Schema.OptionFromOptionalKey(Schema.String),
    }),
  ),
);

/**
 * Has the Mac turn the `Info.plist` of an app into JSON. Its program says on its output, in the place of the JSON, why
 * it cannot.
 */
const printManifest = Effect.fnUntraced(function* (app: string) {
  const file = `${app}/Contents/Info.plist`;

  const plutil = ChildProcess.make(PLUTIL, ['-convert', 'json', '-o', '-', file], {
    forceKillAfter: PROCESS_GRACE,
    stdin: 'ignore',
  });

  const { exitCode, stderr, stdout } = yield* runBoundedProcess(plutil, READING_DEADLINE).pipe(
    Effect.mapError((error) => {
      return ManifestUnread.make({
        cause: error,
        message: `${PLUTIL} ${error.message}`,
      });
    }),
  );

  if (exitCode !== 0) {
    const words = Option.getOrElse(wordsOfPath(file, String.concat(stdout, stderr)), Function.constant('it does not say why'));

    return yield* ManifestBroken.make({
      cause: undefined,
      message: `${PLUTIL} cannot read its Info.plist: ${words}`,
    });
  }

  return stdout;
});

/**
 * Reads what an app says of itself.
 */
const readManifest = Effect.fn('AppManifest.readManifest')(function* (app: string) {
  const printed = yield* printManifest(app);

  const { CFBundleIdentifier, CFBundleShortVersionString, LSMinimumSystemVersion } = yield* Effect.mapError(decodeKeys(printed), (error) => {
    return ManifestBroken.make({
      cause: error,
      message: 'its Info.plist does not say in words what it is',
    });
  });

  const facts: AppFacts = {
    identifier: CFBundleIdentifier,
    minimumSystem: LSMinimumSystemVersion,
    version: CFBundleShortVersionString,
  };

  return facts;
});

/**
 * What an app of macOS says of itself, which only a Mac can read whatever form it has.
 */
export class AppManifest extends Context.Service<AppManifest, AppManifestPort>()('@microeinhundert/updates/shared/api/app-manifest/AppManifest') {
  static readonly layerNoDeps = Layer.effect(
    this,
    Effect.map(ChildProcessSpawner.ChildProcessSpawner, (spawner) => {
      return this.of({
        read: (app) => {
          return Effect.provideService(readManifest(app), ChildProcessSpawner.ChildProcessSpawner, spawner);
        },
      });
    }),
  );
}
