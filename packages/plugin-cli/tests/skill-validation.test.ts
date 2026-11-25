import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Effect, Path } from 'effect';

import { validateSkill } from '#src/skill-validation.ts';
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
      const failure = yield* Effect.flip(validateSkill(path.join(root, 'example')));
      assert.include(failure.message, 'requires frontmatter');
    });
  });

  it.effect('requires a nonempty description in the header', () => {
    return Effect.gen(function* () {
      const root = yield* filesFixture({
        'example/SKILL.md': '---\nname: example\n---\n# Example',
      });

      const path = yield* Path.Path;
      const failure = yield* Effect.flip(validateSkill(path.join(root, 'example')));
      assert.include(failure.message, 'requires a description');
    });
  });

  it.effect('requires the Studio skill to delegate to the stage catalog', () => {
    return Effect.gen(function* () {
      const root = yield* filesFixture({
        'flux-person-compose-studio/SKILL.md': '---\nname: flux-person-compose-studio\ndescription: Studio\n---\n# Studio',
      });

      const path = yield* Path.Path;
      const failure = yield* Effect.flip(validateSkill(path.join(root, 'flux-person-compose-studio')));
      assert.include(failure.message, 'must defer to compose_stage_catalog');
    });
  });

  it.effect('rejects a duplicate numbered Studio questionnaire', () => {
    return Effect.gen(function* () {
      const root = yield* filesFixture({
        'flux-person-compose-studio/SKILL.md': '---\nname: flux-person-compose-studio\ndescription: Studio\n---\ncompose_stage_catalog\n1. **First stage**',
      });

      const path = yield* Path.Path;
      const failure = yield* Effect.flip(validateSkill(path.join(root, 'flux-person-compose-studio')));
      assert.include(failure.message, 'must not restate a numbered stage list');
    });
  });
});
