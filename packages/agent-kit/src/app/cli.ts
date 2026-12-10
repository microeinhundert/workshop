#!/usr/bin/env node
import { NodeRuntime, NodeServices } from '@effect/platform-node';
import { failClosedTeardown } from '@microeinhundert/effect-kit';
import { Effect, Layer } from 'effect';
import { Command } from 'effect/cli';

import { agentKitCommand } from '#src/app/cli/agent-kit-command.ts';
import { AnswerRecord } from '#src/shared/api/answer-record.ts';
import { GitHub } from '#src/shared/api/github.ts';

/**
 * `agent-kit owner-approval|merge-gate --pr <number> --repository <owner/name>`: exit code 0 passes (a printed `passed`
 * verdict and nothing else: `--help`, `--version` and `--completions` end with 2), 1 refuses with a report on standard
 * output that names every reason, 2 means GitHub could not be read or the command line was misused
 * (`failClosedTeardown`: a usage error, a missing subcommand or a defect never reads as a refusal or as a pass). GitHub
 * is read through `gh api`, with the token of `GH_TOKEN` or `GITHUB_TOKEN`. It runs on Node's own type stripping, with
 * no build step.
 */
Effect.gen(function* () {
  const answerRecord = yield* AnswerRecord;

  yield* Command.run(agentKitCommand, {
    version: '0.0.0',
  });

  yield* answerRecord.checkAnswered;
}).pipe(
  Effect.provide(Layer.mergeAll(GitHub.layerNoDeps, AnswerRecord.layer).pipe(Layer.provideMerge(NodeServices.layer))),
  NodeRuntime.runMain({
    teardown: failClosedTeardown,
  }),
);
