import { isReferenceTo, packageReferences } from '@microeinhundert/oxlint-config/rule-kit/references.ts';
import { pipe, String } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

/**
 * The modules the rule checks: those of a `client/` folder, where a feature's command and query helpers live.
 */
const CLIENT_MODULE = /(?:^|\/)client\/[^/]+\.ts$/u;

/**
 * The combinators that drop a failure or a whole cause unseen.
 */
const DROPPING_COMBINATORS = ['Effect.ignore', 'Effect.ignoreCause'];

/**
 * Whether a node reads a value rather than declares a name: a member, or an identifier that is called or given to a
 * call (`ignore`, `effect.pipe(ignore)`).
 */
const isRead = (node: ESTree.Node): boolean => {
  return node.type === 'MemberExpression' || node.parent?.type === 'CallExpression';
};

/**
 * Bans a bare `Effect.ignore` and `Effect.ignoreCause` in a module of a `client/` folder. `house/no-silent-command-failure`
 * sees only the code inside a command, and a command runs the helpers of its feature's `client/` modules, which it
 * imports and the rule does not follow, so a defect could end the command unseen. The helpers log the event with the
 * failure's tag, then drop it (`ignoreLogged`, `ignoreCauseLogged` of `#src/shared/lib/logged-failures.ts`), so only the
 * Site, which has them, enables the rule.
 */
export const noBareIgnoreInClientModule = defineRule({
  create: (context) => {
    if (!CLIENT_MODULE.test(pipe(context.filename, String.replaceAll('\\', '/')))) {
      return {};
    }

    const effectImports = packageReferences(context.sourceCode, 'effect');

    /**
     * Reports a bare ignore.
     */
    const check = (node: ESTree.Node) => {
      if (!isRead(node) || !isReferenceTo(effectImports, node, DROPPING_COMBINATORS)) {
        return;
      }

      context.report({
        messageId: 'bareIgnore',
        node,
      });
    };

    return {
      Identifier: check,
      MemberExpression: check,
    };
  },
  meta: {
    docs: {
      description: 'Disallow a bare `Effect.ignore` or `Effect.ignoreCause` in a `client/` module, whose helpers the commands run.',
    },
    messages: {
      bareIgnore:
        'A bare `Effect.ignore` or `Effect.ignoreCause` drops a failure, or a defect, unseen, and a command runs the helpers of this module. Use `ignoreLogged` or `ignoreCauseLogged` of `#src/shared/lib/logged-failures.ts`, which log the event with the failure, then drop it.',
    },
    type: 'problem',
  },
});
