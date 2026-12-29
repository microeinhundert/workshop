import { NodeRuntime, NodeServices } from '@effect/platform-node';
import { AnswerRecord, failClosedTeardown, failWithoutAnswer } from '@microeinhundert/effect-kit';
import { Effect, Layer } from 'effect';
import { Command } from 'effect/cli';
import { FetchHttpClient } from 'effect/http';

import { webLinksCommand } from '#src/app/cli/web-links-command.ts';

/**
 * The root's `npm run links:web`, which the weekly audit runs. It exits with 0 where no page is gone, with 1 where one
 * is, and with 2 where it could not look, on a misused command line and after a help text. It runs on Node's own type
 * stripping, with no build step.
 */
Command.run(webLinksCommand, {
  version: '0.0.0',
}).pipe(
  failWithoutAnswer,
  Effect.provide(Layer.mergeAll(AnswerRecord.layer, FetchHttpClient.layer).pipe(Layer.provideMerge(NodeServices.layer))),
  NodeRuntime.runMain({
    teardown: failClosedTeardown,
  }),
);
