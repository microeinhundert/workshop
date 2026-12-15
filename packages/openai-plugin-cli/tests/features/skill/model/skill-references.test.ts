import { assert, describe, it } from '@effect/vitest';
import { Effect } from 'effect';

import { referenceDiagnostics } from '#src/features/skill/model/skill-references.ts';
import { pluginSnapshot, snapshotOf } from '#tests/helpers/plugin-snapshot.ts';
import { checkOf, checkSkillsOf, codesOf, expectEqual, messagesOf } from '#tests/helpers/skill-check.ts';

/**
 * A skill's `SKILL.md` with the given instructions after valid front matter.
 */
const skillWith = (body: string) => {
  return `---\nname: example\ndescription: An example skill\n---\n${body}`;
};

/**
 * The diagnostics of the example plugin whose skill has the given `SKILL.md` instructions and further files.
 */
const diagnosticsOf = (
  body: string,
  files: {
    readonly [path: string]: string | Uint8Array;
  } = {},
) => {
  return Effect.map(
    pluginSnapshot({
      'skills/example/SKILL.md': skillWith(body),
      ...files,
    }),
    (snapshot) => {
      return checkSkillsOf(snapshot).diagnostics;
    },
  );
};

describe('skill references', () => {
  it.effect('accept the example skill with its cross links', () => {
    return Effect.gen(function* () {
      const check = yield* checkOf({});

      assert.deepStrictEqual(check.diagnostics, []);
    });
  });

  it.effect('refuse a link to a document the skill does not hold', () => {
    return Effect.gen(function* () {
      const diagnostics = yield* diagnosticsOf('# Router\n[Work](references/missing.md)');

      assert.deepStrictEqual(codesOf(diagnostics), ['skill_link_target_missing', 'skill_document_unreachable']);
      assert.strictEqual(diagnostics[0]?.file, 'skills/example/SKILL.md');
      assert.match(messagesOf(diagnostics), /references\/missing\.md names a file the skill does not hold/u);
    });
  });

  it.effect('refuse a link to a section the document does not have', () => {
    return Effect.gen(function* () {
      const diagnostics = yield* diagnosticsOf('# Router\n[Work](references/work.md#nope)');

      assert.deepStrictEqual(codesOf(diagnostics), ['skill_link_section_missing']);
    });
  });

  it.effect('resolve sections of the same document, repeated headings and an empty section', () => {
    return Effect.gen(function* () {
      const ok = yield* diagnosticsOf('# Router\n## Same\n## Same\n[a](#router) [b](#same-1) [c](references/work.md#) [d](references/work.md)');
      const bad = yield* diagnosticsOf('# Router\n[a](#nope)');

      assert.deepStrictEqual(ok, []);
      assert.deepStrictEqual(codesOf(bad), ['skill_link_section_missing', 'skill_document_unreachable']);
    });
  });

  it.effect('refuse a link that leaves the skill folder', () => {
    return Effect.gen(function* () {
      const sibling = yield* diagnosticsOf('# Router\n[Work](references/work.md) [Other](../other/SKILL.md)');
      const above = yield* diagnosticsOf('# Router\n[Work](references/work.md) [Out](../../../x.md)');

      assert.deepStrictEqual(codesOf(sibling), ['skill_link_outside']);
      assert.deepStrictEqual(codesOf(above), ['skill_link_outside']);
    });
  });

  it.effect('refuse a root-absolute link, which names no place inside the package', () => {
    return Effect.gen(function* () {
      const diagnostics = yield* diagnosticsOf('# Router\n[Work](references/work.md) [Root](/references/work.md)');

      assert.deepStrictEqual(codesOf(diagnostics), ['skill_link_outside']);
    });
  });

  it.effect('accept a link to a file of the skill that is not a document, and refuse one to a file it does not hold', () => {
    return Effect.gen(function* () {
      const held = yield* diagnosticsOf('# Router\n[Work](references/work.md) ![Logo](assets/logo.png)', {
        'skills/example/assets/logo.png': new Uint8Array([1]),
      });

      const missing = yield* diagnosticsOf('# Router\n[Work](references/work.md) ![Logo](assets/logo.png)');

      assert.deepStrictEqual(held, []);
      assert.deepStrictEqual(codesOf(missing), ['skill_link_target_missing']);
      assert.match(messagesOf(missing), /assets\/logo\.png names a file the skill does not hold/u);
    });
  });

  it.effect('refuse a destination that is not valid percent-encoding', () => {
    return Effect.gen(function* () {
      const diagnostics = yield* diagnosticsOf('# Router\n[Work](references/work.md) [Bad](references/%zz.md)');

      assert.deepStrictEqual(codesOf(diagnostics), ['skill_link_encoding_invalid']);
    });
  });

  it.effect('decode percent-encoded destinations', () => {
    return Effect.gen(function* () {
      const diagnostics = yield* diagnosticsOf('# Router\n[Work](references/work.md) [Spaced](references/my%20doc.md)', {
        'skills/example/references/my doc.md': '# Spaced\n',
      });

      assert.deepStrictEqual(diagnostics, []);
    });
  });

  it.effect('leave external destinations alone', () => {
    return Effect.gen(function* () {
      const body = '# Router\n[Work](references/work.md) [a](https://example.com/x.md) [b](mailto:a@example.com) [c](//cdn.example.com/x.md) [d](HTTP://EXAMPLE.COM)';

      yield* expectEqual(diagnosticsOf(body), []);
    });
  });

  it.effect('ignore links in code fences and code spans', () => {
    return Effect.gen(function* () {
      const body = '# Router\n[Work](references/work.md)\n```\n[Gone](missing.md)\n```\nInline `[Gone](missing.md)` text';

      yield* expectEqual(diagnosticsOf(body), []);
    });
  });

  it.effect('warn about a document no chain of links reaches, and follow chains and cycles', () => {
    return Effect.gen(function* () {
      const orphan = yield* diagnosticsOf('# Router\n[Work](references/work.md)', {
        'skills/example/references/orphan.md': '# Orphan\n[Self](orphan.md)',
      });

      const chain = yield* diagnosticsOf('# Router\n[Work](references/work.md)', {
        'skills/example/references/deep.md': '# Deep\n[Work](work.md)',
        'skills/example/references/work.md': '# Saved work\n[Deep](deep.md) [Back](../SKILL.md#router)',
      });

      assert.deepStrictEqual(codesOf(orphan), ['skill_document_unreachable']);
      assert.strictEqual(orphan[0]?.severity, 'warning');
      assert.strictEqual(orphan[0]?.file, 'skills/example/references/orphan.md');
      assert.deepStrictEqual(chain, []);
    });
  });

  it.effect('keep a skill with only warnings valid', () => {
    return Effect.gen(function* () {
      const snapshot = yield* pluginSnapshot({
        'skills/example/references/orphan.md': '# Orphan\n',
      });

      assert.deepStrictEqual(checkSkillsOf(snapshot).skills, ['example']);
    });
  });

  it.effect('skip documents that are not valid UTF-8 and files that are not Markdown', () => {
    return Effect.gen(function* () {
      const diagnostics = yield* diagnosticsOf('# Router\n[Work](references/work.md)', {
        'skills/example/references/bad.md': new Uint8Array([0xff, 0xfe]),
        'skills/example/references/notes.txt': '[x](missing.md)',
      });

      assert.deepStrictEqual(diagnostics, []);
    });
  });

  it.effect('report no unreachable document when the skill has no SKILL.md', () => {
    return Effect.gen(function* () {
      const snapshot = yield* snapshotOf({
        'skills/example/references/work.md': '# Work\n[x](missing.md)',
      });

      const diagnostics = referenceDiagnostics({
        folder: 'skills/example',
        snapshot,
      });

      assert.deepStrictEqual(codesOf(diagnostics), ['skill_link_target_missing']);
    });
  });
});
