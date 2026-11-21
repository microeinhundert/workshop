import { NodeRuntime, NodeStdio } from '@effect/platform-node';
import { Effect } from 'effect';

import { failClosedTeardown } from '#src/fail-closed-teardown.ts';
import { guardVerifierCommand } from '#src/verifier-command-guard.ts';

NodeRuntime.runMain(Effect.provide(guardVerifierCommand, NodeStdio.layer), { teardown: failClosedTeardown });
