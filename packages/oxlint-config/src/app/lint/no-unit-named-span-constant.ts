import { Boolean, Function, Match, Option, Predicate } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { unwrapSyntax } from '../../shared/lib/typed-wrappers.ts';

/**
 * A constant name that ends in a unit of time, after an underscore: `DEFAULT_DEBOUNCE_MILLIS`, `POLL_INTERVAL_MS`.
 */
const UNIT_NAMED = /_(?:MILLIS|MILLISECONDS|MS|SECONDS|MINUTES|HOURS|DAYS)$/u;

/**
 * Whether an expression is written with number literals alone: a number, a signed number, or arithmetic over them
 * (`60 * 1000`), looking through `as` and `satisfies`.
 */
const isNumeric = (expression: ESTree.Node): boolean => {
  return Match.value(unwrapSyntax(expression)).pipe(
    Match.discriminator('type')('Literal', ({ value }) => {
      return Predicate.isNumber(value);
    }),
    Match.discriminator('type')('UnaryExpression', ({ argument }) => {
      return isNumeric(argument);
    }),
    Match.discriminator('type')('BinaryExpression', ({ left, right }) => {
      return Boolean.every([isNumeric(left), isNumeric(right)]);
    }),
    Match.orElse(Function.constFalse),
  );
};

/**
 * Whether a declarator sits in a `const` declaration at the top of the module, exported or not.
 */
const isModuleConstant = (declarator: ESTree.VariableDeclarator): boolean => {
  const declaration = declarator.parent;

  if (declaration.type !== 'VariableDeclaration' || declaration.kind !== 'const') {
    return false;
  }

  const holder = declaration.parent;

  return Match.value(holder).pipe(
    Match.discriminator('type')('Program', Function.constTrue),
    Match.discriminator('type')('ExportNamedDeclaration', ({ parent }) => {
      return parent.type === 'Program';
    }),
    Match.orElse(Function.constFalse),
  );
};

/**
 * Requires a span of time to be held as a `Duration`: a module `const` whose name ends in a unit of time (`_MILLIS`,
 * `_MS`, `_SECONDS`, `_MINUTES`, `_HOURS`, `_DAYS`) and whose value is a number is reported. Write the constant as a
 * `Duration` (`const DEBOUNCE = Duration.millis(60_000)`), named for what it spans, and convert at the boundary that
 * needs a number (`Duration.toMillis`). A value that is no span, such as an instant, is named without a unit suffix.
 */
export const noUnitNamedSpanConstant = defineRule({
  create: (context) => {
    return {
      VariableDeclarator: (node) => {
        if (node.id.type !== 'Identifier' || !UNIT_NAMED.test(node.id.name)) {
          return;
        }

        if (!isModuleConstant(node) || !Option.exists(Option.fromNullishOr(node.init), isNumeric)) {
          return;
        }

        context.report({
          data: {
            name: node.id.name,
          },
          messageId: 'numericSpan',
          node: node.id,
        });
      },
    };
  },
  meta: {
    docs: {
      description: 'Require a span of time held in a module constant to be a `Duration`, not a number named for a unit.',
    },
    messages: {
      numericSpan: '`{{name}}` holds a number named for a unit of time. Hold the span as a `Duration` (`Duration.seconds(60)`), named for what it spans, and convert it where a number is needed (`Duration.toMillis`).',
    },
    type: 'suggestion',
  },
});
