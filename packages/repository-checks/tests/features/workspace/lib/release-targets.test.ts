import { assert, describe, it } from '@effect/vitest';
import { unindent } from '@microeinhundert/effect-kit';

import { targetWorkspaces } from '#src/features/workspace/lib/release-targets.ts';

describe('Release targets', () => {
  it('reads the workspace of every target, in either quote', () => {
    const config = unindent`
      export default defineConfig({
        targets: [
          { kind: 'npm', workspace: '@demo/first' },
          {
            kind: "pages",
            workspace: "@demo/second",
          },
        ],
      });
    `;

    assert.deepStrictEqual(targetWorkspaces(config), ['@demo/first', '@demo/second']);
  });

  it('reads none from a configuration without targets', () => {
    assert.deepStrictEqual(targetWorkspaces('export default {};'), []);
  });
});
