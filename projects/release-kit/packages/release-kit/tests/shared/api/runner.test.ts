import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { temporaryDirectory } from '@microeinhundert/test-kit/shared/lib/temporary-files.ts';
import { ConfigProvider, Effect, FileSystem, Path } from 'effect';
import { TestConsole } from 'effect/testing';

import { Runner } from '#src/shared/api/runner.ts';

/**
 * Runs the given use of GitHub Actions' runner with the given environment.
 */
const withRunner = <Value, Failure>(env: { readonly [key: string]: string }, use: Effect.Effect<Value, Failure, Runner>) => {
  const provider = ConfigProvider.fromEnv({
    env,
  });

  return use.pipe(Effect.provideServiceEffect(Runner, Runner.make), Effect.provideService(ConfigProvider.ConfigProvider, provider));
};

// A test console per case, so each reads only what its own run printed.
layer(NodeServices.layer, {
  buildPerTest: true,
})('Runner', (it) => {
  it.effect('appends a multiline output to the file GITHUB_OUTPUT names and the summary to GITHUB_STEP_SUMMARY', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;

      const root = yield* temporaryDirectory({
        output: 'earlier=1\n',
        summary: '',
      });

      const outputFile = path.join(root, 'output');
      const summaryFile = path.join(root, 'summary');

      yield* withRunner(
        {
          GITHUB_OUTPUT: outputFile,
          GITHUB_STEP_SUMMARY: summaryFile,
        },
        Effect.gen(function* () {
          const runner = yield* Runner;

          yield* runner.output('plan', '{\n  "releases": []\n}');
          yield* runner.summary('## Release plan\n');
        }),
      );

      const output = yield* fileSystem.readFileString(outputFile);
      const summary = yield* fileSystem.readFileString(summaryFile);

      assert.strictEqual(output, 'earlier=1\nplan<<RELEASE_KIT_OUTPUT_END\n{\n  "releases": []\n}\nRELEASE_KIT_OUTPUT_END\n');
      assert.strictEqual(summary, '## Release plan\n');
    });
  });

  it.effect('writes nothing outside a job, where neither file is named', () => {
    return withRunner(
      {},
      Effect.gen(function* () {
        const runner = yield* Runner;

        yield* runner.output('plan', '{}');
        yield* runner.summary('## Release plan\n');
      }),
    );
  });

  it.effect('writes nothing where GITHUB_OUTPUT and GITHUB_STEP_SUMMARY are set but empty, as outside a job', () => {
    return withRunner(
      {
        GITHUB_OUTPUT: '',
        GITHUB_STEP_SUMMARY: '',
      },
      Effect.gen(function* () {
        const runner = yield* Runner;

        yield* runner.output('plan', '{}');
        yield* runner.summary('## Release plan\n');
      }),
    );
  });

  it.effect('writes a notice as a workflow command on standard error, its line breaks and percent signs escaped', () => {
    return Effect.gen(function* () {
      yield* withRunner(
        {},
        Effect.gen(function* () {
          const runner = yield* Runner;

          yield* runner.notice('100% of\nwidgets');
        }),
      );

      const errors = yield* TestConsole.errorLines;

      assert.deepStrictEqual(errors, ['::notice title=release-kit::100%25 of%0Awidgets']);
    });
  });

  it.effect('writes a warning as a workflow command on standard error, outside a job too', () => {
    return Effect.gen(function* () {
      yield* withRunner(
        {},
        Effect.gen(function* () {
          const runner = yield* Runner;

          yield* runner.warning('immutable releases are off');
        }),
      );

      const errors = yield* TestConsole.errorLines;

      assert.deepStrictEqual(errors, ['::warning title=release-kit::immutable releases are off']);
    });
  });

  it.effect('fails naming the file it could not write', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;
      const root = yield* temporaryDirectory();
      const missing = path.join(root, 'missing', 'output');

      const failure = yield* withRunner(
        {
          GITHUB_OUTPUT: missing,
        },
        Effect.gen(function* () {
          const runner = yield* Runner;

          yield* runner.output('plan', '{}');
        }),
      ).pipe(Effect.flip);

      assert.strictEqual(failure._tag, 'RunnerWriteFailed');
      assert.include(failure.message, missing);
    });
  });

  it.effect('writes an annotation to standard error as a workflow command in a GitHub Actions job', () => {
    return Effect.gen(function* () {
      yield* withRunner(
        {
          GITHUB_ACTIONS: 'true',
        },
        Effect.gen(function* () {
          const runner = yield* Runner;

          yield* runner.annotate({
            level: 'error',
            message: 'Grant the job `contents: write`.',
            title: 'release-kit: action needed',
          });
        }),
      );

      const lines = yield* TestConsole.errorLines;

      assert.deepStrictEqual(lines, ['::error title=release-kit%3A action needed::Grant the job `contents: write`.']);
    });
  });

  it.effect('writes no annotation outside a job, where the command line prints the failure itself', () => {
    return Effect.gen(function* () {
      yield* withRunner(
        {},
        Effect.gen(function* () {
          const runner = yield* Runner;

          yield* runner.annotate({
            level: 'error',
            message: 'Grant the job `contents: write`.',
            title: 'release-kit: action needed',
          });
        }),
      );

      const lines = yield* TestConsole.errorLines;

      assert.deepStrictEqual(lines, []);
    });
  });
});
