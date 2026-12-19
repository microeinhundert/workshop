import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, Effect, Record, Schema } from 'effect';
import { Yaml } from 'effect/encoding';

import { shippedWorkflow } from '#src/shared/api/shipped-workflow.ts';

/**
 * The reusable workflow, as far as this test reads it: each job's steps and the environment each passes.
 */
const WorkflowSchema = Schema.Struct({
  jobs: Schema.Record(
    Schema.String,
    Schema.Struct({
      steps: Schema.Array(
        Schema.Struct({
          env: Schema.Record(Schema.String, Schema.Unknown).pipe(Schema.optionalKey),
        }),
      ),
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
  it.effect('runs the `setup` input in every job that installs and the `build-setup` input in the build job alone', () => {
    return Effect.gen(function* () {
      const text = yield* shippedWorkflow();
      const parsed = yield* Effect.fromResult(Yaml.parse(text));
      const workflow = yield* decodeWorkflow(parsed);

      assert.deepStrictEqual(jobsReading(workflow, 'build-setup'), ['build']);
      assert.deepStrictEqual(jobsReading(workflow, 'setup'), ['plan', 'release-pr', 'build', 'publish', 'release', 'deploy', 'pages']);
    });
  });
});
