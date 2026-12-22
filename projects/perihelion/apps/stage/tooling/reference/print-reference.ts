import { NodeServices } from '@effect/platform-node';
import { commandReferences } from '@microeinhundert/kit-foundation/command-reference';
import { printJson } from '@microeinhundert/kit-foundation/json-printer';
import { Array, Effect } from 'effect';

import { remoteCommand } from '#src/app/cli/remote-command.ts';

/**
 * Every command of `unreal:remote`, read from its `effect/cli` tree, with the global flags each of them takes. Help
 * runs no command, so no stage is asked for anything.
 */
const remoteReference = Effect.gen(function* () {
  const commands = yield* commandReferences(remoteCommand);
  const root = yield* Effect.fromOption(Array.head(commands));

  return {
    commands,
    globalFlags: root.globalFlags,
  };
});

/**
 * Prints the reference the docs generate their page of `unreal:remote` from, as JSON on standard output: their
 * generator runs `node tooling/reference/print-reference.ts` in this workspace and decodes what it prints.
 */
printJson(remoteReference, NodeServices.layer);
