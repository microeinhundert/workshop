import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, Effect } from 'effect';

import { repositoryGlossary } from '#src/shared/lib/harness-kit-sources.ts';
import { GLOSSARY_TERMS } from '#src/shared/model/glossary-links.ts';
import { glossaryTerms } from '#src/shared/model/glossary.ts';

layer(NodeServices.layer)("harness-kit's glossary", (it) => {
  it.effect('has the terms the pages link to the Glossary page, and no other harness-kit term', () => {
    return Effect.gen(function* () {
      const glossary = yield* repositoryGlossary;

      const terms = Array.map(glossaryTerms(glossary), (entry) => {
        return entry.term;
      });

      assert.sameMembers([...terms], GLOSSARY_TERMS);
    });
  });
});
