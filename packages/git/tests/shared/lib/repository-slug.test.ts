import { assert, describe, it } from '@effect/vitest';
import { Option, Schema } from 'effect';

import { parseRepositoryField, parseRepositorySlug, RepositoryShorthand, repositorySlugText } from '#src/shared/lib/repository-slug.ts';

/**
 * The host of a shorthand and of the GitHub addresses.
 */
const GITHUB = 'github.com';

describe('repository slug', () => {
  describe('parseRepositorySlug', () => {
    it.each([
      {
        expected: Option.some({
          host: GITHUB,
          name: 'widgets',
          owner: 'acme',
        }),
        name: 'an https URL',
        text: 'https://github.com/acme/widgets',
      },
      {
        expected: Option.some({
          host: GITHUB,
          name: 'widgets',
          owner: 'acme',
        }),
        name: 'an https URL ending in .git',
        text: 'https://github.com/acme/widgets.git',
      },
      {
        expected: Option.some({
          host: GITHUB,
          name: 'widgets',
          owner: 'acme',
        }),
        name: 'an https URL with a trailing slash',
        text: 'https://github.com/acme/widgets/',
      },
      {
        expected: Option.some({
          host: GITHUB,
          name: 'widgets',
          owner: 'acme',
        }),
        name: 'an https URL with credentials',
        text: 'https://x-access-token:secret@github.com/acme/widgets.git',
      },
      {
        expected: Option.some({
          host: GITHUB,
          name: 'widgets',
          owner: 'acme',
        }),
        name: 'an scp-style ssh address',
        text: 'git@github.com:acme/widgets.git',
      },
      {
        expected: Option.some({
          host: GITHUB,
          name: 'widgets',
          owner: 'acme',
        }),
        name: 'an ssh URL',
        text: 'ssh://git@github.com/acme/widgets.git',
      },
      {
        expected: Option.some({
          host: GITHUB,
          name: 'widgets',
          owner: 'acme',
        }),
        name: 'an ssh URL with a port',
        text: 'ssh://git@github.com:22/acme/widgets',
      },
      {
        expected: Option.some({
          host: GITHUB,
          name: 'widgets',
          owner: 'acme',
        }),
        name: 'a git URL',
        text: 'git://github.com/acme/widgets.git',
      },
      {
        expected: Option.some({
          host: GITHUB,
          name: 'widgets',
          owner: 'acme',
        }),
        name: 'npm’s git+https form',
        text: 'git+https://github.com/acme/widgets.git',
      },
      {
        expected: Option.some({
          host: 'gitlab.example.com',
          name: 'api',
          owner: 'team',
        }),
        name: 'another host',
        text: 'https://gitlab.example.com/team/api.git',
      },
      {
        expected: Option.some({
          host: 'gitlab.example.com',
          name: 'api',
          owner: 'team',
        }),
        name: 'a nested group, whose owner is the last group',
        text: 'git@gitlab.example.com:group/team/api.git',
      },
      {
        expected: Option.some({
          host: GITHUB,
          name: 'widgets',
          owner: 'acme',
        }),
        name: 'the owner/name shorthand',
        text: 'acme/widgets',
      },
      {
        expected: Option.some({
          host: GITHUB,
          name: 'widgets',
          owner: 'acme',
        }),
        name: 'the github: shorthand',
        text: 'github:acme/widgets',
      },
      {
        expected: Option.some({
          host: GITHUB,
          name: 'my-widgets.js',
          owner: 'acme',
        }),
        name: 'a name with dots and dashes',
        text: 'acme/my-widgets.js',
      },
      {
        expected: Option.none(),
        name: 'a lone word',
        text: 'widgets',
      },
      {
        expected: Option.none(),
        name: 'empty text',
        text: '',
      },
      {
        expected: Option.none(),
        name: 'text with a space',
        text: 'acme/wid gets',
      },
    ])('reads $name', ({ expected, text }) => {
      assert.deepStrictEqual(parseRepositorySlug(text), expected);
    });
  });

  describe('parseRepositoryField', () => {
    it('reads a manifest’s repository string', () => {
      assert.deepStrictEqual(
        parseRepositoryField('github:acme/widgets'),
        Option.some({
          host: GITHUB,
          name: 'widgets',
          owner: 'acme',
        }),
      );
    });

    it('reads the url of a manifest’s repository object', () => {
      assert.deepStrictEqual(
        parseRepositoryField({
          url: 'git+https://github.com/acme/widgets.git',
        }),
        Option.some({
          host: GITHUB,
          name: 'widgets',
          owner: 'acme',
        }),
      );
    });

    it('reads none for an object with no url, and for no field', () => {
      assert.deepStrictEqual(parseRepositoryField({}), Option.none());
      assert.deepStrictEqual(parseRepositoryField(undefined), Option.none());
    });
  });

  describe('repositorySlugText', () => {
    it('gives owner/name', () => {
      assert.strictEqual(
        repositorySlugText({
          host: GITHUB,
          name: 'widgets',
          owner: 'acme',
        }),
        'acme/widgets',
      );
    });
  });

  describe('RepositoryShorthand', () => {
    const decode = Schema.decodeUnknownOption(RepositoryShorthand);

    it('decodes GITHUB_REPOSITORY’s owner/name into a slug', () => {
      assert.deepStrictEqual(
        decode('acme/widgets'),
        Option.some({
          host: GITHUB,
          name: 'widgets',
          owner: 'acme',
        }),
      );
    });

    it('refuses text that is not owner/name, a URL among it', () => {
      assert.isTrue(Option.isNone(decode('widgets')));
      assert.isTrue(Option.isNone(decode('https://github.com/acme/widgets')));
      assert.isTrue(Option.isNone(decode('a/b/c')));
    });
  });
});
