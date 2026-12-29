import { Function, Schema, Struct } from 'effect';

import { macAppProduct } from '#src/features/version-list/model/mac-app.ts';
import type { Product } from '#src/features/version-list/model/product.ts';
import { InnerPath, Version } from '#src/features/version-list/model/version.ts';

/**
 * A Version of a viewer, which also says which protocol it speaks and which program starts it.
 */
const ViewerVersion = Version.mapFields(
  Struct.assign({
    program: InnerPath,
    protocol: Schema.Int.check(Schema.isGreaterThan(0)),
  }),
);

/**
 * A Version of a viewer.
 */
export type ViewerVersion = typeof ViewerVersion.Type;

/**
 * The program of the viewer inside its archive.
 */
export const VIEWER_PROGRAM = InnerPath.make('Viewer.app/Contents/MacOS/Viewer');

/**
 * A product with fields of its own.
 */
export const VIEWER: Product<ViewerVersion> = {
  executableOf: ({ program }) => {
    return program;
  },
  identifier: 'invalid.example.viewer',
  version: ViewerVersion,
};

/**
 * A Version of a reader, whose own fields are called as what a signing is told of its files.
 */
const ReaderVersion = Version.mapFields(
  Struct.assign({
    file: Schema.String,
    list: Schema.String,
    privateKey: Schema.String,
  }),
);

/**
 * A Version of a reader.
 */
type ReaderVersion = typeof ReaderVersion.Type;

/**
 * The program that starts every Version of the reader.
 */
export const READER_PROGRAM = InnerPath.make('Reader.app/Contents/MacOS/Reader');

/**
 * A product whose own fields have the names of the files a signing is told of.
 */
export const READER: Product<ReaderVersion> = {
  executableOf: Function.constant(READER_PROGRAM),
  identifier: 'invalid.example.reader',
  version: ReaderVersion,
};

/**
 * A product that is an app of macOS and needs nothing said of it but its identifier and its name.
 */
export const EDITOR = macAppProduct({
  identifier: 'invalid.example.editor',
  name: 'Editor',
});

/**
 * The program that starts every Version of the player.
 */
export const PLAYER_PROGRAM = InnerPath.make('Player.app/Contents/MacOS/Player');

/**
 * A product whose Versions say nothing of their own, and are all started by one program.
 */
export const PLAYER: Product<Version> = {
  executableOf: Function.constant(PLAYER_PROGRAM),
  identifier: 'invalid.example.player',
  version: Version,
};
