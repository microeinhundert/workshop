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
 * The files of a forge that supports `whoami` only.
 */
const WHOAMI_FORGE = {
  'capabilities.json': {
    output: {
      operations: ['capabilities', 'whoami'],
    },
    protocol: 1,
  },
  'whoami.json': {
    output: {
      account_id: 'dev-1',
      name: 'Dev',
    },
    protocol: 1,
  },
};

layer(NodeServices.layer)('External forge', (it) => {
  it.effect('answers an operation its capabilities list, and fails one they do not list without running it', () => {
    return Effect.gen(function* () {
      const fixture = yield* fixtureExecutable(FORGE_SCRIPT, WHOAMI_FORGE);

      const context = yield* Layer.build(externalForge(fixture));
      const forge = Context.get(context, Forge);

      const account = yield* forge.whoami({});

      const unlisted = yield* Effect.flip(forge.repoGet({}));

      const calls = yield* fixtureRecord(fixture, 'calls');

      assert.deepStrictEqual([account.name, unlisted._tag, String.split(String.trim(calls), '\n')], ['Dev', 'ExternalUnsupported', ['capabilities', 'whoami']]);
    });
  });
});
