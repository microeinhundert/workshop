import { Array, Equal, type FileSystem, type Option, Struct } from 'effect';

/**
 * Where a folder holds something a Stage may ask for: what it is, its file, for a Track that of its sound, and
 * what it is called in a message, its path from the folder. The music of a Track is asked for by the ID of the Track.
 */
export interface ItemPlace {
  readonly file: string;
  readonly kind: 'Music' | 'Score' | 'Track';
  readonly name: string;
}

/**
 * What tells a file from what takes its place without its content being
 * read: which file it is, when it was last written and how long it is.
 */
type FilePrint = Pick<FileSystem.File.Info, 'ino' | 'mtime' | 'size'>;

/**
 * A file at a place, with its print as it was when it was looked at.
 */
export interface SeenFile extends ItemPlace {
  readonly print: FilePrint;
}

/**
 * A Track or a Score of a folder: its file as it was when the hash of its
 * content was taken, and that hash, which is the ID a Stage asks for it by.
 */
export interface FolderItem extends SeenFile {
  readonly hash: string;
}

/**
 * The print of a file.
 */
export const printOf = (info: FileSystem.File.Info): FilePrint => {
  return Struct.pick(info, ['ino', 'mtime', 'size']);
};

/**
 * Whether a file is still what it was when it was looked at.
 */
export const isUnchanged = (seen: SeenFile, info: FileSystem.File.Info) => {
  return Equal.equals(seen.print, printOf(info));
};

/**
 * What an earlier look found at a place, none where the file is another by now.
 */
export const seenBefore = <Seen extends SeenFile>(earlier: readonly Seen[], { file }: ItemPlace, info: FileSystem.File.Info): Option.Option<Seen> => {
  return Array.findFirst(earlier, (seen) => {
    return seen.file === file && isUnchanged(seen, info);
  });
};
