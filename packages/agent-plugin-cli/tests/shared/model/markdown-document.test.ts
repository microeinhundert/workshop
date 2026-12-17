import { assert, describe, it } from '@effect/vitest';

import { markdownDocument } from '#src/shared/model/markdown-document.ts';

/**
 * A document whose fenced blocks and code spans hold headings and links that must not count.
 */
const FENCED = '# Real\n```md\n# Fake\n[first](fake.md)\n```\n~~~~\n[second](fake2.md)\n~~~~~\nUse `[third](fake3.md)` here, [fourth](real.md).\n';

describe('markdownDocument', () => {
  it('reads headings as GitHub anchors, numbering repeats', () => {
    const document = markdownDocument('doc.md', '# Saved work!\n## Saved work!\n### Ünï Cödé ###\n#NotAHeading\n## Saved work!\n');

    assert.strictEqual(document.file, 'doc.md');
    assert.deepStrictEqual(document.anchors, ['saved-work', 'saved-work-1', 'ünï-cödé', 'saved-work-2']);
  });

  it('reads inline links', () => {
    const document = markdownDocument('doc.md', 'See [one](other.md#x) and [two](../third.md).\n[empty]()\n');

    assert.deepStrictEqual(document.links, ['other.md#x', '../third.md']);
  });

  it('ignores fenced blocks of both kinds and inline code', () => {
    const document = markdownDocument('doc.md', FENCED);

    assert.deepStrictEqual(document.anchors, ['real']);
    assert.deepStrictEqual(document.links, ['real.md']);
  });
});
