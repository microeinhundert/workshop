import { noUntypedFolderWalk } from '#src/app/lint/no-untyped-folder-walk.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The diagnostic of an entry whose type `stat` is asked for.
 */
const STAT = {
  messageId: 'statPerEntry',
};

/**
 * The diagnostic of a listing whose entries may be `Unknown`.
 */
const RAW = {
  messageId: 'rawEntries',
};

/**
 * A generator that lists a folder and runs the given code over its names.
 */
const listing = (body: string): string => {
  return `import { Effect, FileSystem } from 'effect'; const files = Effect.gen(function* () { const fileSystem = yield* FileSystem.FileSystem; const names = yield* fileSystem.readDirectory(folder); ${body} });`;
};

ruleTester.run('house/no-untyped-folder-walk', noUntypedFolderWalk, {
  invalid: [
    {
      code: listing("return yield* Effect.filter(names, (name) => Effect.map(fileSystem.stat(join(folder, name)), (info) => info.type === 'File'), { concurrency: 8 });"),
      errors: [
        {
          message:
            'This asks `stat` for the type of each entry of a listing. `stat` follows a symbolic link, so it fails on a dangling one, leaves the folder through a link and loops on a link to a folder above. `folderEntries(folder)` of `@microeinhundert/effect-kit` lists each entry with its own type, `filesBelow(folder)` lists the files below a folder, and `filesAndLinksBelow(folder)` the links too, for a caller that clears the folder.',
        },
      ],
      name: 'a filter that asks stat for the type of each entry',
    },
    {
      code: listing("return yield* Effect.filter(names, Effect.fnUntraced(function* (name) { const info = yield* fileSystem.stat(join(folder, name)).pipe(Effect.option); return Option.exists(info, ({ type }) => type === 'File'); }), { concurrency: 8 });"),
      errors: [STAT],
      name: 'a generator per entry, whose type is destructured',
    },
    {
      code: 'const entries = this.fileSystem.readDirectoryEntries(folder);',
      errors: [
        {
          message:
            '`readDirectoryEntries` may type an entry `Unknown`, where the file system does not say what it is, and a match on the types then drops the entry. List the folder with `folderEntries(folder)` of `@microeinhundert/effect-kit`, which looks at such an entry itself, or walk it with `filesBelow(folder)`, or with `filesAndLinksBelow(folder)` where the symbolic links count too, as for a caller that clears the folder.',
        },
      ],
      name: 'the platform’s own listing with types',
    },
    {
      code: 'const walked = fileSystem.readDirectoryEntries(folder).pipe(Effect.map(files));',
      errors: [RAW],
      name: 'the platform’s own listing, piped',
    },
  ],
  valid: [
    {
      code: listing('return yield* Effect.filter(names, (name) => Effect.map(absentWhenUnreadable(fileSystem.stat(join(folder, name, MARKER))), Option.isNone), { concurrency: 1 });'),
      name: 'a stat of a file that says whether it is there',
    },
    {
      code: listing('return yield* Effect.forEach(names, (name) => Effect.map(fileSystem.stat(join(folder, name)), (info) => info.mtime), { concurrency: 8 });'),
      name: 'the time of each entry, which a listing does not say',
    },
    {
      code: "const isFolder = (file) => Effect.map(fileSystem.stat(file), (info) => info.type === 'Directory');",
      name: 'the type of a path the caller names',
    },
    {
      code: listing("const info = yield* fileSystem.stat(folder); return info.type === 'Directory' ? names : [];"),
      name: 'the type of the listed folder itself',
    },
    {
      code: 'const scripted = FileSystem.FileSystem.of({ ...fileSystem, readDirectoryEntries: (folder) => fileSystem.readDirectoryEntries(folder).pipe(Effect.tap(record)) });',
      name: 'a stand-in that passes the listing on',
    },
    {
      code: 'const readDirectoryEntries = (folder) => fileSystem.readDirectoryEntries(folder).pipe(Effect.map(untyped)); const scripted = { ...fileSystem, readDirectoryEntries };',
      name: 'the method of a stand-in, bound to a const of its name first',
    },
    {
      code: "import { filesBelow } from '@microeinhundert/effect-kit'; const files = filesBelow(folder);",
      name: 'the walk of the kit',
    },
  ],
});
