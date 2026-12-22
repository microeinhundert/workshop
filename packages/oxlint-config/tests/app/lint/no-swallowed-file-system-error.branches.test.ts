import { Array } from 'effect';

import { noSwallowedFileSystemError } from '#src/app/lint/no-swallowed-file-system-error.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * A read whose failure the given handler handles, in a file that imports `isMissing`, `refuse`, `report` and `toText`.
 */
const readWith = (handler: string) => {
  return `import { isMissing, refuse, report, toText } from './failures.ts'; const text = fileSystem.readFileString(file).pipe(Effect.catch(${handler}));`;
};

// A step that makes an effect of any value leaves nothing that can fail, whatever made the value.
ruleTester.run('house/no-swallowed-file-system-error', noSwallowedFileSystemError, {
  invalid: Array.map(
    [
      "(error) => Match.value(error).pipe(Match.when(isMissing, () => ''), Match.orElse(() => report(error)), Effect.succeed)",
      "(error) => Match.value(error).pipe(Match.tag('NotFound', () => ''), Match.orElse((other) => report(other)), Effect.succeed)",
      "(error) => pipe(isMissing(error), Boolean.match({ onFalse: () => report(error), onTrue: () => '' }), Effect.succeed)",
      "(error) => pipe(isMissing(error), Option.match({ onNone: () => report(error), onSome: () => '' }), Effect.logWarning)",
      '(error) => pipe(error, Effect.succeed, Effect.map(toText))',
      '(error) => pipe(error, Effect.succeed, Effect.asVoid)',
      '(error) => pipe(report(error), Effect.logWarning, Effect.asVoid)',
      '(error) => pipe(report(error), Effect.succeed, Effect.map((text) => text.trim()))',
      '(error) => pipe(report(error), Effect.succeedSome)',
      "(error) => Option.match({ onNone: () => Effect.succeed(''), onSome: () => Effect.succeed('none') })(isMissing(error))",
      "(error) => pipe(error, Match.typeTags()({ NotFound: () => Effect.succeed(''), Unknown: () => Effect.succeed('none') }))",
      "(error) => pipe(error, Match.valueTags({ NotFound: () => Effect.succeed(''), Unknown: () => Effect.succeed('none') }))",
    ],
    (handler) => {
      return {
        code: readWith(handler),
        errors: [
          {
            messageId: 'swallowedFileSystemError',
          },
        ],
        name: `a handler that makes an effect of a value: ${handler}`,
      };
    },
  ),
  valid: [],
});

// Reported before the rule read the branches of a match, so these fail for no part of it.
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
    ],
    (handler) => {
      return {
        code: readWith(handler),
        errors: [
          {
            messageId: 'swallowedFileSystemError',
          },
        ],
        name: `a pin, not a proof: a match of which no branch fails again: ${handler}`,
      };
    },
  ),
  valid: [],
});

ruleTester.run('house/no-swallowed-file-system-error', noSwallowedFileSystemError, {
  invalid: Array.map(["(error) => report(error).pipe(Effect.map(() => ''))", "(error) => report(error).pipe(Effect.map(Function.constant('')))", "(error) => Effect.map(report(error), () => '')"], (handler) => {
    return {
      code: readWith(handler),
      errors: [
        {
          messageId: 'swallowedFileSystemError',
        },
      ],
      name: `a handler that maps the value away: ${handler}`,
    };
  }),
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
      "(error) => pipe(error, Match.typeTags()({ NotFound: () => Effect.succeed(''), Unknown: () => refuse(error) }))",
      "(error) => Option.match(isMissing(error), { onNone: () => refuse(error), onSome: () => Effect.succeed('') })",
      "(error) => isMissing(error).pipe(Option.match({ onNone: () => refuse(error), onSome: () => Effect.succeed('') }))",
      "(error) => Boolean.match(isMissing(error), { onFalse: () => refuse(error), onTrue: () => Effect.succeed('') })",
      "(error) => Ordering.match(compare(error), { onEqual: () => Effect.succeed(''), onGreaterThan: () => refuse(error), onLessThan: () => Effect.succeed('') })",
      "(error) => DateTime.match(timeOf(error), { onUtc: () => refuse(error), onZoned: () => Effect.succeed('') })",
      "(error) => Duration.match(lengthOf(error), { onInfinity: () => refuse(error), onMillis: () => Effect.succeed(''), onNanos: () => Effect.succeed('') })",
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
