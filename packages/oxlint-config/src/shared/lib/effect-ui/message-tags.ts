import { Array, Function, Match, Option, Predicate } from 'effect';
import type { Definition, ESTree, SourceCode } from 'vite-plus/lint/plugins';

import { memberName } from '../member-name.ts';
import { importedName } from '../module-imports.ts';
import type { IdentifierNode } from '../node-types.ts';
import { resolveVariable } from '../scope.ts';

/**
 * The binding of a component's messages: `NoteEditorMessage`, `HostMessage`.
 */
const MESSAGES_BINDING = /(?:Message|Messages)$/u;

/**
 * Whether a name is the name of a component's messages.
 */
const isMessagesName = (name: string): boolean => {
  return MESSAGES_BINDING.test(name);
};

/**
 * Whether a declaration imports a component's messages by name, under any local name:
 * `import { NoteMessage as Note } from './note.ts'`.
 */
const importsMessages = ({ node }: Definition): boolean => {
  return Match.value(node).pipe(
    Match.discriminator('type')('ImportSpecifier', (specifier) => {
      return Option.exists(importedName(specifier), isMessagesName);
    }),
    Match.orElse(Function.constFalse),
  );
};

/**
 * Whether an identifier reads a component's messages: its own name says so, or the import that declares it does.
 */
const isMessagesBinding = (sourceCode: SourceCode, identifier: IdentifierNode): boolean => {
  return (
    isMessagesName(identifier.name) ||
    Option.exists(resolveVariable(sourceCode, identifier), ({ defs }) => {
      return Array.some(defs, importsMessages);
    })
  );
};

/**
 * The tag a call constructs a message of, `Tag` of `NoteMessage.Tag(…)`; none for a call of anything else.
 */
const constructedTag = (sourceCode: SourceCode, call: ESTree.CallExpression): Option.Option<string> => {
  const { callee } = call;

  if (callee.type !== 'MemberExpression' || callee.object.type !== 'Identifier' || !isMessagesBinding(sourceCode, callee.object)) {
    return Option.none();
  }

  return memberName(callee);
};

/**
 * The tags of the messages an expression constructs: a call's own, or each branch's of a conditional.
 */
export const messageTags = (sourceCode: SourceCode, expression: ESTree.Node): readonly string[] => {
  return Match.value(expression).pipe(
    Match.withReturnType<readonly string[]>(),
    Match.discriminator('type')('ConditionalExpression', ({ alternate, consequent }) => {
      return Array.flatMap([consequent, alternate], (branch) => {
        return messageTags(sourceCode, branch);
      });
    }),
    Match.discriminator('type')('CallExpression', (call) => {
      return Option.toArray(constructedTag(sourceCode, call));
    }),
    Match.orElse(Function.constant([])),
  );
};

/**
 * The tags of the messages a statement returns, if it is a `return` of them.
 */
const statementTags = (sourceCode: SourceCode, statement: ESTree.Node): readonly string[] => {
  return Match.value(statement).pipe(
    Match.withReturnType<readonly string[]>(),
    Match.discriminator('type')('ReturnStatement', ({ argument }) => {
      if (Predicate.isNullish(argument)) {
        return [];
      }

      return messageTags(sourceCode, argument);
    }),
    Match.orElse(Function.constant([])),
  );
};

/**
 * The tags of the messages a function body returns: an expression body's own, or each top-level `return`'s.
 */
const bodyTags = (sourceCode: SourceCode, body: ESTree.Node): readonly string[] => {
  return Match.value(body).pipe(
    Match.withReturnType<readonly string[]>(),
    Match.discriminator('type')('BlockStatement', (block) => {
      return Array.flatMap(block.body, (statement) => {
        return statementTags(sourceCode, statement);
      });
    }),
    Match.orElse((expression) => {
      return messageTags(sourceCode, expression);
    }),
  );
};

/**
 * The tags of the messages a handler returns: its expression body, each branch of a conditional it returns, or each
 * `return` among its top-level statements.
 */
export const returnedTags = (sourceCode: SourceCode, handler: ESTree.Node): readonly string[] => {
  return Match.value(handler).pipe(
    Match.withReturnType<readonly string[]>(),
    Match.discriminator('type')('ArrowFunctionExpression', 'FunctionExpression', ({ body }) => {
      if (Predicate.isNullish(body)) {
        return [];
      }

      return bodyTags(sourceCode, body);
    }),
    Match.orElse(Function.constant([])),
  );
};
