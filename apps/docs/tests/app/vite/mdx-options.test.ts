import { assert, describe, it } from '@effect/vitest';
import { compile } from '@mdx-js/mdx';
import { Effect } from 'effect';

import { docsMdxOptions } from '#src/app/vite/mdx-options.ts';

/**
 * A page whose one code block is a changeset, Markdown whose head is YAML.
 */
const PAGE = '```md\n---\nwidgets: minor\n---\n\nTwo large widgets.\n```\n';

describe('the MDX options of a docs page', () => {
  it.effect('colours the YAML at the head of a Markdown block where no other page has loaded YAML', () => {
    return Effect.gen(function* () {
      const options = yield* Effect.promise(docsMdxOptions());

      const page = yield* Effect.promise(() => {
        return compile(PAGE, options);
      });

      assert.include(String(page), '>minor</span>');
    });
  });
});
