import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { assertTrue } from '@effect/vitest/utils';
import { Array, Effect, FileSystem, Option, Path, PlatformError, Record, Schema } from 'effect';
import { Yaml } from 'effect/encoding';

import { shippedWorkflow, WORKFLOW_COPY, workflowCopy, writeWorkflowCopy } from '#src/shared/api/shipped-workflow.ts';

/**
 * The reusable workflow, as far as this test reads it: each job's limit, and its steps
 * with the command each runs, the condition it runs under and the environment it passes.
 */
const WorkflowSchema = Schema.Struct({
  jobs: Schema.Record(
    Schema.String,
    Schema.Struct({
      steps: Schema.Array(
        Schema.Struct({
          env: Schema.Record(Schema.String, Schema.Unknown).pipe(Schema.optionalKey),
          if: Schema.String.pipe(Schema.optionalKey),
          run: Schema.String.pipe(Schema.optionalKey),
        }),
      ),
      'timeout-minutes': Schema.Union([Schema.Finite, Schema.String]),
    }),
  ),
});

/**
 * Decodes the parsed workflow.
 */
const decodeWorkflow = Schema.decodeUnknownEffect(WorkflowSchema);

/**
 * The keys of the jobs with a step that passes the given input in its environment.
 */
const jobsReading = (workflow: typeof WorkflowSchema.Type, input: string) => {
  return Record.keys(
    Record.filter(workflow.jobs, (job) => {
      return Array.some(job.steps, (step) => {
        return Array.some(Record.values(step.env ?? {}), (value) => {
          return value === `\${{ inputs.${input} }}`;
        });
      });
    }),
  );
};

layer(NodeServices.layer)('The shipped workflow', (it) => {
  it.effect('runs the `setup` input in every job that installs and the `build-setup` input in the jobs that build alone', () => {
    return Effect.gen(function* () {
      const text = yield* shippedWorkflow();
      const parsed = yield* Effect.fromResult(Yaml.parse(text));
      const workflow = yield* decodeWorkflow(parsed);

      assert.deepStrictEqual(jobsReading(workflow, 'build-setup'), ['build', 'files']);
      assert.deepStrictEqual(jobsReading(workflow, 'setup'), ['plan', 'release-pr', 'build', 'files', 'publish', 'release', 'deploy', 'pages']);
    });
  });

  it.effect('limits each job that builds by the `build-timeout` input and tells release-kit when it ends, before any step that takes time', () => {
    return Effect.gen(function* () {
      const text = yield* shippedWorkflow();
      const parsed = yield* Effect.fromResult(Yaml.parse(text));
      const workflow = yield* decodeWorkflow(parsed);
      const build = yield* Effect.fromOption(Record.get(workflow.jobs, 'build'));
      const files = yield* Effect.fromOption(Record.get(workflow.jobs, 'files'));
      const first = yield* Effect.fromOption(Array.head(build.steps));

      assert.deepStrictEqual([build['timeout-minutes'], files['timeout-minutes']], [`\${{ inputs.build-timeout }}`, `\${{ inputs.build-timeout }}`]);
      assert.deepStrictEqual(jobsReading(workflow, 'build-timeout'), ['build', 'files']);
      assert.strictEqual(first.run, `echo "RELEASE_KIT_BUILD_ENDS=$(($(date +%s) + \${BUILD_TIMEOUT%.*} * 60))" >> "$GITHUB_ENV"`);
      assert.deepStrictEqual(Array.get(files.steps, 1), Option.some(first));
    });
  });

  it.effect('refuses a Windows runner in the first step of a files job, before any step written for bash', () => {
    return Effect.gen(function* () {
      const text = yield* shippedWorkflow();
      const parsed = yield* Effect.fromResult(Yaml.parse(text));
      const workflow = yield* decodeWorkflow(parsed);
      const files = yield* Effect.fromOption(Record.get(workflow.jobs, 'files'));
      const first = yield* Effect.fromOption(Array.head(files.steps));

      assert.strictEqual(first.if, "runner.os == 'Windows'");
      assert.match(first.run ?? '', /^echo "::error [^"$`]*"\nexit 1\n$/u);
    });
  });

  it.effect('keeps why the installed package does not lead to its file in the failure', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;

      const refused = new PlatformError.BadArgument({
        description: 'no file of this system',
        method: 'fromFileUrl',
        module: 'Path',
      });

      const failure = yield* shippedWorkflow().pipe(
        Effect.provideService(
          Path.Path,
          Path.Path.of({
            ...path,
            fromFileUrl: () => {
              return Effect.fail(refused);
            },
          }),
        ),
        Effect.flip,
      );

      assert.strictEqual(failure.cause, refused);
      assert.strictEqual(failure.message, 'release-kit cannot find the workflow it ships: Path.fromFileUrl: no file of this system');
    });
  });

  it.effect("keeps why the repository's copy cannot be read or written in the failure", () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* fileSystem.makeTempDirectoryScoped();

      // A folder where the copy belongs: there is something to read, and neither a read nor a write of it succeeds.
      yield* fileSystem.makeDirectory(path.join(root, WORKFLOW_COPY), {
        recursive: true,
      });

      const unread = yield* Effect.flip(workflowCopy(root));
      const unwritten = yield* Effect.flip(writeWorkflowCopy(root, 'jobs: {}\n'));

      assertTrue(PlatformError.isPlatformError(unread.cause));
      assertTrue(PlatformError.isPlatformError(unwritten.cause));
      assert.include(unread.message, unread.cause.message);
      assert.include(unwritten.message, unwritten.cause.message);
    });
  });
});
