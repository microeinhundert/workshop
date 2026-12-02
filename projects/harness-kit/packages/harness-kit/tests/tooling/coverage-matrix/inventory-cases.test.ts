import { assert, layer } from '@effect/vitest';
import { unindent } from '@microeinhundert/effect-kit';
import { Effect } from 'effect';
import { Digest } from 'effect/crypto';

import { fingerprintOf, inventoryEntries } from '#tooling/coverage-matrix/inventory-cases.ts';

/**
 * An inventory file with a title, a part heading and three entries: one with a nested list of edge cases, one whose
 * edge cases are the field's own text and one with no edge-case field.
 */
const INVENTORY = unindent`
  # Section: stand-in plugin

  ## A. Hooks

  ### guard-one.sh

  - **Event:** PreToolUse \`Bash\`.
  - **Edge cases covered** (\`tests/guard-one.test.sh\`):
    - **Names:**
      - Pass: \`feature/abc-1-x\`.
      - Block: \`main\`,
        and \`develop\` too.
    - A detached HEAD passes.
  - **Generic form:** \`git.protected_branches\`.

  ### guard-two.sh

  - **Edge cases covered:** all tools present prints nothing.
  - **Generic form:** none.

  ### guard-three.sh

  - **Behavior:** never blocks.
`;

layer(Digest.layerWebCrypto)('Inventory cases', (it) => {
  it('read every ### section as an entry and its leaf edge cases as paths of list items', () => {
    assert.deepStrictEqual(inventoryEntries('01-stand-in.md', INVENTORY), [
      {
        cases: ['**Names:** > Pass: `feature/abc-1-x`.', '**Names:** > Block: `main`, and `develop` too.', 'A detached HEAD passes.'],
        heading: 'guard-one.sh',
        inventory: '01-stand-in.md',
      },
      {
        cases: ['all tools present prints nothing.'],
        heading: 'guard-two.sh',
        inventory: '01-stand-in.md',
      },
      {
        cases: [],
        heading: 'guard-three.sh',
        inventory: '01-stand-in.md',
      },
    ]);
  });

  it.effect('fingerprint a text by the first 12 digits of the SHA-256 digest of its text with whitespace runs read as one space', () => {
    return Effect.gen(function* () {
      const digest = yield* fingerprintOf('abc');
      const spaced = yield* fingerprintOf('  A shared\n    branch   blocks. ');
      const plain = yield* fingerprintOf('A shared branch blocks.');

      assert.strictEqual(digest, 'ba7816bf8f01');
      assert.strictEqual(spaced, plain);
    });
  });
});
