import { temporaryDirectory } from '@microeinhundert/test-kit';
import { Config, Effect, FileSystem, Path, Schema, Struct } from 'effect';

import { type PlatformAnswers, standInGitHub } from '#tests/helpers/stand-in-github.ts';

/**
 * What the stand-in for the `npm` command prints for a command line, and the code it exits with, 0 where left out.
 */
const NpmAnswerSchema = Schema.Struct({
  exitCode: Schema.optionalKey(Schema.Int),
  stderr: Schema.optionalKey(Schema.String),
  stdout: Schema.optionalKey(Schema.String),
});

/**
 * An answer of the stand-in for the `npm` command.
 */
export type NpmAnswer = typeof NpmAnswerSchema.Type;

/**
 * Those answers by the command line they are for, without the word `npm`.
 */
const NpmAnswersSchema = Schema.Record(Schema.String, NpmAnswerSchema);

/**
 * The answers of an example for the `npm` command.
 */
export type NpmAnswers = typeof NpmAnswersSchema.Type;

/**
 * Encodes the answers for the command, which reads them from its environment.
 */
const encodeNpmAnswers = Schema.encodeEffect(Schema.fromJsonString(NpmAnswersSchema));

/**
 * An npm that is new enough for release-kit.
 */
const FITTING_NPM = {
  '--version': {
    stdout: '11.21.0\n',
  },
} as const satisfies NpmAnswers;

/**
 * A folder with the stand-in for the `npm` command.
 */
const npmFolder = Effect.gen(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const script = path.join(import.meta.dirname, '..', 'fixtures', 'spawned', 'npm.mjs');

  const folder = yield* temporaryDirectory({
    npm: `#!/bin/sh\nexec node '${script}' "$@"\n`,
  });

  yield* fileSystem.chmod(path.join(folder, 'npm'), 0o755);

  return folder;
});

/**
 * Stand-ins for GitHub and npm, for as long as the scope lasts: the environment in which release-kit
 * finds them, and what was written to GitHub. No command run in that environment reaches GitHub or npm.
 */
export const standInPlatforms = Effect.fnUntraced(function* (answers: PlatformAnswers, npm: NpmAnswers) {
  const searched = yield* Config.String('PATH');
  const { origin, registry, writes } = yield* standInGitHub(answers);
  const folder = yield* npmFolder;
  const npmAnswers = yield* encodeNpmAnswers(Struct.assign(FITTING_NPM, npm));

  return {
    environment: {
      GITHUB_API_URL: origin,
      GITHUB_REPOSITORY: 'acme/widgets',
      GITHUB_TOKEN: 'stand-in',
      npm_config_registry: registry,
      PATH: `${folder}:${searched}`,
      STAND_IN_NPM: npmAnswers,
    },
    writes,
  };
});
