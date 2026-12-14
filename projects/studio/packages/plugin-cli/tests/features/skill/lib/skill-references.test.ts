import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { temporaryDirectory } from '@microeinhundert/test-kit';
import { Effect } from 'effect';

import { validateReferences } from '#src/features/skill/lib/skill-references.ts';

layer(NodeServices.layer, {
  buildPerTest: true,
})('Skill references', (it) => {
  it.effect('follows sections, cyclic back-links and numbered repeated headings', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryDirectory({
        'references/work.md': '# Saved work\n## Saved work\n[Back](../SKILL.md#router)',
        'SKILL.md': '# Router\n[Work](references/work.md#saved-work-1)\n[External](https://example.com/absent#none)',
      });

      yield* validateReferences(root);
    });
  });

  it.effect('reports missing documents and renamed sections together', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryDirectory({
        'SKILL.md': '# Router\n[Work](work.md#old-name)\n[Missing](missing.md)',
        'work.md': '# Current name',
      });

      const failure = yield* Effect.flip(validateReferences(root));
      assert.strictEqual(failure.message, 'SKILL.md -> work.md#old-name: missing section\nSKILL.md -> missing.md: missing document');
    });
  });

  it.effect('ignores fenced links/headings and detects unreachable guides', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryDirectory({
        'orphan.md': '# Unrouted rules',
        'SKILL.md': '# Router\n```md\n[Example](missing.md)\n# Not a section\n```\n[Bad](#not-a-section)',
      });

      const failure = yield* Effect.flip(validateReferences(root));
      assert.strictEqual(failure.message, 'SKILL.md -> #not-a-section: missing section\norphan.md: unreachable from SKILL.md');
    });
  });

  it.effect('reads closing heading hashes, longer closing fences and inline code as GitHub does', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryDirectory({
        'SKILL.md': '# C#\n## Router ##\n````md\n[Example](missing.md)\n`````\n`[Example](missing.md)`\n[Language](#c)\n[Router](#router)',
      });

      yield* validateReferences(root);
    });
  });

  it.effect('rejects paths outside the distributable skill', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryDirectory({
        'SKILL.md': '# Router\n[Private](../private.md)',
      });

      const failure = yield* Effect.flip(validateReferences(root));
      assert.strictEqual(failure.message, 'SKILL.md -> ../private.md: outside skill');
    });
  });

  it.effect('decodes escaped file names and reports malformed escapes as typed failures', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryDirectory({
        'saved work.md': '# Café',
        'SKILL.md': '# Router\n[Work](saved%20work.md#caf%C3%A9)',
      });

      yield* validateReferences(root);

      const invalid = yield* temporaryDirectory({
        'SKILL.md': '[Bad](%ZZ)',
      });

      const failure = yield* Effect.flip(validateReferences(invalid));
      assert.strictEqual(failure._tag, 'ValidationFailed');
      assert.include(failure.message, 'invalid encoded destination');
    });
  });
});
