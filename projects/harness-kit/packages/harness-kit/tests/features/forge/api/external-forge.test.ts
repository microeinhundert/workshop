import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { unindent } from '@microeinhundert/effect-kit';
import { Context, Effect, Layer, String } from 'effect';

import { externalForge } from '#src/features/forge/api/external-forge.ts';
import { Forge } from '#src/features/forge/model/forge.ts';
import { fixtureExecutable, fixtureRecord } from '#tests/helpers/fixture-executables.ts';

/**
 * A forge executable that logs each operation it runs to the file `calls` of its folder and answers from the file
 * `<operation>.json` there.
 */
const FORGE_SCRIPT = unindent`
  cat > /dev/null
  dir="$(dirname "$0")"
  echo "$1" >> "$dir/calls"
  cat "$dir/$1.json"
`;

/**
 * The files of a forge that supports `classify_command` only.
 */
const CLASSIFYING_FORGE = {
  'capabilities.json': {
    output: {
      operations: ['capabilities', 'classify_command'],
    },
    protocol: 1,
  },
  'classify_command.json': {
    output: {
      kind: 'merge',
    },
    protocol: 1,
  },
};

layer(NodeServices.layer)('External forge', (it) => {
  it.effect('answers an operation its capabilities list, and fails one they do not list without running it', () => {
    return Effect.gen(function* () {
      const fixture = yield* fixtureExecutable(FORGE_SCRIPT, CLASSIFYING_FORGE);

      const context = yield* Layer.build(externalForge(fixture));
      const forge = Context.get(context, Forge);

      const classified = yield* forge.classifyCommand({
        argv: ['tool', 'merge', '12'],
      });

      const unlisted = yield* Effect.flip(forge.repoGet({}));

      const calls = yield* fixtureRecord(fixture, 'calls');

      assert.deepStrictEqual([classified.kind, unlisted._tag, String.split(String.trim(calls), '\n')], ['merge', 'ExternalUnsupported', ['capabilities', 'classify_command']]);
    });
  });
});
