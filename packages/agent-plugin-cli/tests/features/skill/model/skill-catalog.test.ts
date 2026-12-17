import { assert, describe, it } from '@effect/vitest';
import { Effect, Option } from 'effect';

import { pluginSnapshot } from '#tests/helpers/plugin-snapshot.ts';
import { CATALOG, checkOf, checkSkillsOf, codesOf, expectEqual, messagesOf } from '#tests/helpers/skill-check.ts';

/**
 * A `SKILL.md` with valid front matter and the given instructions.
 */
const skillWith = (body: string) => {
  return `---\nname: example\ndescription: An example skill\n---\n${body}`;
};

/**
 * The catalog diagnostic codes of the example plugin whose skill has the given `SKILL.md`.
 */
const catalogCodes = (manifest: string | Uint8Array) => {
  return Effect.map(
    pluginSnapshot({
      'skills/example/SKILL.md': manifest,
    }),
    (snapshot) => {
      return codesOf(checkSkillsOf(snapshot, Option.some(CATALOG)).diagnostics);
    },
  );
};

describe('the catalog skill', () => {
  it.effect('passes when it names the catalog tool and lists no stages', () => {
    return expectEqual(catalogCodes(skillWith('# Router\nCall stage_catalog for the stages.\n[Work](references/work.md)')), []);
  });

  it.effect('must name the catalog tool', () => {
    return expectEqual(catalogCodes(skillWith('# Router\n[Work](references/work.md)')), ['catalog_tool_missing']);
  });

  it.effect('must not restate the numbered stage list', () => {
    return Effect.gen(function* () {
      const body = '# Router\nCall stage_catalog.\n[Work](references/work.md)\n1. **Plan** the work\n2. **Do** it';

      yield* expectEqual(catalogCodes(skillWith(body)), ['catalog_stage_list']);
    });
  });

  it.effect('may hold plain numbered items', () => {
    return Effect.gen(function* () {
      const body = '# Router\nCall stage_catalog.\n[Work](references/work.md)\n1. plain item';

      yield* expectEqual(catalogCodes(skillWith(body)), []);
    });
  });

  it.effect('must name a skill that exists', () => {
    return Effect.gen(function* () {
      const snapshot = yield* pluginSnapshot();

      const check = checkSkillsOf(
        snapshot,
        Option.some({
          skill: 'ghost',
          tool: 'stage_catalog',
        }),
      );

      assert.deepStrictEqual(codesOf(check.diagnostics), ['catalog_skill_missing']);
      assert.strictEqual(check.diagnostics[0]?.file, 'skills');
      assert.match(messagesOf(check.diagnostics), /ghost/u);
    });
  });

  it.effect('leaves an unreadable SKILL.md to the skill rules', () => {
    return expectEqual(catalogCodes(new Uint8Array([0xff, 0xfe])), ['skill_manifest_invalid_utf8']);
  });

  it.effect('is not checked without a catalog', () => {
    return Effect.gen(function* () {
      const check = yield* checkOf({});

      assert.deepStrictEqual(check.diagnostics, []);
    });
  });
});
