import { Array, Equal, type FileSystem, type Option, Struct } from 'effect';

/**
 * Where a folder holds something a Stage may ask for: what it is, the file whose content gives it
 * its ID, and what it is called in a message, its path from the folder.
 */
export interface ItemPlace {
  readonly file: string;
  readonly kind: 'Score' | 'Track';
  readonly name: string;
}

/**
 * What tells a file from what takes its place without its content being
 * read: which file it is, when it was last written and how long it is.
 */
type FilePrint = Pick<FileSystem.File.Info, 'ino' | 'mtime' | 'size'>;

/**
 * A Track or a Score of a folder: its place, the hash of its file's content, which is the ID a Stage
 * asks for it by, and the print of the file as it was when the hash was taken.
 */
export interface FolderItem extends ItemPlace {
  readonly hash: string;
  readonly print: FilePrint;
}

/**
 * The print of a file.
 */
export const printOf = (info: FileSystem.File.Info): FilePrint => {
  return Struct.pick(info, ['ino', 'mtime', 'size']);
};

/**
 * Whether a file is still what it was when an item was made of it.
 */
export const isUnchanged = (item: FolderItem, info: FileSystem.File.Info) => {
  return Equal.equals(item.print, printOf(info));
};

/**
 * The item already made of the file at a place, none where the file is another by now.
 */
export const knownItem = (known: readonly FolderItem[], { file }: ItemPlace, info: FileSystem.File.Info): Option.Option<FolderItem> => {
  return Array.findFirst(known, (item) => {
    return item.file === file && isUnchanged(item, info);
  });
};

/**
 * The items a folder did not hold before, one whose content changed included.
 */
export const newItems = (items: readonly FolderItem[], before: readonly FolderItem[]) => {
  return Array.filter(items, ({ hash, name }) => {
    return !Array.some(before, (known) => {
      return known.hash === hash && known.name === name;
    });
  });
};
