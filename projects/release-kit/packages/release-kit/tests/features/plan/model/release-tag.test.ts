import { assert, describe, it } from '@effect/vitest';
import { Option } from 'effect';

import type { Target } from '#src/features/config/model/release-config.ts';
import { releaseTag, releaseTagPattern, tagVersion } from '#src/features/plan/model/release-tag.ts';

/**
 * A target, the tag of its release 1.3.0 and the pattern of all its release tags.
 */
interface TemplateCase {
  readonly pattern: string;
  readonly tag: string;
  readonly target: Target;
}

/**
 * A tag read against a target's template, and the version it names, if any.
 */
interface ReadCase {
  readonly tag: string;
  readonly version: Option.Option<string>;
}

/**
 * `@acme/widgets` as an npm target tagged `v{version}-widgets`.
 */
const SUFFIXED: Target = {
  kind: 'npm',
  tag: 'v{version}-widgets',
  workspace: '@acme/widgets',
};

describe('Release tags', () => {
  it.each<TemplateCase>([
    {
      pattern: 'widgets@*',
      tag: 'widgets@1.3.0',
      target: {
        kind: 'npm',
        tag: 'widgets@{version}',
        workspace: '@acme/widgets',
      },
    },
    {
      pattern: 'v*',
      tag: 'v1.3.0',
      target: {
        kind: 'pages',
        outputDirectory: 'dist',
        tag: 'v{version}',
        workspace: '@acme/docs',
      },
    },
    {
      pattern: '@acme/widgets@*',
      tag: '@acme/widgets@1.3.0',
      target: {
        kind: 'npm',
        workspace: '@acme/widgets',
      },
    },
    {
      pattern: 'v*-widgets',
      tag: 'v1.3.0-widgets',
      target: SUFFIXED,
    },
  ])('tags release 1.3.0 $tag, matches every release tag with $pattern and reads 1.3.0 back from its tag', ({ pattern, tag, target }) => {
    assert.strictEqual(releaseTag(target, '1.3.0'), tag);
    assert.strictEqual(releaseTagPattern(target), pattern);
    assert.deepStrictEqual(tagVersion(target, tag), Option.some('1.3.0'));
  });

  it.each<ReadCase>([
    {
      tag: 'v-widgets',
      version: Option.none(),
    },
    {
      tag: 'gadgets@1.3.0',
      version: Option.none(),
    },
    {
      tag: 'v1.3.0-gadgets',
      version: Option.none(),
    },
  ])('reads no version from the tag $tag, which the template does not make', ({ tag, version }) => {
    assert.deepStrictEqual(tagVersion(SUFFIXED, tag), version);
  });
});
