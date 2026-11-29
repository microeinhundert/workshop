import { Function, HashSet, Match, Option } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { isMemberNamed } from '../../shared/lib/member-name.ts';
import { importedPath, packageImports, type PackageImports } from '../../shared/lib/module-imports.ts';
import { qualifiedMemberName } from '../../shared/lib/qualified-member.ts';

/**
 * The package whose `Effect` module defines `Effect.fn`.
 */
const EFFECT = 'effect';

/**
 * The function constructors of `Effect`, by their qualified names.
 */
const FN_CONSTRUCTORS = HashSet.make('Effect.fn', 'Effect.fnUntraced');

/**
 * Whether a callee is `Effect.fn` or `Effect.fnUntraced`, read through an import of `effect` or written as
 * `Effect.fn`.
 */
const isFnConstructor = (imports: PackageImports, callee: ESTree.Node): boolean => {
  const name = Option.orElse(importedPath(imports, callee), () => {
    return qualifiedMemberName(callee);
  });

  return Option.exists(name, (qualified) => {
    return HashSet.has(FN_CONSTRUCTORS, qualified);
  });
};

/**
 * Whether an expression is a function built by `Effect.fn`: `Effect.fn('Owner.name')(function* …)` or
 * `Effect.fn(function* …)`.
 */
const isEffectFn = (imports: PackageImports, node: ESTree.Expression): boolean => {
  return Match.value(node).pipe(
    Match.discriminator('type')('CallExpression', ({ callee }) => {
      if (isFnConstructor(imports, callee)) {
        return true;
      }

      return callee.type === 'CallExpression' && isFnConstructor(imports, callee.callee);
    }),
    Match.orElse(Function.constFalse),
  );
};

/**
 * Bans `.pipe` on a function built by `Effect.fn`: that function has no `.pipe`, so the call is a type error and throws
 * at runtime. `Effect.fn` takes its combinators as extra arguments after the body
 * (`Effect.fn('Mailer.send')(function* …, Effect.mapError(toMailerError))`), and they apply to each call's effect
 * inside its span.
 */
export const noEffectFnPipe = defineRule({
  create: (context) => {
    const imports = packageImports(context.sourceCode.ast, EFFECT);

    return {
      MemberExpression: (node) => {
        if (!isMemberNamed(node, 'pipe') || !isEffectFn(imports, node.object)) {
          return;
        }

        context.report({
          messageId: 'fnPipe',
          node,
        });
      },
    };
  },
  meta: {
    docs: {
      description: 'Disallow `.pipe` on an `Effect.fn` function; pass its combinators as extra arguments.',
    },
    messages: {
      fnPipe:
        "Pass these combinators to `Effect.fn` as extra arguments after the body (`Effect.fn('Owner.name')(function* …, Effect.mapError(toFailure))`), so they apply to each call's effect inside its span. The function `Effect.fn` returns has no `.pipe`: calling it is a type error and throws at runtime.",
    },
    type: 'problem',
  },
});
