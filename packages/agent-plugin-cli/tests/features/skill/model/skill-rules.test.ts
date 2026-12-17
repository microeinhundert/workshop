import { assert, describe, it } from '@effect/vitest';
import { Effect, Option, String } from 'effect';

import type { PackageEntry } from '#src/features/plugin/model/plugin-snapshot.ts';
import { pluginSnapshot, snapshotOf } from '#tests/helpers/plugin-snapshot.ts';
import { ADVISED_SKILLS, checkOf, checkSkillsOf, codesOf } from '#tests/helpers/skill-check.ts';

/**
 * A `SKILL.md` that declares the given name.
 */
const skillNamed = (name: string) => {
  return `---\nname: ${name}\ndescription: A skill\n---\n# Router\n`;
};

describe('checkSkills', () => {
  it.effect('lists the skills without errors', () => {
    return Effect.gen(function* () {
      const check = yield* checkOf({
        'skills/second/SKILL.md': skillNamed('second'),
      });

      assert.deepStrictEqual(check.diagnostics, []);
      assert.deepStrictEqual(check.skills, ['example', 'second']);
    });
  });

  it.effect('warns about a file in the skills folder', () => {
    return Effect.gen(function* () {
      const check = yield* checkOf({
        'skills/README.md': 'Skills',
      });

      assert.deepStrictEqual(codesOf(check.diagnostics), ['skill_entry_ignored']);
      assert.strictEqual(check.diagnostics[0]?.severity, 'warning');
      assert.deepStrictEqual(check.skills, ['example']);
    });
  });

  it.effect('refuses a hidden skill folder', () => {
    return Effect.gen(function* () {
      const check = yield* checkOf({
        'skills/.hidden/SKILL.md': skillNamed('hidden'),
      });

      assert.deepStrictEqual(codesOf(check.diagnostics), ['skill_directory_hidden']);
    });
  });

  it.effect('requires a SKILL.md in every skill folder', () => {
    return Effect.gen(function* () {
      const check = yield* checkOf({
        'skills/other/notes.txt': 'notes',
      });

      assert.deepStrictEqual(codesOf(check.diagnostics), ['skill_manifest_missing']);
      assert.deepStrictEqual(check.skills, ['example']);
    });
  });

  it.effect('requires SKILL.md to be a regular file of valid UTF-8', () => {
    return Effect.gen(function* () {
      const link: PackageEntry = {
        path: 'skills/linked/SKILL.md',
        type: 'symlink',
      };

      const folder: PackageEntry = {
        path: 'skills/linked',
        type: 'directory',
      };

      const linked = yield* snapshotOf({}, [folder, link]);

      const binary = yield* pluginSnapshot({
        'skills/example/SKILL.md': new Uint8Array([0xff, 0xfe]),
      });

      assert.deepStrictEqual(codesOf(checkSkillsOf(linked).diagnostics), ['skill_manifest_not_regular_file']);
      assert.deepStrictEqual(codesOf(checkSkillsOf(binary).diagnostics), ['skill_manifest_invalid_utf8']);
    });
  });

  it.effect('refuses a SKILL.md nested deeper than a direct child folder', () => {
    return Effect.gen(function* () {
      const check = yield* checkOf({
        'skills/example/deep/SKILL.md': skillNamed('deep'),
      });

      assert.deepStrictEqual(codesOf(check.diagnostics), ['skill_document_unreachable', 'skill_manifest_nested']);
      assert.strictEqual(check.diagnostics[1]?.file, 'skills/example/deep/SKILL.md');
    });
  });

  it.effect('limits a plugin:skill identity to 64 characters', () => {
    return Effect.gen(function* () {
      const snapshot = yield* pluginSnapshot();
      const fits = checkSkillsOf(snapshot, Option.none(), Option.some(String.repeat('p', 56)));
      const tooLong = checkSkillsOf(snapshot, Option.none(), Option.some(String.repeat('p', 57)));

      assert.deepStrictEqual(fits.diagnostics, []);
      assert.deepStrictEqual(codesOf(tooLong.diagnostics), ['skill_identity_too_long']);
      assert.strictEqual(tooLong.diagnostics[0]?.file, 'skills/example/SKILL.md');
    });
  });

  it.effect('loads no skill under a name that is not its folder where the host enforces the conventions', () => {
    return Effect.gen(function* () {
      const check = yield* checkOf({
        'skills/other/SKILL.md': skillNamed('example'),
      });

      assert.deepStrictEqual(codesOf(check.diagnostics), ['skill_name_folder_mismatch']);
      assert.deepStrictEqual(check.skills, ['example']);
    });
  });

  it.effect('refuses two skills with one name where the host loads both', () => {
    return Effect.gen(function* () {
      const check = yield* checkOf(
        {
          'skills/other/SKILL.md': skillNamed('example'),
        },
        ADVISED_SKILLS,
      );

      assert.deepStrictEqual(codesOf(check.diagnostics), ['skill_name_folder_mismatch', 'skill_identity_duplicate']);
    });
  });

  it.effect('leaves a skill without front matter out of the list', () => {
    return Effect.gen(function* () {
      const check = yield* checkOf({
        'skills/example/SKILL.md': 'no front matter',
      });

      assert.strictEqual(check.diagnostics[0]?.code, 'skill_frontmatter_missing');
      assert.deepStrictEqual(check.skills, []);
    });
  });
});
