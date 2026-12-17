#!/usr/bin/env node
import { NodeRuntime, NodeServices } from '@effect/platform-node';
import { AnswerRecord, failClosedTeardown, failWithoutAnswer } from '@microeinhundert/effect-kit';
import { Effect, Layer } from 'effect';
import { Command } from 'effect/cli';

import { browserTestsCommand } from '#src/app/cli/browser-tests-command.ts';

/**
 * `browser-tests check <url>`: exit code 0 passes (a run of the checks and nothing else: `--help`, `--version` and
 * `--completions` end with 2), any other code is Playwright's for a run that failed, and 2 is also a misused command
 * line (`failClosedTeardown`). It runs on Node's own type stripping, with no build step.
 */
Command.run(browserTestsCommand, {
  version: '0.0.0',
}).pipe(
  failWithoutAnswer,
  Effect.provide(AnswerRecord.layer.pipe(Layer.provideMerge(NodeServices.layer))),
  NodeRuntime.runMain({
    teardown: failClosedTeardown,
  }),
);
