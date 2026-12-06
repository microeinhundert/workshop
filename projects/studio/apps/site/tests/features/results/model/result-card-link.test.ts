import { assert, describe, it } from '@effect/vitest';

import { withSiteLinks } from '#src/features/results/model/result-card-link.ts';
import type { ResultCardImageSchema } from '#src/features/results/model/result-card.ts';
import { DraftIdSchema, RequestIdSchema } from '#src/shared/model/identifiers.ts';

/**
 * The origin the links must be on.
 */
const ORIGIN = 'https://studio.example';

/**
 * A finished image of a card with the given links.
 */
const imageWith = (links: Pick<typeof ResultCardImageSchema.Type, 'detailsUrl' | 'downloadUrl'>): typeof ResultCardImageSchema.Type => {
  return {
    ...links,
    draftId: DraftIdSchema.make('draft-1'),
    requestId: RequestIdSchema.make('request-1'),
    status: 'Ready',
  };
};

describe('Result card links', () => {
  it('keeps the links that are https URLs on the origin', () => {
    const image = imageWith({
      detailsUrl: `${ORIGIN}/results/draft-1/request-1`,
      downloadUrl: `${ORIGIN}/download/draft-1/request-1`,
    });

    assert.deepStrictEqual(withSiteLinks(ORIGIN, image), image);
  });

  it('drops a link on another origin and keeps the other', () => {
    const image = imageWith({
      detailsUrl: 'https://evil.example/results/draft-1/request-1',
      downloadUrl: `${ORIGIN}/download/draft-1/request-1`,
    });

    assert.deepStrictEqual(
      withSiteLinks(ORIGIN, image),
      imageWith({
        downloadUrl: `${ORIGIN}/download/draft-1/request-1`,
      }),
    );
  });

  it('drops a link that is not https, one that is no URL and one that looks like the origin', () => {
    const image = imageWith({
      detailsUrl: 'http://studio.example/results/draft-1/request-1',
      downloadUrl: 'https://studio.example.evil.example/download/draft-1/request-1',
    });

    assert.deepStrictEqual(withSiteLinks(ORIGIN, image), imageWith({}));
    assert.deepStrictEqual(
      withSiteLinks(
        ORIGIN,
        imageWith({
          detailsUrl: 'not a url',
        }),
      ),
      imageWith({}),
    );
  });
});
