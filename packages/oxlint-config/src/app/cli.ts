#!/usr/bin/env node
import { NodeRuntime, NodeServices } from '@effect/platform-node';
import { Effect, Stdio } from 'effect';

import { runPackageLint } from '../shared/lib/package-lint.ts';

/**
 * `studio-lint [oxlint arguments]`, every package's `lint` script: lints the package in the working directory and
 * prints one line when it passes, the same in every package. It hands every argument to Oxlint as it is, so it reads
 * them raw rather than through an `effect/cli` `Command`, which rejects the flags it does not define (`npm run lint --
 * --fix`); for the same reason it prints its own failure line and its failure carries `Runtime.errorReported`, as
 * harness-kit's `CommandExited` does for a command that ends with its child's code.
 */
const program = Effect.gen(function* () {
  const stdio = yield* Stdio.Stdio;
  const args = yield* stdio.args;

  yield* runPackageLint(args);
});

program.pipe(Effect.provide(NodeServices.layer), NodeRuntime.runMain());
