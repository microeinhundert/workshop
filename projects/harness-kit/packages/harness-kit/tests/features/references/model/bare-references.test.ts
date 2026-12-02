import { assert, describe, it } from '@effect/vitest';
import { unindent } from '@microeinhundert/effect-kit';

import { bareReferences, type ReferenceScan } from '#src/features/references/model/bare-references.ts';
import { ReferenceKindSchema } from '#src/features/references/model/references-options.ts';
import { RegExpTextSchema } from '#src/shared/model/regexp-text.ts';

/**
 * The scan of a repository whose tracker projects are `RS`, `HAP` and `HAPI`.
 */
const SCAN: ReferenceScan = {
  keyPattern: RegExpTextSchema.make('[A-Z][A-Z0-9]*-[0-9]+'),
  keyPrefixes: ['RS', 'HAP', 'HAPI'],
  kinds: ReferenceKindSchema.literals,
};

/**
 * The bare references of a reply under the test scan.
 */
const bare = (reply: string) => {
  return bareReferences(reply, SCAN);
};

describe('bareReferences', () => {
  it('passes a Markdown link whose text holds the reference, and a title followed by a bare tracker, pull request or issue URL', () => {
    assert.deepStrictEqual(
      [
        bare('Fixed in [RS-1831](https://tracker.example/browse/RS-1831) and [#32](https://github.com/team/app/pull/32).'),
        bare('RS-1831 Fix the login https://tracker.example/browse/RS-1831'),
        bare('#32 Fix the login https://github.com/team/app/pull/32'),
        bare('#40 Broken export https://github.com/team/app/issues/40'),
      ],
      [[], [], [], []],
    );
  });

  it('skips fenced code, inline code and a branch name written without inline code', () => {
    const reply = unindent`
      Run this:

      ~~~
      git log RS-1836 #32
      ~~~

      \`\`\`sh
      echo HAP-7
      \`\`\`

      The branch is \`feature/RS-12-login\`, also known as feature/RS-12-login.
    `;

    assert.deepStrictEqual(bare(reply), []);
  });

  it('leaves a key-shaped word whose prefix is no tracker project (UTF-8), a hex colour, an HTML entity and a URL fragment alone', () => {
    assert.deepStrictEqual(bare('Save it as UTF-8, colour #1e90ff, quote &#39;, see https://docs.example/page#12 and page#12.'), []);
  });

  it('passes a bare mention after the same reference was linked, and a blockquote', () => {
    const reply = unindent`
      [RS-1831](https://tracker.example/browse/RS-1831) is done; RS-1831 needed one more commit.

      > The reviewer wrote: see #32 and HAP-7.
    `;

    assert.deepStrictEqual(bare(reply), []);
  });

  it('passes a cross-repository reference with its URL, a PR number with its URL, and a sprint name', () => {
    assert.deepStrictEqual(bare('team/gitops#12 (https://github.com/team/gitops/pull/12), PR 7 at https://github.com/team/app/pull/7, in sprint RS-26-3.'), []);
  });

  it('blocks a bare #32 and a bare RS-1836', () => {
    assert.deepStrictEqual(bare('Merged #32 for RS-1836.'), ['#32', 'RS-1836']);
  });

  it('blocks a key beside a sprint name, and a key before a hyphenated word', () => {
    assert.deepStrictEqual(bare('HAP-14221, RS-1836-adjacent work lands in RS-26-3; RS-1836 too.'), ['HAP-14221', 'RS-1836']);
  });

  it('reads a URL to another number as no link (#33)', () => {
    assert.deepStrictEqual(bare('See #33 at https://github.com/team/app/pull/3 and #3.'), ['#33']);
  });

  it('names each reference once, in the order they appear', () => {
    assert.deepStrictEqual(bare('HAPI-7, HAP-13398, #5 and again HAPI-7 and #5.'), ['HAPI-7', 'HAP-13398', '#5']);
  });

  it('blocks a bare team/gitops#12, and one linked to another repository', () => {
    assert.deepStrictEqual([bare('Deployed with team/gitops#12.'), bare('Deployed with team/gitops#12 https://github.com/team/app/pull/12.')], [['team/gitops#12'], ['team/gitops#12']]);
  });

  it('blocks PR 12, PR 13 and pull request 14 written without #', () => {
    assert.deepStrictEqual(bare('PR 12, PR 13 and pull request 14 are open.'), ['PR 12', 'PR 13', 'pull request 14']);
  });

  it('without tracker projects, numbers still block and keys are left alone', () => {
    const scan: ReferenceScan = {
      ...SCAN,
      keyPrefixes: [],
    };

    assert.deepStrictEqual(bareReferences('RS-1836 and #32.', scan), ['#32']);
  });

  it('looks only for the configured kinds', () => {
    const scan: ReferenceScan = {
      ...SCAN,
      kinds: ['tracker_key'],
    };

    assert.deepStrictEqual(bareReferences('RS-1836, #32, PR 4 and team/app#5.', scan), ['RS-1836']);
  });
});
