import { commandRuns } from '@microeinhundert/test-kit';
import { Effect, FileSystem, Option, Path, Schema } from 'effect';
import { Command } from 'effect/cli';

import { appSigningFlags, appSigningHandler } from '#src/app/cli/app-signing.ts';
import { listVerifier } from '#src/features/version-list/lib/list-verifier.ts';
import type { AppFacts } from '#src/shared/api/app-manifest.ts';
import { EDITOR } from '#tests/helpers/example-products.ts';
import { packedArchive } from '#tests/helpers/packed-archive.ts';
import { statedManifest } from '#tests/helpers/stated-manifest.ts';

/**
 * Signs a Version of the editor, which is an app of macOS.
 */
export const runSignEditor = commandRuns(Command.make('sign-editor-version', appSigningFlags('Editor'), appSigningHandler(EDITOR)));

/**
 * What the app of the editor says of itself, as {@link editorArguments} sign it.
 */
const EDITOR_FACTS: AppFacts = {
  identifier: Option.some('invalid.example.editor'),
  minimumSystem: Option.some('13.0'),
  version: Option.some('1.4.0'),
};

/**
 * A machine on which the app of the editor says what is signed of it, but for what a test has it say otherwise.
 */
export const editorManifest = (others: Partial<AppFacts> = {}) => {
  return statedManifest({
    ...EDITOR_FACTS,
    ...others,
  });
};

/**
 * The archive of a packaged editor: one program of ten bytes.
 */
export const packedEditor = packedArchive({
  files: {
    [EDITOR.executable]: '#!/bin/sh\n',
  },
  name: 'editor-1.4.0.tar.gz',
  program: EDITOR.executable,
});

/**
 * What a test tells the command of the editor, where it is something else than its app says.
 */
interface EditorAnswers {
  readonly minimumSystem?: string;
}

/**
 * The arguments that sign an archive of the editor with a key into a new list beside it.
 */
export const editorArguments = Effect.fnUntraced(function* (key: string, archive: string, { minimumSystem = '13.0' }: EditorAnswers = {}) {
  const path = yield* Path.Path;
  const list = path.join(path.dirname(archive), 'list.json');

  return {
    args: ['--private-key', key, '--archive', archive, '--list', list, '--new-list', '--editor-version', '1.4.0', '--platform', 'darwin-arm64', '--minimum-system', minimumSystem],
    list,
  };
});

/**
 * Reads the Version list of the editor.
 */
const readEditorList = listVerifier(EDITOR);

/**
 * Reads the bytes of a key.
 */
const decodeKey = Schema.decodeEffect(Schema.Uint8ArrayFromBase64);

/**
 * What the editor's list in a file says to an app that trusts the public key of this text.
 */
export const editorListIn = Effect.fnUntraced(function* (file: string, publicKey: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const text = yield* fileSystem.readFileString(file);
  const key = yield* decodeKey(publicKey);

  return yield* readEditorList(text, [key]);
});
