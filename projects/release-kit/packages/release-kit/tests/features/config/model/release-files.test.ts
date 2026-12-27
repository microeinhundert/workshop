import { assert, describe, it } from '@effect/vitest';
import { Effect, Record, Schema } from 'effect';

import { ReleaseFileSchema } from '#src/features/config/model/release-files.ts';

/**
 * What a release file refuses, as the configuration's loading decodes it: with unknown keys refused.
 */
const refusalOf = (file: Schema.Json) => {
  return Schema.decodeUnknownEffect(ReleaseFileSchema, {
    onExcessProperty: 'error',
  })(file).pipe(
    Effect.flip,
    Effect.map((error) => {
      return error.message;
    }),
  );
};

/**
 * A JSON Schema of an object whose every key is described.
 */
const DescribedKeysSchema = Schema.Struct({
  properties: Schema.Record(
    Schema.String,
    Schema.Struct({
      description: Schema.String,
    }),
  ),
});

/**
 * A release file that is refused, with the message that says what to do instead and the key it names, none for the
 * file as a whole.
 */
interface RefusedFile {
  readonly at: string;
  readonly file: Schema.Json;
  readonly message: string;
  readonly title: string;
}

/**
 * The refusal of a name GitHub would change.
 */
const NAME = 'A release file’s name holds only letters, digits, `.`, `-`, `_` and `{version}`, and neither starts nor ends with `.`, since GitHub changes any other name: rename it';

/**
 * The refusal of a file with both forms or neither.
 */
const EITHER = 'A release file names either `file` (one file, attached as it is) or `pack` (files and folders packed into one archive): give it exactly one of them';

/**
 * The refusal of an archive release-kit does not pack.
 */
const ARCHIVE = 'The ending of a packed file’s name is its archive’s format, and release-kit packs `.tar.gz`: end the name with `.tar.gz`, or attach an archive a build script made with `file`';

describe('Release files', () => {
  it.effect.each<RefusedFile>([
    {
      at: 'at ["name"]',
      file: {
        file: 'dist/schema.json',
        name: 'the schema.json',
      },
      message: NAME,
      title: 'a name with a space',
    },
    {
      at: 'at ["name"]',
      file: {
        file: 'dist/schema.json',
        name: 'schema-{tag}.json',
      },
      message: NAME,
      title: 'a name with another placeholder',
    },
    {
      at: 'at ["name"]',
      file: {
        file: 'dist/schema.json',
        name: '.schema.json',
      },
      message: NAME,
      title: 'a name that starts with a period',
    },
    {
      at: 'at ["name"]',
      file: {
        file: 'dist/schema.json',
        name: 'schema.',
      },
      message: NAME,
      title: 'a name that ends with a period',
    },
    {
      at: 'at ["name"]',
      file: {
        file: 'dist/schema.json',
        name: '',
      },
      message: NAME,
      title: 'an empty name',
    },
    {
      at: '',
      file: {
        file: 'dist/schema.json',
        name: 'schema.tar.gz',
        pack: ['dist/schema.json'],
      },
      message: EITHER,
      title: 'both `file` and `pack`',
    },
    {
      at: '',
      file: {
        name: 'schema.json',
      },
      message: EITHER,
      title: 'neither `file` nor `pack`',
    },
    {
      at: 'at ["name"]',
      file: {
        name: 'widgets.zip',
        pack: ['dist/widgets'],
      },
      message: ARCHIVE,
      title: 'a packed `.zip`',
    },
    {
      at: 'at ["pack"]',
      file: {
        name: 'widgets.tar.gz',
        pack: [],
      },
      message: '`pack` names nothing to pack: name at least one file or folder',
      title: 'an archive of nothing',
    },
    {
      at: 'at ["pack"]',
      file: {
        name: 'widgets.tar.gz',
        pack: ['dist/widgets', 'build/widgets/'],
      },
      message: '`pack` names several entries called `widgets`, and each lies at the archive’s top level under its own name: rename one, or pack a folder that holds them all',
      title: 'two entries of one name in an archive',
    },
    {
      at: 'at ["pack"]',
      file: {
        name: 'widgets.tar.gz',
        pack: ['LICENSE', 'docs/license'],
      },
      message: '`pack` names several entries called `license`, and each lies at the archive’s top level under its own name: rename one, or pack a folder that holds them all',
      title: 'two entries whose names differ only in upper and lower case',
    },
    {
      at: 'at ["pack"][0]',
      file: {
        name: 'widgets.tar.gz',
        pack: ['dist/*.js'],
      },
      message: '`dist/*.js` holds one of the characters `*`, `?`, `[`, `]`, `!`, `{`, `}` and `\\`, which are kept for globs: name a file or a folder, and let the build put what is to be packed into one folder',
      title: 'a glob to pack',
    },
    {
      at: 'at ["file"]',
      file: {
        file: 'dist/{a,b}.js',
        name: 'widgets.js',
      },
      message: '`dist/{a,b}.js` holds one of the characters',
      title: 'braces other than the version’s',
    },
    {
      at: 'at ["file"]',
      file: {
        file: 'dist\\widgets.js',
        name: 'widgets.js',
      },
      message: 'holds one of the characters',
      title: 'a backslash',
    },
    {
      at: 'at ["file"]',
      file: {
        file: '../other/schema.json',
        name: 'schema.json',
      },
      message: '`../other/schema.json` is absolute or climbs with `..`: name a path inside the workspace, relative to its folder',
      title: 'a path out of the workspace',
    },
    {
      at: 'at ["pack"][0]',
      file: {
        name: 'widgets.tar.gz',
        pack: ['dist/../../other'],
      },
      message: '`dist/../../other` is absolute or climbs with `..`',
      title: 'a path that climbs out on its way',
    },
    {
      at: 'at ["file"]',
      file: {
        file: '/etc/hosts',
        name: 'hosts',
      },
      message: '`/etc/hosts` is absolute or climbs with `..`',
      title: 'an absolute path',
    },
    {
      at: 'at ["pack"][0]',
      file: {
        name: 'widgets.tar.gz',
        pack: ['./'],
      },
      message: '`./` is the workspace’s own folder: name the files and folders in it',
      title: 'the workspace’s own folder',
    },
    {
      at: 'at ["file"]',
      file: {
        file: '',
        name: 'widgets.js',
      },
      message: '`` is the workspace’s own folder',
      title: 'an empty path',
    },
    {
      at: 'at ["file"]',
      file: {
        file: 'dist/',
        name: 'widgets.js',
      },
      message: '`dist/` names a folder, and `file` attaches one file as it is: name the file, or pack the folder with `pack`',
      title: 'a folder to attach as it is',
    },
    {
      at: 'at ["builder"]["runsOn"]',
      file: {
        builder: {
          runsOn: [],
        },
        file: 'dist/widgets',
        name: 'widgets',
      },
      message: '`runsOn` names no runner: name at least one label',
      title: 'a runner without a label',
    },
    {
      at: 'at ["builder"]',
      file: {
        builder: 'me',
        file: 'dist/widgets',
        name: 'widgets',
      },
      message: '"person"',
      title: 'an unknown builder',
    },
  ])('refuses $title', ({ at, file, message }) => {
    return Effect.gen(function* () {
      const refusal = yield* refusalOf(file);

      assert.include(refusal, message);
      assert.include(refusal, at);
    });
  });

  it.effect('describes every key in the JSON Schema the docs’ reference is made of', () => {
    return Effect.gen(function* () {
      const { properties } = yield* Schema.decodeUnknownEffect(DescribedKeysSchema)(Schema.toJsonSchemaDocument(ReleaseFileSchema).schema);

      assert.sameMembers(Record.keys(properties), ['builder', 'buildScript', 'file', 'name', 'pack']);
    });
  });
});
