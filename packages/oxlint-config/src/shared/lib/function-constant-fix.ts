import { Array, Function, Option, pipe, String } from 'effect';
import type { Context, ESTree, Fixer } from 'vite-plus/lint/plugins';

import { effectModuleImport } from './effect-module-imports.ts';
import type { FunctionLike } from './local-definitions.ts';

/**
 * What the rule reports about a function: the helper that replaces it and the value the function returns, none for an
 * empty body.
 */
export interface Reported {
  readonly helper: string;
  readonly returned: Option.Option<ESTree.Expression>;
}

/**
 * The helpers reported but never fixed: `Function.constant([])` and `Function.constant({})` hand every caller one shared
 * array or object where the function made a fresh one per call, which a caller may mutate, so only a person can tell
 * whether the change is safe.
 */
const SHARED_VALUE_HELPERS: readonly string[] = ['Function.constant([])', 'Function.constant({})'];

/**
 * The code that replaces the function, with the `Function` module of `effect` written as `name`: `constant` of the
 * returned value's own text for `Function.constant(value)`, the helper itself otherwise.
 */
const replacementText = (context: Context, { helper, returned }: Reported, name: string): string => {
  const constantValue = Option.filter(returned, () => {
    return helper === 'Function.constant(value)';
  });

  if (Option.isSome(constantValue)) {
    return `${name}.constant(${context.sourceCode.getText(constantValue.value)})`;
  }

  return pipe(helper, String.replace('Function.', `${name}.`));
};

/**
 * The fix that writes the helper in place of the function and adds the import of `Function` it needs; none for a shared
 * array or object (`SHARED_VALUE_HELPERS`), for a function holding a comment, which the fix would drop, and where the
 * name `Function` is bound to something else where the function is or imported as a type only
 * (`effectModuleImport`).
 */
export const functionConstantFix = (context: Context, node: FunctionLike, reported: Reported) => {
  return (fixer: Fixer) => {
    if (Array.contains(SHARED_VALUE_HELPERS, reported.helper) || Array.isReadonlyArrayNonEmpty(context.sourceCode.getCommentsInside(node))) {
      return null;
    }

    return Option.match(effectModuleImport(context.sourceCode, node, 'Function'), {
      onNone: Function.constNull,
      onSome: ({ imports, name }) => {
        return [fixer.replaceText(node, replacementText(context, reported, name)), ...imports(fixer)];
      },
    });
  };
};
