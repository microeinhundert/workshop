import { noStaleFileSystemStandIn } from '#src/app/lint/no-stale-file-system-stand-in.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The diagnostic of a core method replaced without the methods derived from it.
 */
const STALE = {
  messageId: 'stale',
};

ruleTester.run('house/no-stale-file-system-stand-in', noStaleFileSystemStandIn, {
  invalid: [
    {
      code: 'const failing = { ...fileSystem, readFile: () => Effect.fail(refused) };',
      errors: [
        {
          message:
            'This replaces `readFile`, but the spread keeps `readFileString` on the file system it copies, which never calls the replacement, so a test can pass without reaching it. Build the stand-in with `overridingFileSystem(fileSystem, { readFile })` of `@microeinhundert/test-kit`, which rebuilds what reads the method; a package out of its reach gives `readFileString` itself.',
        },
      ],
      name: 'a read replaced alone',
    },
    {
      code: 'const scripted = FileSystem.FileSystem.of({ ...platform.fileSystem, open: (path) => opened(path) });',
      errors: [
        {
          data: {
            derived: 'sink` and `stream',
            method: 'open',
          },
          messageId: 'stale',
        },
      ],
      name: 'an open replaced on a member, which two methods derive from',
    },
    {
      code: 'const guarded = { ...fileSystem, readDirectoryEntries: listed, stat: looked };',
      errors: [STALE, STALE],
      name: 'two methods the glob reads',
    },
    {
      code: "import { FileSystem } from 'effect'; const scripted = FileSystem.make({ ...fileSystem, readFileString: () => Effect.fail(refused) });",
      errors: [
        {
          message: '`FileSystem.make` builds `readFileString` again over the core methods and drops the one given here. Override it over the result: `{ ...FileSystem.make({ … }), readFileString }`.',
        },
      ],
      name: 'a derived method given to make',
    },
    {
      code: "import { FileSystem } from 'effect'; const failing = FileSystem.make({ ...fileSystem, remove: () => Effect.fail(refused) });",
      errors: [
        {
          message: '`FileSystem.make` rebuilds the derived methods here for nothing: none of them reads `remove`, so those the spread holds are as good. Write the object alone: `FileSystem.FileSystem.of({ ...fileSystem, … })`.',
        },
      ],
      name: 'a make over a spread whose override no derived method reads',
    },
    {
      code: "import { FileSystem } from 'effect'; const failing = FileSystem.make({ ...fileSystem, remove: removed, rename: renamed });",
      errors: [
        {
          data: {
            methods: 'remove` and `rename',
          },
          messageId: 'needless',
        },
      ],
      name: 'a make over a spread with two such overrides',
    },
  ],
  valid: [
    {
      code: "import { FileSystem } from 'effect'; const failing = FileSystem.make({ ...fileSystem, readFile: () => Effect.fail(refused), remove: removed });",
      name: 'a make over a spread that replaces a method a derived one reads, which make rebuilds',
    },
    {
      code: "import { FileSystem } from 'effect'; const scripted = FileSystem.make({ ...METHODS, remove: removed });",
      name: 'a make over another object, which is no file system yet',
    },
    {
      code: "import { FileSystem } from 'effect'; const scripted = FileSystem.make({ ...fileSystem, ...overrides, remove: removed });",
      name: 'a make over a second spread, which may hold a method a derived one reads',
    },
    {
      code: "import { FileSystem } from 'effect'; const scripted = FileSystem.make({ ...fileSystem, [method]: scripted, remove: removed });",
      name: 'a make over a computed key, which may be a method a derived one reads',
    },
    {
      code: "import { overridingFileSystem } from '@microeinhundert/test-kit'; const failing = overridingFileSystem(fileSystem, { readFile: () => Effect.fail(refused) });",
      name: 'the kit’s helper',
    },
    {
      code: 'const failing = { ...fileSystem, readFileString: () => Effect.fail(refused) };',
      name: 'a derived method overridden itself',
    },
    {
      code: 'const failing = { ...fileSystem, remove: () => Effect.fail(refused) };',
      name: 'a core method no derived one reads',
    },
    {
      code: "import { FileSystem } from 'effect'; const untyped = { ...fileSystem, glob: FileSystem.make({ ...fileSystem, readDirectoryEntries }).glob, readDirectoryEntries };",
      name: 'a core method with the method derived from it',
    },
    {
      code: 'const settings = { ...defaults, open: true };',
      name: 'another object',
    },
  ],
});
