import { assert, describe, it } from '@effect/vitest';
import { Array, Effect, Option } from 'effect';

import { emptyObject, objectField, readIdentity } from '#src/features/plugin/model/manifest-identity.ts';
import { expectManifest, repeated } from '#tests/helpers/interface-check.ts';

describe('Manifest identity', () => {
  describe('readIdentity', () => {
    it('reads a valid name and version', () => {
      const identity = readIdentity('plugin.json', 'portable', {
        author: {
          name: 'A',
        },
        description: 'D',
        name: 'my-plugin',
        version: '1.2.3-beta.1+build.5',
      });

      assert.deepStrictEqual(identity.diagnostics, []);
      assert.deepStrictEqual(identity.name, Option.some('my-plugin'));
      assert.deepStrictEqual(identity.version, Option.some('1.2.3-beta.1+build.5'));
    });

    it('reads nothing of an empty manifest', () => {
      const identity = readIdentity('plugin.json', 'codex', {});

      const codes = Array.map(identity.diagnostics, (diagnostic) => {
        return diagnostic.code;
      });

      assert.deepStrictEqual(codes, ['plugin_name_missing', 'plugin_version_missing', 'plugin_description_missing', 'plugin_developer_missing']);
      assert.isTrue(Option.isNone(identity.name));
      assert.isTrue(Option.isNone(identity.version));
    });

    it('holds a portable name to the portable format as well as the host format', () => {
      const codex = readIdentity('plugin.json', 'codex', {
        name: 'Mixed_Case',
      });

      const portable = readIdentity('plugin.json', 'portable', {
        name: 'Mixed_Case',
      });

      const dotted = readIdentity('plugin.json', 'codex', {
        name: 'dotted.name',
      });

      const doubled = readIdentity('plugin.json', 'codex', {
        name: 'double--hyphen',
      });

      const portableDoubled = readIdentity('plugin.json', 'portable', {
        name: 'double--hyphen',
      });

      assert.deepStrictEqual(codex.name, Option.some('Mixed_Case'));
      assert.isTrue(Option.isNone(portable.name));
      assert.isTrue(Option.isNone(dotted.name));
      assert.deepStrictEqual(doubled.name, Option.some('double--hyphen'));
      assert.isTrue(Option.isNone(portableDoubled.name));
    });

    it('reads an object field or an empty object', () => {
      const nested = {
        outer: {
          inner: 1,
        },
      };

      assert.deepStrictEqual(objectField(nested, 'outer'), {
        inner: 1,
      });
      assert.deepStrictEqual(
        objectField(
          {
            outer: 1,
          },
          'outer',
        ),
        {},
      );
      assert.deepStrictEqual(objectField({}, 'outer'), {});
      assert.deepStrictEqual(emptyObject(), {});
    });
  });

  describe('manifest identity rules', () => {
    it.effect('reports a malformed name', () => {
      return Effect.gen(function* () {
        yield* expectManifest({
          expected: ['plugin_name_format'],
          fields: {
            name: '-start',
          },
        });
        yield* expectManifest({
          expected: ['plugin_name_format'],
          fields: {
            name: 'has space',
          },
        });
        yield* expectManifest({
          expected: ['plugin_name_wrong_type'],
          fields: {
            name: 7,
          },
        });
        yield* expectManifest({
          expected: ['plugin_name_too_long'],
          fields: {
            name: repeated('a', 65),
          },
        });
        yield* expectManifest({
          fields: {
            name: 'ok-name',
          },
          unexpected: ['plugin_name_format'],
        });
      });
    });

    it.effect('reports a version that is no semantic version', () => {
      return Effect.gen(function* () {
        yield* expectManifest({
          expected: ['plugin_version_not_semver'],
          fields: {
            version: '1.0',
          },
        });
        yield* expectManifest({
          expected: ['plugin_version_not_semver'],
          fields: {
            version: '01.0.0',
          },
        });
        yield* expectManifest({
          expected: ['plugin_version_missing'],
          fields: {
            version: null,
          },
        });
        yield* expectManifest({
          fields: {
            version: '2.0.0-rc.1',
          },
          unexpected: ['plugin_version_not_semver'],
        });
      });
    });

    it.effect('reports a missing or long description', () => {
      return Effect.gen(function* () {
        yield* expectManifest({
          expected: ['plugin_description_missing'],
          fields: {
            description: null,
          },
        });
        yield* expectManifest({
          expected: ['plugin_description_too_long'],
          fields: {
            description: repeated('x', 1025),
          },
        });
        yield* expectManifest({
          fields: {
            description: 'two\nlines',
          },
          unexpected: ['plugin_description_character_unsupported'],
        });
      });
    });

    it.effect('checks the homepage URL', () => {
      return Effect.gen(function* () {
        yield* expectManifest({
          expected: ['plugin_homepage_format'],
          fields: {
            homepage: 'http://example.com',
          },
        });
        yield* expectManifest({
          expected: ['plugin_homepage_format'],
          fields: {
            homepage: 'https://u:p@example.com',
          },
        });
        yield* expectManifest({
          fields: {
            homepage: 'https://example.com',
          },
          unexpected: ['plugin_homepage_format'],
        });
      });
    });

    it.effect('checks the author', () => {
      return Effect.gen(function* () {
        yield* expectManifest({
          expected: ['plugin_author_wrong_type'],
          fields: {
            author: 'me',
          },
        });
        yield* expectManifest({
          expected: ['plugin_developer_missing'],
          fields: {
            author: {},
          },
        });
        yield* expectManifest({
          expected: ['plugin_author_name_empty'],
          fields: {
            author: {
              name: '',
            },
          },
        });
        yield* expectManifest({
          expected: ['plugin_author_email_too_long'],
          fields: {
            author: {
              email: repeated('x', 321),
              name: 'A',
            },
          },
        });
        yield* expectManifest({
          expected: ['plugin_author_url_not_https'],
          fields: {
            author: {
              name: 'A',
              url: 'http://example.com',
            },
          },
        });
        yield* expectManifest({
          expected: ['plugin_author_url_has_credentials'],
          fields: {
            author: {
              name: 'A',
              url: 'https://u:p@example.com',
            },
          },
        });
        yield* expectManifest({
          fields: {
            author: {
              email: 'a@example.com',
              name: 'A',
              url: 'https://example.com',
            },
          },
          unexpected: ['plugin_author_email_too_long', 'plugin_author_url_not_https', 'plugin_developer_missing'],
        });
      });
    });
  });
});
