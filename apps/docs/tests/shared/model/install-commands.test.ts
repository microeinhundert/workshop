import { assert, describe, it } from '@effect/vitest';
import { unindent } from '@microeinhundert/effect-kit';

import { pinnedInstalls } from '#src/shared/model/install-commands.ts';

/**
 * The release the stamped text is written for.
 */
const RELEASE = {
  package: '@acme/widgets',
  version: '1.4.2',
};

describe('pinnedInstalls', () => {
  it('makes every install command of the package name its version, whatever it named, and leaves the rest of the line', () => {
    const text = unindent`
      npm install --save-dev @acme/widgets
      npm i @acme/widgets@1.3.0 @acme/gadgets
      pnpm add -D @acme/gadgets @acme/widgets@latest
      yarn add @acme/widgets@^1.4.0
      Run \`bun add @acme/widgets\` in the plugin folder.
      command: 'npm install --save-dev @acme/widgets',
    `;

    assert.strictEqual(
      pinnedInstalls(text, RELEASE),
      unindent`
        npm install --save-dev @acme/widgets@1.4.2
        npm i @acme/widgets@1.4.2 @acme/gadgets
        pnpm add -D @acme/gadgets @acme/widgets@1.4.2
        yarn add @acme/widgets@1.4.2
        Run \`bun add @acme/widgets@1.4.2\` in the plugin folder.
        command: 'npm install --save-dev @acme/widgets@1.4.2',
      `,
    );
  });

  it('leaves another package, a run with npx, a dependency and a specifier outside a command as they are', () => {
    const text = unindent`
      npm install @acme/widgets-cli
      npx @acme/widgets check
      "@acme/widgets": "^1.4.0"
      Its \`next\` channel is \`@acme/widgets@next\`.
      npm ci
    `;

    assert.strictEqual(pinnedInstalls(text, RELEASE), text);
  });
});
