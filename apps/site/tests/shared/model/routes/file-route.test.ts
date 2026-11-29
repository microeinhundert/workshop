import { assert, describe, it } from '@effect/vitest';
import { assertNone, assertSome } from '@effect/vitest/utils';
import { Schema } from 'effect';

import { DraftIdSchema, RequestIdSchema } from '#src/shared/model/identifiers.ts';
import { FileRoute } from '#src/shared/model/routes/file-route.ts';

describe('File route union', () => {
  it('prints a reference image path that parses back into the same params', () => {
    const route = FileRoute.ReferenceImage({
      params: {
        draftId: DraftIdSchema.make('draft'),
        imageNumber: 3,
        requestId: RequestIdSchema.make('job'),
      },
    });

    const printed = FileRoute.print(route);

    assert.strictEqual(printed, '/image/draft/job/references/3');
    assertSome(FileRoute.parse(printed), route);
  });

  it.each(['0', '01', '1.5', '-1', 'x'])('resolves no reference image for the number %s', (number) => {
    assertNone(FileRoute.parse(`/image/draft/job/references/${number}`));
  });

  it('decodes the number with the schema of the route, as the controller does', () => {
    const params = Schema.decodeUnknownOption(Schema.Struct(FileRoute.routes.ReferenceImage.params));

    assertSome(
      params({
        draftId: 'd',
        imageNumber: '2',
        requestId: 'r',
      }),
      {
        draftId: DraftIdSchema.make('d'),
        imageNumber: 2,
        requestId: RequestIdSchema.make('r'),
      },
    );
    assertNone(
      params({
        draftId: 'd',
        imageNumber: '0',
        requestId: 'r',
      }),
    );
  });
});
