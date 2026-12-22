import { Array } from 'effect';

import { noSwallowedFileSystemError } from '#src/app/lint/no-swallowed-file-system-error.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * A read whose failure the given handler handles, in a file that imports `isMissing`, `refuse`, `report` and `toText`.
 */
const readWith = (handler: string) => {
  return `import { isMissing, refuse, report, toText } from './failures.ts'; const text = fileSystem.readFileString(file).pipe(Effect.catch(${handler}));`;
};

ruleTester.run('house/no-swallowed-file-system-error', noSwallowedFileSystemError, {
  invalid: Array.map(
    [
      "(error) => Match.value(error).pipe(Match.when(isMissing, () => Effect.succeed('')), Match.orElse(() => Effect.succeed('none')))",
      "(error) => Match.value(error).pipe(Match.when(isMissing, () => Effect.succeed('')), Match.orElse(() => report(error).pipe(Effect.as(''))))",
      "(error) => pipe(error, Match.value, Match.when(isMissing, () => Effect.succeed('')), Match.orElse(() => Effect.succeed('none')))",
      "(error) => Match.valueTags(error, { NotFound: () => Effect.succeed(''), Unknown: () => Effect.succeed('none') })",
      "(error) => Option.match(isMissing(error), { onNone: () => Effect.succeed(''), onSome: Effect.succeed })",
      "(error) => Boolean.match(isMissing(error), { onFalse: () => Effect.succeed('none'), onTrue: () => Effect.succeed('') })",
      "(error) => isMissing(error).pipe(Option.match({ onNone: () => Effect.succeed('none'), onSome: Function.constant(Effect.succeed('')) }))",
      '() => Match.value(kind).pipe(Match.when(isMissing, () => refuse(file)), Match.orElse(() => refuse(folder)))',
      "(error) => report(error).pipe(Effect.map(() => ''))",
      "(error) => report(error).pipe(Effect.map(Function.constant('')))",
      "(error) => Effect.map(report(error), () => '')",
    ],
    (handler) => {
      return {
        code: readWith(handler),
        errors: [
          {
            messageId: 'swallowedFileSystemError',
          },
        ],
        name: `a handler of which no branch fails again: ${handler}`,
      };
    },
  ),
  valid: Array.map(
    [
      "(error) => Match.value(error).pipe(Match.when(isMissing, () => Effect.succeed('')), Match.orElse(() => refuse(error)))",
      "(error) => Match.value(error).pipe(Match.when(isMissing, () => refuse(error)), Match.orElse(() => Effect.succeed('')))",
      "(error) => Match.value(error).pipe(Match.when(isMissing, () => Effect.succeed('')), Match.orElse(refuse))",
      "(error) => Match.value(error).pipe(Match.tag('NotFound', () => Effect.succeed('')), Match.tag('Unknown', () => refuse(error)), Match.exhaustive)",
      "(error) => Match.value(error).pipe(Match.discriminator('kind')('missing', () => Effect.succeed('')), Match.discriminator('kind')('other', () => refuse(error)), Match.exhaustive)",
      "(error) => Match.value(error).pipe(Match.tagsExhaustive({ NotFound: () => Effect.succeed(''), Unknown: (cause) => refuse(cause) }))",
      "(error) => pipe(error, Match.value, Match.when(isMissing, () => Effect.succeed('')), Match.orElse(() => refuse(error)))",
      "(error) => Match.valueTags(error, { NotFound: () => Effect.succeed(''), Unknown: () => refuse(error) })",
      "(error) => Option.match(isMissing(error), { onNone: () => refuse(error), onSome: () => Effect.succeed('') })",
      "(error) => isMissing(error).pipe(Option.match({ onNone: () => refuse(error), onSome: () => Effect.succeed('') }))",
      "(error) => Boolean.match(isMissing(error), { onFalse: () => refuse(error), onTrue: () => Effect.succeed('') })",
      "(error) => pipe(isMissing(error), Boolean.match({ onFalse: Function.constant(refuse(error)), onTrue: () => Effect.succeed('') }))",
      "(error) => Effect.gen(function* () { yield* report(error); return yield* Match.value(error).pipe(Match.when(isMissing, () => Effect.succeed('')), Match.orElse(() => refuse(error))); })",
      '(error) => refuse(error).pipe(Effect.asVoid)',
      '(error) => refuse(error).pipe(Effect.map(toText))',
      '(error) => refuse(error).pipe(Effect.map((text) => text.trim()))',
      '(error) => Effect.asVoid(refuse(error))',
      '(error) => Effect.map(refuse(error), toText)',
    ],
    (handler) => {
      return {
        code: readWith(handler),
        name: `a handler that fails again where the imported function does: ${handler}`,
      };
    },
  ),
});
