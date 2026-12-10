#!/usr/bin/env node
import { NodeRuntime, NodeServices } from '@effect/platform-node';
import { failClosedTeardown } from '@microeinhundert/effect-kit';
import { Effect, Layer } from 'effect';
import { Command } from 'effect/cli';

import { agentKitCommand } from '#src/app/cli/agent-kit-command.ts';
import { GitHub } from '#src/shared/api/github.ts';

/**
 * `agent-kit owner-approval|merge-gate --pr <number> --repository <owner/name>`: exit code 0 passes, 1 refuses with a
 * report on standard output that names every reason, 2 means GitHub could not be read or the command line was misused
 * (`failClosedTeardown`: a usage error, a missing subcommand or a defect never reads as a refusal or as a pass). GitHub
 * is read through `gh api`, with the token of `GH_TOKEN` or `GITHUB_TOKEN`. It runs on Node's own type stripping, with
 * no build step.
 */
Command.run(agentKitCommand, {
  version: '0.0.0',
}).pipe(
  Effect.provide(GitHub.layerNoDeps.pipe(Layer.provideMerge(NodeServices.layer))),
  NodeRuntime.runMain({
    teardown: failClosedTeardown,
  }),
);
