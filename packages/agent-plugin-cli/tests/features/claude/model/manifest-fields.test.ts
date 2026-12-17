import { assert, describe, it } from '@effect/vitest';
import { Option } from 'effect';

import { ABSOLUTE_URL, fieldFailure, KEBAB_CASE, readName, SEMVER, typeDiagnostics } from '#src/features/claude/model/manifest-fields.ts';
import { briefOf } from '#tests/helpers/claude-check.ts';

/**
 * The manifest file the diagnostics point at.
 */
const FILE = '.claude-plugin/plugin.json';

describe('Manifest fields', () => {
  describe('patterns', () => {
    it('accepts kebab-case names only', () => {
      assert.isTrue(KEBAB_CASE.test('my-plugin-2'));
      assert.isFalse(KEBAB_CASE.test('MyPlugin'));
      assert.isFalse(KEBAB_CASE.test('a--b'));
      assert.isFalse(KEBAB_CASE.test('-a'));
    });

    it('accepts semantic versions with pre-release and build', () => {
      assert.isTrue(SEMVER.test('1.0.0'));
      assert.isTrue(SEMVER.test('1.0.0-rc.1+build.5'));
      assert.isFalse(SEMVER.test('1.0'));
      assert.isFalse(SEMVER.test('one'));
    });

    it('accepts absolute URLs only', () => {
      assert.isTrue(ABSOLUTE_URL.test('https://example.com'));
      assert.isFalse(ABSOLUTE_URL.test('example.com'));
      assert.isFalse(ABSOLUTE_URL.test('not a url'));
    });
  });

  describe('fieldFailure', () => {
    it('names the code after the field in snake case without the dollar sign', () => {
      assert.strictEqual(fieldFailure(FILE, '$schema', 'must be a string').code, 'manifest_schema_wrong_type');
      assert.strictEqual(fieldFailure(FILE, 'privacyPolicyUrl', 'x').code, 'manifest_privacy_policy_url_wrong_type');
      assert.strictEqual(fieldFailure(FILE, 'name', 'must be a string').message, 'name must be a string');
    });
  });

  describe('readName', () => {
    it('reads a valid name without a diagnostic', () => {
      const read = readName(FILE, {
        name: 'my-plugin',
      });

      assert.deepStrictEqual(read.diagnostics, []);
      assert.deepStrictEqual(read.name, Option.some('my-plugin'));
    });

    it('refuses a missing, mistyped, empty, spaced or reserved name', () => {
      assert.deepStrictEqual(briefOf(readName(FILE, {}).diagnostics), [`error manifest_name_missing ${FILE}`]);
      assert.deepStrictEqual(
        briefOf(
          readName(FILE, {
            name: 3,
          }).diagnostics,
        ),
        [`error manifest_name_wrong_type ${FILE}`],
      );
      assert.deepStrictEqual(
        briefOf(
          readName(FILE, {
            name: '  ',
          }).diagnostics,
        ),
        [`error manifest_name_empty ${FILE}`],
      );
      assert.deepStrictEqual(
        briefOf(
          readName(FILE, {
            name: 'a b',
          }).diagnostics,
        ),
        [`error manifest_name_has_whitespace ${FILE}`],
      );
      assert.deepStrictEqual(
        briefOf(
          readName(FILE, {
            name: 'claude',
          }).diagnostics,
        ),
        [`error manifest_name_reserved ${FILE}`],
      );
      assert.deepStrictEqual(
        briefOf(
          readName(FILE, {
            name: 'claude-tools',
          }).diagnostics,
        ),
        [`error manifest_name_reserved ${FILE}`],
      );
      assert.deepStrictEqual(
        briefOf(
          readName(FILE, {
            name: 'anthropic-x',
          }).diagnostics,
        ),
        [`error manifest_name_reserved ${FILE}`],
      );
      assert.isTrue(
        Option.isNone(
          readName(FILE, {
            name: 'claude',
          }).name,
        ),
      );
    });

    it('keeps a name that only breaks the conventions, with warnings', () => {
      const camel = readName(FILE, {
        name: 'DemoPlugin',
      });

      const mentions = readName(FILE, {
        name: 'my-claude-tools',
      });

      const both = readName(FILE, {
        name: 'My_Claude',
      });

      assert.deepStrictEqual(briefOf(camel.diagnostics), [`warning manifest_name_not_kebab_case ${FILE}`]);
      assert.deepStrictEqual(camel.name, Option.some('DemoPlugin'));
      assert.deepStrictEqual(briefOf(mentions.diagnostics), [`warning manifest_name_mentions_claude ${FILE}`]);
      assert.deepStrictEqual(briefOf(both.diagnostics), [`warning manifest_name_not_kebab_case ${FILE}`, `warning manifest_name_mentions_claude ${FILE}`]);
    });
  });

  describe('typeDiagnostics', () => {
    it('reports a field of the wrong type', () => {
      const brief = briefOf(
        typeDiagnostics(FILE, {
          channels: 'a',
          description: 1,
          keywords: [1],
          settings: [],
        }),
      );

      assert.deepStrictEqual(brief, [`error manifest_channels_wrong_type ${FILE}`, `error manifest_description_wrong_type ${FILE}`, `error manifest_keywords_wrong_type ${FILE}`, `error manifest_settings_wrong_type ${FILE}`]);
    });

    it('reports nothing for fields of the right type', () => {
      const brief = typeDiagnostics(FILE, {
        channels: [],
        description: 'd',
        keywords: ['a'],
        network: {},
        other: 1,
      });

      assert.deepStrictEqual(brief, []);
    });
  });
});
