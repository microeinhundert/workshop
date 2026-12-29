import { assert, describe, it } from '@effect/vitest';
import { unindent } from '@microeinhundert/effect-kit';

import { versionMentions } from '#tests/helpers/version-mention-text.ts';

/**
 * The release the docs under test describe.
 */
const COVERED = {
  package: '@acme/widgets',
  version: '1.4.2',
};

describe('versionMentions', () => {
  it('passes an install command and a dependency that name the covered version, a range that takes it, or a dist-tag', () => {
    const text = unindent`
      npm install -D @acme/widgets@1.4.2
      npx @acme/widgets@1.4 check
      npx @acme/widgets@1 check
      npx @acme/widgets@latest check
      "@acme/widgets": "^1.2.0"
      "@acme/widgets": "~1.4.0"
      "@acme/widgets": "*"
      npm install @acme/widgets-cli@0.1.0
    `;

    assert.deepStrictEqual(versionMentions(text, COVERED), []);
  });

  it('reports an install command, a dependency or a range that names another version', () => {
    const text = unindent`
      npm install -D @acme/widgets@1.3.0
      npx @acme/widgets@2 check
      "@acme/widgets": "^1.5.0"
      "@acme/widgets": "~1.3.9"
      "@acme/widgets": "0.9.0"
    `;

    assert.deepStrictEqual(versionMentions(text, COVERED), [
      '@acme/widgets@1.3.0 names a version other than the 1.4.2 the docs describe',
      '@acme/widgets@2 names a version other than the 1.4.2 the docs describe',
      '"@acme/widgets": "^1.5.0" names a version other than the 1.4.2 the docs describe',
      '"@acme/widgets": "~1.3.9" names a version other than the 1.4.2 the docs describe',
      '"@acme/widgets": "0.9.0" names a version other than the 1.4.2 the docs describe',
    ]);
  });

  it('reads a caret range below 1.0.0 as npm does, keeping the minor version', () => {
    const covered = {
      package: '@acme/widgets',
      version: '0.4.1',
    };

    assert.deepStrictEqual(versionMentions('"@acme/widgets": "^0.4.0"', covered), []);
    assert.deepStrictEqual(versionMentions('"@acme/widgets": "^0.3.0"', covered), ['"@acme/widgets": "^0.3.0" names a version other than the 0.4.1 the docs describe']);
  });
});
