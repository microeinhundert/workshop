import { assert, describe, it } from '@effect/vitest';

import { internalMentions } from '#src/shared/model/internal-names.ts';

/**
 * The workspace names of a monorepo other than the published package a docs site is about.
 */
const INTERNAL = ['@microeinhundert/effect-kit', '@microeinhundert/kit-docs'];

/**
 * The folders of the monorepo's workspaces.
 */
const FOLDERS = ['apps/docs', 'packages/effect-kit', 'projects/some-kit/packages/some-kit'];

describe('the internal names a page gives', () => {
  it('are the monorepo packages other than the published one, as the page writes them', () => {
    const text = "Import `runProcess` from `@microeinhundert/effect-kit`, or from '@microeinhundert/effect-kit/testing'.";

    assert.deepStrictEqual(internalMentions(text, INTERNAL, FOLDERS), ['the internal package @microeinhundert/effect-kit']);
  });

  it('leave out the published package, its subpaths and a longer name that only starts like an internal one', () => {
    const text = 'Install @microeinhundert/docs, import @microeinhundert/docs/testing, or @microeinhundert/effect-kit-extras.';

    assert.deepStrictEqual(internalMentions(text, INTERNAL, FOLDERS), []);
  });

  it('are the paths into the monorepo, each folder once', () => {
    const text = 'See projects/some-kit/packages/some-kit/docs and ./packages/effect-kit/src; run it from apps/docs.\nprojects/other-kit again.';

    assert.deepStrictEqual(internalMentions(text, [], FOLDERS), ['the monorepo path projects/', 'the monorepo path packages/', 'the monorepo path apps/']);
  });

  it('leave out a plain repository whose folders only end like the monorepo ones', () => {
    const text = 'Keep docs/ and src/ and my-packages/x; a mobile-apps/list; ~/.claude/projects/shop/session.jsonl and /var/apps/web; the web apps are fine, and so is a folder called apps.';

    assert.deepStrictEqual(internalMentions(text, INTERNAL, FOLDERS), []);
  });

  it('leave out an example path that no workspace of the repository has, though it starts in a monorepo folder', () => {
    const text = 'Put the shared code in packages/ui, the app in projects/billing/apps/web and the tools in apps/admin/src.';

    assert.deepStrictEqual(internalMentions(text, INTERNAL, FOLDERS), []);
  });

  it('name a path that leads to, is or lies below a workspace folder, and read a path to its end', () => {
    assert.deepStrictEqual(internalMentions('Open projects/some-kit, then read packages/effect-kit/src/index.ts.', [], FOLDERS), ['the monorepo path projects/', 'the monorepo path packages/']);
    assert.deepStrictEqual(internalMentions('It lives in apps/docs.', [], FOLDERS), ['the monorepo path apps/']);
  });
});
