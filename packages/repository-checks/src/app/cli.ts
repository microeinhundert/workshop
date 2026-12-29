#!/usr/bin/env node
import { runMain } from '@effect/platform-node/NodeRuntime';
import { layer } from '@effect/platform-node/NodeServices';
import { AnswerRecord, failClosedTeardown, failWithoutAnswer } from '@microeinhundert/effect-kit';
import { Effect, Layer } from 'effect';
import { Command } from 'effect/cli';

import { commitSubjectCommand } from '#src/app/cli/commit-subject-command.ts';

/**
 * `commit-subject` on Node's standard input. The commit hook runs it on every commit, so it loads two
 * modules of `@effect/platform-node` and not its barrel, which takes as long to load as all the rest,
 * and runs on Node's own type stripping with no build step. It ends with 0 for a right subject, 65
 * for a refused one (the code `SubjectRefused` names) and 2 for everything else, a run that only
 * printed `--help` included, so a check that could not run reads neither as a pass nor as a refusal.
 */
Command.run(commitSubjectCommand, {
  version: '0.0.0',
}).pipe(
  failWithoutAnswer,
  Effect.provide(Layer.merge(layer, AnswerRecord.layer)),
  runMain({
    teardown: failClosedTeardown,
  }),
);
