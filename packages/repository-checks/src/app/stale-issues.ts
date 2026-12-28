import { NodeRuntime, NodeServices } from '@effect/platform-node';
import { AnswerRecord, failClosedTeardown, failWithoutAnswer } from '@microeinhundert/effect-kit';
import { Effect, Layer } from 'effect';
import { Command } from 'effect/cli';

import { staleIssuesCommand } from '#src/app/cli/stale-issues-command.ts';

/**
 * The root's `npm run issues:stale`. It exits with 0 once it has read GitHub, whatever it found, and with 2 where it
 * could not, on a misused command line and after a help text. It runs on Node's own type stripping, with no build step.
 */
Command.run(staleIssuesCommand, {
  version: '0.0.0',
}).pipe(
  failWithoutAnswer,
  Effect.provide(AnswerRecord.layer.pipe(Layer.provideMerge(NodeServices.layer))),
  NodeRuntime.runMain({
    teardown: failClosedTeardown,
  }),
);
