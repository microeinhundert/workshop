import { Array, Match, Option } from 'effect';
import { defineRule, type ESTree, type SourceCode } from 'vite-plus/lint/plugins';

import { isMemberNamed } from '../../shared/lib/member-name.ts';
import { resolveVariable } from '../../shared/lib/scope.ts';

/**
 * The static methods of `URL` that parse an address, as the constructor does.
 */
const PARSING_METHODS = ['canParse', 'parse'];

/**
 * Whether an identifier is the global of that name rather than a local binding of it.
 */
const isGlobalIdentifier = (sourceCode: SourceCode, expression: ESTree.Expression, name: string): boolean => {
  if (expression.type !== 'Identifier' || expression.name !== name) {
    return false;
  }

  if (sourceCode.isGlobalReference(expression)) {
    return true;
  }

  return !Option.exists(resolveVariable(sourceCode, expression), (variable) => {
    return Array.isReadonlyArrayNonEmpty(variable.defs);
  });
};

/**
 * Whether an expression is the global `URL` class, written as `URL` or `globalThis.URL`.
 */
const isGlobalUrl = (sourceCode: SourceCode, expression: ESTree.Expression): boolean => {
  return Match.value(expression).pipe(
    Match.discriminator('type')('MemberExpression', (member) => {
      return isGlobalIdentifier(sourceCode, member.object, 'globalThis') && isMemberNamed(member, 'URL');
    }),
    Match.orElse((identifier) => {
      return isGlobalIdentifier(sourceCode, identifier, 'URL');
    }),
  );
};

/**
 * Whether a call target is one of the parsing methods of the global `URL` class.
 */
const isUrlParsingCall = (sourceCode: SourceCode, callee: ESTree.Expression): boolean => {
  if (callee.type !== 'MemberExpression' || !isGlobalUrl(sourceCode, callee.object)) {
    return false;
  }

  return Array.some(PARSING_METHODS, (method) => {
    return isMemberNamed(callee, method);
  });
};

/**
 * Bans parsing or building a `URL` with the platform's constructor, `URL.parse` or `URL.canParse`. The constructor
 * throws on an invalid address; `Url.fromString` and `Url.make` of `effect/http` return the failure as a `Result`
 * instead, and `UrlParams` builds the query.
 */
export const noUrlConstructor = defineRule({
  create: (context) => {
    return {
      CallExpression: (node) => {
        if (!isUrlParsingCall(context.sourceCode, node.callee)) {
          return;
        }

        context.report({
          messageId: 'urlConstructor',
          node,
        });
      },
      NewExpression: (node) => {
        if (!isGlobalUrl(context.sourceCode, node.callee)) {
          return;
        }

        context.report({
          messageId: 'urlConstructor',
          node,
        });
      },
    };
  },
  meta: {
    docs: {
      description: 'Disallow the URL constructor; parse and build URLs with Url and UrlParams of effect/http.',
    },
    messages: {
      urlConstructor: 'Replace `new URL(…)`, `URL.parse` and `URL.canParse` with `Url.fromString(url, base)` or `Url.make(url, params, hash)` of `effect/http`, which return a `Result` instead of throwing; build a query with `UrlParams`.',
    },
    type: 'problem',
  },
});
