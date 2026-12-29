import { thrownError } from '@microeinhundert/effect-kit';
import { Array, Option, pipe, Predicate, String } from 'effect';

/**
 * An import of the configuration that Node refused because the module it names does
 * not export the name: the module as the import wrote it and the missing name.
 */
export interface MissingExport {
  readonly module: string;
  readonly name: string;
}

/**
 * The message of Node's refusal of an import whose module lacks the imported name.
 */
const MISSING_EXPORT = /^The requested module '(?<module>[^']+)' does not provide an export named '(?<name>[^']+)'$/u;

/**
 * The import a load failure refused for a missing export, where
 * `cause` is Node's `SyntaxError` for one; none for any other failure.
 */
export const missingExport = (cause: unknown): Option.Option<MissingExport> => {
  return pipe(
    thrownError(cause),
    Option.filter(({ name }) => {
      return name === 'SyntaxError';
    }),
    Option.flatMap(({ message }) => {
      return String.match(message, MISSING_EXPORT);
    }),
    Option.flatMapNullishOr((match) => {
      return match.groups;
    }),
    Option.flatMap((groups) => {
      return Option.all({
        module: Option.fromNullishOr(groups.module),
        name: Option.fromNullishOr(groups.name),
      });
    }),
  );
};

/**
 * The starts of V8's refusals of a module's syntax in a file Node takes for CommonJS:
 * an `import`, an `export`, `import.meta` and an `await` outside a function.
 */
const MODULE_SYNTAX_REFUSALS = ['Cannot use import statement outside a module', "Unexpected token 'export'", "Cannot use 'import.meta' outside a module", 'await is only valid in async functions'];

/**
 * Whether a load failed because Node read a file with the syntax of a module as CommonJS.
 */
export const isModuleSyntaxRefusal = (cause: unknown): boolean => {
  return pipe(
    thrownError(cause),
    Option.filter(({ name }) => {
      return name === 'SyntaxError';
    }),
    Option.exists(({ message }) => {
      return Array.some(MODULE_SYNTAX_REFUSALS, (refusal) => {
        return String.startsWith(message, refusal);
      });
    }),
  );
};

/**
 * The texts of the failures a swapped bundle causes: V8's report of reading `bind` of an `undefined`
 * export, which only a chunk that lacks what its importer expects leaves (a bug in a configuration
 * reads other properties, or a `null`), and Effect's `Fiber.runLoop: Not a valid effect`.
 */
const SWAPPED_BUNDLE_MARKS = ["Cannot read properties of undefined (reading 'bind')", 'Fiber.runLoop: Not a valid effect'];

/**
 * The text of a load failure: an `Error`'s message, or the string itself, which is how Effect's runtime rejects an
 * import that ends in its `runLoop` defect; none for any other value.
 */
const failureText = (cause: unknown): Option.Option<string> => {
  return pipe(
    thrownError(cause),
    Option.map(({ message }) => {
      return message;
    }),
    Option.orElse(() => {
      return Option.liftPredicate(cause, Predicate.isString);
    }),
  );
};

/**
 * Whether a load failure has the form of a bundle swapped under the running load: a module of one build calls into
 * another build's chunk that lacks what it expects, which Node reports as a `TypeError` reading `bind` of nothing or
 * as Effect's `Fiber.runLoop: Not a valid effect`, which reaches the import as an `Error` or as a bare string.
 */
export const isSwappedBundle = (cause: unknown): boolean => {
  return Option.exists(failureText(cause), (text) => {
    return Array.some(SWAPPED_BUNDLE_MARKS, (mark) => {
      return String.includes(text, mark);
    });
  });
};
