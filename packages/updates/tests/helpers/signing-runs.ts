import { commandRuns } from '@microeinhundert/test-kit';
import { Effect, Path } from 'effect';
import { Command, Flag } from 'effect/cli';

import { signingFlags, signingHandler } from '#src/app/cli/version-signing.ts';
import { InnerPath } from '#src/features/version-list/model/version.ts';
import { VIEWER } from '#tests/helpers/example-products.ts';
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
 * The program of the viewer inside its archive.
 */
export const VIEWER_PROGRAM = InnerPath.make('Viewer.app/Contents/MacOS/Viewer');

/**
 * A packaged Version, and the arguments that sign it with a key into a list beside its archive.
 */
export const signingArguments = Effect.fnUntraced(function* (key: string, word: string, program: InnerPath) {
  const path = yield* Path.Path;

  // Thirteen bytes in two files; the link beside the program counts for nothing.
  const archive = yield* packedArchive({
    files: {
      'notes.txt': 'abc',
      [program]: '#!/bin/sh\n',
    },
    name: `${word} 1.4.0.tar.gz`,
    program,
  });

  const list = path.join(path.dirname(archive), 'list.json');

  return {
    archive,
    args: ['--private-key', key, '--archive', archive, '--list', list, `--${word}-version`, '1.4.0', '--platform', 'darwin-arm64'],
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
