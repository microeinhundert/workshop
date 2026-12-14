import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { temporaryDirectory } from '@microeinhundert/test-kit';
import { Effect, Path } from 'effect';

import { validateSkill } from '#src/features/skill/lib/skill-validation.ts';

layer(NodeServices.layer, {
  buildPerTest: true,
})('Skill validation', (it) => {
  it.effect('does not accept metadata appearing only in the body', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryDirectory({
        'example/SKILL.md': '# Example\nname: example\ndescription: Not frontmatter',
      });

      const path = yield* Path.Path;
      const failure = yield* Effect.flip(validateSkill(path.join(root, 'example'), false));
      assert.include(failure.message, 'requires frontmatter');
    });
  });

  it.effect('requires a nonempty description in the header', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryDirectory({
        'example/SKILL.md': '---\nname: example\n---\n# Example',
      });

      const path = yield* Path.Path;
      const failure = yield* Effect.flip(validateSkill(path.join(root, 'example'), false));
      assert.include(failure.message, 'requires a description');
    });
  });

  it.effect('requires a catalog skill to defer to the stage catalog', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryDirectory({
        'catalog/SKILL.md': '---\nname: catalog\ndescription: Studio\n---\n# Studio',
      });

      const path = yield* Path.Path;
      const failure = yield* Effect.flip(validateSkill(path.join(root, 'catalog'), true));
      assert.include(failure.message, 'must defer to compose_stage_catalog');
    });
  });

  it.effect('rejects a numbered stage list in a catalog skill', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryDirectory({
        'catalog/SKILL.md': '---\nname: catalog\ndescription: Studio\n---\ncompose_stage_catalog\n1. **First stage**',
      });

      const path = yield* Path.Path;
      const failure = yield* Effect.flip(validateSkill(path.join(root, 'catalog'), true));
      assert.include(failure.message, 'must not restate a numbered stage list');
    });
  });
});
