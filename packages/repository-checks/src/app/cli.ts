#!/usr/bin/env node
import { runMain } from '@effect/platform-node/NodeRuntime';
import { layer } from '@effect/platform-node/NodeServices';
import { AnswerRecord, failClosedTeardown, failWithoutAnswer } from '@microeinhundert/effect-kit';
import { Effect, Layer } from 'effect';
import { Command } from 'effect/cli';

import { repositoryChecksCommand } from '#src/app/cli/repository-checks-command.ts';

/**
 * `repository-checks <command>`, on Node's own type stripping with no build step. The commit hook runs
 * it on every commit, so it loads two modules of `@effect/platform-node` and not its barrel, which takes
 * as long to load as all the rest. A command ends with 0 for its answer, with the code its own failure
 * names (`SubjectRefused`, `WebLinksGone`), and with 2 for everything else, a run that only printed
 * `--help` included, so that a check that could not run reads neither as a pass nor as a refusal.
 */
Command.run(repositoryChecksCommand, {
  version: '0.0.0',
}).pipe(
  failWithoutAnswer,
  Effect.provide(Layer.merge(layer, AnswerRecord.layer)),
  runMain({
    teardown: failClosedTeardown,
  }),
);
