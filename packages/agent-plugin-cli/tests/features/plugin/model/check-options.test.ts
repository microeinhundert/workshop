import { assert, describe, it } from '@effect/vitest';
import { Option, Result } from 'effect';

import { requireCatalog } from '#src/features/plugin/model/check-options.ts';

/**
 * The message a catalog request fails with, if it does.
 */
const requireFailure = (skill: Option.Option<string>, tool: Option.Option<string>) => {
  return Result.mapError(requireCatalog(skill, tool), (error) => {
    return error.message;
  });
};

describe('requireCatalog', () => {
  it('names a catalog when both flags are given', () => {
    const result = requireCatalog(Option.some('catalog-skill'), Option.some('catalog-tool'));

    assert.deepStrictEqual(
      result,
      Result.succeed(
        Option.some({
          skill: 'catalog-skill',
          tool: 'catalog-tool',
        }),
      ),
    );
  });

  it('names none when neither flag is given', () => {
    assert.deepStrictEqual(requireCatalog(Option.none(), Option.none()), Result.succeed(Option.none()));
  });

  it('refuses one flag alone', () => {
    const message = '--catalog-skill and --catalog-tool name a catalog together: give both or neither';

    assert.deepStrictEqual(requireFailure(Option.some('catalog-skill'), Option.none()), Result.fail(message));
    assert.deepStrictEqual(requireFailure(Option.none(), Option.some('catalog-tool')), Result.fail(message));
  });
});
