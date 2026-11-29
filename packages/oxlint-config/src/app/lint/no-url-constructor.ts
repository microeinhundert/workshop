import { defineRule } from 'vite-plus/lint/plugins';

import { globalReferences, isReferenceTo } from '../../shared/lib/references.ts';

/**
 * The global `URL` class, however a reference reaches it (`URL`, `globalThis.URL`, `window.URL`, a `const` alias).
 */
const URL_CLASS = ['URL'];

/**
 * The static methods of the global `URL` class that parse an address, as the constructor does.
 */
const PARSING_METHODS = ['URL.canParse', 'URL.parse'];

/**
 * Bans parsing or building a `URL` with the platform's constructor, `URL.parse` or `URL.canParse`. The constructor
 * throws on an invalid address; `Url.fromString` and `Url.make` of `effect/http` return the failure as a `Result`
 * instead, and `UrlParams` builds the query.
 */
export const noUrlConstructor = defineRule({
  create: (context) => {
    const references = globalReferences(context.sourceCode);

    return {
      CallExpression: (node) => {
        if (!isReferenceTo(references, node.callee, PARSING_METHODS)) {
          return;
        }

        context.report({
          messageId: 'urlConstructor',
          node,
        });
      },
      NewExpression: (node) => {
        if (!isReferenceTo(references, node.callee, URL_CLASS)) {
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
