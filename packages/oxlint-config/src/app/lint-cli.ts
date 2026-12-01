#!/usr/bin/env node
import { NodeRuntime, NodeServices } from '@effect/platform-node';
import { Effect, Stdio } from 'effect';

import { runPackageLint } from '../shared/lib/package-lint.ts';

/**
 * `studio-lint [oxlint arguments]`, every package's `lint` script: lints the package in the working directory and
 * prints one line when it passes, the same in every package.
 */
const program = Effect.gen(function* () {
  const stdio = yield* Stdio.Stdio;
  const args = yield* stdio.args;

  yield* runPackageLint(args);
});

program.pipe(Effect.provide(NodeServices.layer), NodeRuntime.runMain());
