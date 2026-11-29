import { failureModuleName } from '#src/app/lint/failure-module-name.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * A tagged error class, as a failures module defines one.
 */
const TAGGED_ERROR = "import { Schema } from 'effect'; export class NoteMissing extends Schema.TaggedError<NoteMissing>()('NoteMissing', { message: Schema.String }) {}";

ruleTester.run('studio/failure-module-name', failureModuleName, {
  invalid: [
    {
      code: TAGGED_ERROR,
      errors: [
        {
          messageId: 'errorClassOutsideFailureModule',
        },
      ],
      filename: 'src/features/notes/model/note-errors.ts',
      name: 'a tagged error class in a module of another suffix',
    },
    {
      code: "import { Data } from 'effect'; class Unreachable extends Data.TaggedError('Unreachable')<{}> {}",
      errors: [
        {
          messageId: 'errorClassOutsideFailureModule',
        },
      ],
      filename: 'src/features/notes/lib/note-sync.ts',
      name: 'a data error class beside the code that fails with it',
    },
    {
      code: "import * as S from 'effect/Schema'; export class NoteInvalid extends S.Error<NoteInvalid>()({ message: S.String }) {}",
      errors: [
        {
          messageId: 'errorClassOutsideFailureModule',
        },
      ],
      filename: 'tests/helpers/note-fixtures.ts',
      name: 'an error class through a namespace import of a subpath, in a test helper',
    },
  ],
  valid: [
    {
      code: TAGGED_ERROR,
      filename: 'src/features/notes/model/note-failures.ts',
      name: 'a tagged error class in its failures module',
    },
    {
      code: "import { Schema } from 'effect'; export class Note extends Schema.TaggedClass<Note>()('Note', { title: Schema.String }) {}",
      filename: 'src/features/notes/model/note.ts',
      name: 'a tagged class that is not an error',
    },
    {
      code: 'const Schema = { TaggedError: () => Object }; class Local extends Schema.TaggedError() {}',
      filename: 'src/features/notes/model/note.ts',
      name: 'a local object of the same name',
    },
  ],
});
