import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Effect, Option, Path } from 'effect';

import { validateSkill } from '#src/features/skill/lib/skill-validation.ts';
import { filesFixture } from '#tests/helpers/plugin-fixture.ts';

layer(NodeServices.layer, {
  buildPerTest: true,
})('Skill validation', (it) => {
  it.effect('does not accept metadata appearing only in the body', () => {
    return Effect.gen(function* () {
      const root = yield* filesFixture({
        'example/SKILL.md': '# Example\nname: example\ndescription: Not frontmatter',
      });

      const path = yield* Path.Path;
      const failure = yield* Effect.flip(validateSkill(path.join(root, 'example'), Option.none()));
      assert.include(failure.message, 'requires frontmatter');
    });
  });

  it.effect('requires a nonempty description in the header', () => {
    return Effect.gen(function* () {
      const root = yield* filesFixture({
        'example/SKILL.md': '---\nname: example\n---\n# Example',
      });

      const path = yield* Path.Path;
      const failure = yield* Effect.flip(validateSkill(path.join(root, 'example'), Option.none()));
      assert.include(failure.message, 'requires a description');
    });
  });

  it.effect('requires a catalog skill to defer to its catalog tool', () => {
    return Effect.gen(function* () {
      const root = yield* filesFixture({
        'catalog/SKILL.md': '---\nname: catalog\ndescription: Catalog\n---\n# Catalog',
      });

      const path = yield* Path.Path;
      const failure = yield* Effect.flip(validateSkill(path.join(root, 'catalog'), Option.some('stage_catalog')));
      assert.include(failure.message, 'must defer to stage_catalog');
    });
  });

  it.effect('accepts a catalog skill that defers to its catalog tool', () => {
    return Effect.gen(function* () {
      const root = yield* filesFixture({
        'catalog/SKILL.md': '---\nname: catalog\ndescription: Catalog\n---\nCall stage_catalog for the stages.',
      });

      const path = yield* Path.Path;
      const directory = path.join(root, 'catalog');
      yield* validateSkill(directory, Option.some('stage_catalog'));
    });
  });

  it.effect('rejects a numbered stage list in a catalog skill', () => {
    return Effect.gen(function* () {
      const root = yield* filesFixture({
        'catalog/SKILL.md': '---\nname: catalog\ndescription: Catalog\n---\nstage_catalog\n1. **First stage**',
      });

      const path = yield* Path.Path;
      const failure = yield* Effect.flip(validateSkill(path.join(root, 'catalog'), Option.some('stage_catalog')));
      assert.include(failure.message, 'must not restate a numbered stage list');
    });
  });
});
