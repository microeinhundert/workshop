import * as effect from 'effect';
import { Array, HashSet, Option, pipe, Predicate, String } from 'effect';

/**
 * A quoted `Module.name` of a source, the form the rules list the Effect API they follow in.
 */
export const QUOTED_NAME = /'([A-Z][A-Za-z]*\.[A-Za-z]\w*)'/gu;

/**
 * The quoted names that are no member of the installed Effect on purpose: a prefix a rule matches
 * (`Effect.run` for `runPromise`, `runFork`), a type, a class a rule follows through `new` (the
 * helper tables hold functions alone), or a global of the language that shares a module's name.
 */
export const NOT_MEMBERS = HashSet.make(
  'Array.NonEmptyReadonlyArray',
  'Array.from',
  'Effect.fork',
  'Effect.run',
  'Option.Option',
  'PlatformError.SystemError',
  'Predicate.Predicate',
  'Predicate.Refinement',
  'Record.ReadonlyRecord',
  'Result.Result',
  'Schema.JsonArray',
  'Schema.Type',
  'String.raw',
);

/**
 * Whether a name is a module `effect` exports.
 */
const isModuleName = (name: string): name is keyof typeof effect => {
  return Predicate.hasProperty(effect, name);
};

/**
 * Whether a quoted name is a member of no module of `effect` that exports the name's module: the module exists, the
 * name is not one that is no member on purpose, and the module lacks the member.
 */
const isUnknownMember = (name: string): boolean => {
  const parts = pipe(name, String.split('.'));

  return (
    !HashSet.has(NOT_MEMBERS, name) &&
    pipe(
      Option.all({
        exported: pipe(
          Array.head(parts),
          Option.filter(isModuleName),
          Option.map((module) => {
            return effect[module];
          }),
        ),
        member: Array.get(parts, 1),
      }),
      Option.exists(({ exported, member }) => {
        return !Predicate.hasProperty(exported, member);
      }),
    )
  );
};

/**
 * The `Module.name` strings a source quotes whose module `effect` exports, that the module does not export: a name that
 * Effect 4 dropped or renamed (`Effect.timeoutTo`), which a rule would list in vain.
 */
export const unknownEffectMembers = (source: string): readonly string[] => {
  return pipe(
    Array.fromIterable(String.matchAll(source, QUOTED_NAME)),
    Array.flatMap((found) => {
      return pipe(Array.get(found, 1), Option.filter(isUnknownMember), Option.toArray);
    }),
  );
};
