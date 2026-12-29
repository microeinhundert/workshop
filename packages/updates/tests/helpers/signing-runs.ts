import { commandRuns } from '@microeinhundert/test-kit';
import { Effect, FileSystem, Path, Schema } from 'effect';
import { Command, Flag } from 'effect/cli';

import { removalFlags, removalHandler } from '#src/app/cli/version-removal.ts';
import { signingFlags, signingHandler } from '#src/app/cli/version-signing.ts';
import { listVerifier } from '#src/features/version-list/lib/list-verifier.ts';
import { InnerPath } from '#src/features/version-list/model/version.ts';
import { VIEWER, VIEWER_PROGRAM } from '#tests/helpers/example-products.ts';
import { packedArchive } from '#tests/helpers/packed-archive.ts';

/**
 * Signs a Version of the viewer, whose own fields are flags of their own.
 */
export const runSignViewer = commandRuns(
  Command.make(
    'sign-viewer-version',
    signingFlags('Viewer', {
      program: Flag.String('program').pipe(Flag.withSchema(InnerPath)),
      protocol: Flag.Int('protocol'),
    }),
    signingHandler(VIEWER),
  ),
);

/**
 * Takes a Version of the viewer off its list.
 */
export const runRemoveViewer = commandRuns(Command.make('remove-viewer-version', removalFlags('Viewer'), removalHandler(VIEWER)));

/**
 * Reads the Version list of the viewer.
 */
const readViewerList = listVerifier(VIEWER);

/**
 * Reads the bytes of some keys.
 */
const decodeKeys = Schema.decodeEffect(Schema.Array(Schema.Uint8ArrayFromBase64));

/**
 * What the viewer's list in a file says to an app that trusts the public keys of these texts.
 */
export const viewerListIn = Effect.fnUntraced(function* (file: string, ...publicKeys: readonly string[]) {
  const fileSystem = yield* FileSystem.FileSystem;
  const text = yield* fileSystem.readFileString(file);

  const trusted = yield* decodeKeys(publicKeys);

  return yield* readViewerList(text, trusted);
});

/**
 * The archive of a packaged Version: thirteen bytes in two files; the link beside the program counts for nothing.
 */
const archiveOf = (word: string, version: string, program: InnerPath) => {
  return packedArchive({
    files: {
      'notes.txt': 'abc',
      [program]: '#!/bin/sh\n',
    },
    name: `${word} ${version}.tar.gz`,
    program,
  });
};

/**
 * A packaged Version 1.4.0, and the arguments that sign it with a key into a new list beside its archive.
 */
export const signingArguments = Effect.fnUntraced(function* (key: string, word: string, program: InnerPath) {
  const path = yield* Path.Path;
  const archive = yield* archiveOf(word, '1.4.0', program);
  const list = path.join(path.dirname(archive), 'list.json');

  return {
    archive,
    args: ['--private-key', key, '--archive', archive, '--list', list, '--new-list', `--${word}-version`, '1.4.0', '--platform', 'darwin-arm64'],
    list,
  };
});

/**
 * What a test tells the command of the viewer's own fields.
 */
interface ViewerAnswers {
  readonly program?: string;
  readonly protocol?: string;
}

/**
 * The arguments that sign a packaged Version of the viewer, with other fields of its own where a test says so.
 */
export const viewerArguments = Effect.fnUntraced(function* (key: string, { program = VIEWER_PROGRAM, protocol = '3' }: ViewerAnswers = {}) {
  const { args, ...signing } = yield* signingArguments(key, 'viewer', VIEWER_PROGRAM);

  return {
    ...signing,
    args: [...args, '--protocol', protocol, '--program', program],
  };
});

/**
 * What a person tells the command of a further Version of the viewer.
 */
interface FurtherVersion {
  readonly key: string;
  readonly list: string;
  readonly protocol?: string;
  readonly version: string;
}

/**
 * The arguments that sign a further Version of the viewer into a list that is there.
 */
export const furtherArguments = Effect.fnUntraced(function* ({ key, list, protocol = '3', version }: FurtherVersion) {
  const archive = yield* archiveOf('viewer', version, VIEWER_PROGRAM);

  return ['--private-key', key, '--archive', archive, '--list', list, '--viewer-version', version, '--platform', 'darwin-arm64', '--protocol', protocol, '--program', VIEWER_PROGRAM];
});

/**
 * The arguments that take a Version of the viewer off a list.
 */
export const removalArguments = (key: string, list: string, version: string) => {
  return ['--private-key', key, '--list', list, '--viewer-version', version, '--platform', 'darwin-arm64'];
};
