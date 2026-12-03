import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, Effect, FileSystem, pipe, String } from 'effect';

import { HEADLINE, HIGHLIGHTS } from '#src/shared/model/landing.ts';
import { GUIDES_FOLDER } from '#tests/helpers/docs-files.ts';

layer(NodeServices.layer)('The landing page highlights', (it) => {
  it.effect("are the introduction's reasons to use harness-kit, word for word, after the one the headline says", () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const introduction = yield* fileSystem.readFileString(`${GUIDES_FOLDER}/index.mdx`);

      assert.include(introduction, `<Card title="${pipe(HEADLINE, String.replace(/\.$/u, ''))}">`);

      Array.forEach(HIGHLIGHTS, (highlight) => {
        assert.include(introduction, `<Card title="${highlight.title}">${highlight.description}</Card>`);
      });
    });
  });
});
