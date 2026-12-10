import { assert, describe, it } from '@effect/vitest';

import { internalMentions } from '#src/shared/model/internal-names.ts';

/**
 * The workspace names of a monorepo other than the published package a docs site is about.
 */
const INTERNAL = ['@microeinhundert/effect-kit', '@microeinhundert/kit-docs'];

describe('the internal names a page gives', () => {
  it('are the monorepo packages other than the published one, as the page writes them', () => {
    const text = "Import `runProcess` from `@microeinhundert/effect-kit`, or from '@microeinhundert/effect-kit/testing'.";

    assert.deepStrictEqual(internalMentions(text, INTERNAL), ['the internal package @microeinhundert/effect-kit']);
  });

  it('leave out the published package, its subpaths and a longer name that only starts like an internal one', () => {
    const text = 'Install @microeinhundert/docs, import @microeinhundert/docs/testing, or @microeinhundert/effect-kit-extras.';

    assert.deepStrictEqual(internalMentions(text, INTERNAL), []);
  });

  it('are the paths into the monorepo, each folder once', () => {
    const text = 'See projects/some-kit/packages/some-kit/docs and ./packages/effect-kit/src; run it from apps/docs.\nprojects/other-kit again.';

    assert.deepStrictEqual(internalMentions(text, []), ['the monorepo path projects/', 'the monorepo path packages/', 'the monorepo path apps/']);
  });

  it('leave out a plain repository whose folders only end like the monorepo ones', () => {
    const text = 'Keep docs/ and src/ and my-packages/x; a mobile-apps/list; ~/.claude/projects/shop/session.jsonl and /var/apps/web; the web apps are fine, and so is a folder called apps.';

    assert.deepStrictEqual(internalMentions(text, INTERNAL), []);
  });
});
