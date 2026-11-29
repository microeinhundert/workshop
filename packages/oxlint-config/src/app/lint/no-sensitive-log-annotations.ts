import { Array, Function, HashSet, Match, Option, pipe, Predicate, String, Tuple } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { importedPath, packageImports, type PackageImports } from '../../shared/lib/module-imports.ts';
import { qualifiedMemberName } from '../../shared/lib/qualified-member.ts';
import { propertyName } from '../../shared/lib/tagged-values.ts';

/**
 * The package whose `Effect` module annotates logs.
 */
const EFFECT = 'effect';

/**
 * The functions of `Effect` that annotate log entries, by their qualified names.
 */
const ANNOTATE_FUNCTIONS = HashSet.make('Effect.annotateLogs', 'Effect.annotateLogsScoped');

/**
 * Annotation keys, in lowercase, whose values are content rather than ids, states or sizes.
 */
const SENSITIVE_KEYS = HashSet.make('body', 'message', 'payload', 'prompt', 'secret', 'token', 'url');

/**
 * One argument of a call.
 */
type Argument = ESTree.CallExpression['arguments'][number];

/**
 * An annotated key and the node that writes it.
 */
type AnnotatedKey = readonly [string, ESTree.Node];

/**
 * Whether a callee is a log-annotating function of `Effect`, read through an import of `effect` or written as
 * `Effect.annotateLogs`.
 */
const isAnnotateCall = (imports: PackageImports, callee: ESTree.Expression): boolean => {
  const name = Option.orElse(importedPath(imports, callee), () => {
    return qualifiedMemberName(callee);
  });

  return Option.exists(name, (qualified) => {
    return HashSet.has(ANNOTATE_FUNCTIONS, qualified);
  });
};

/**
 * Whether an annotation key names content: a message, URL, prompt, payload, body, secret, token or key.
 */
const isSensitiveKey = ([key]: AnnotatedKey): boolean => {
  const lowered = String.toLowerCase(key);

  return HashSet.has(SENSITIVE_KEYS, lowered) || pipe(lowered, String.endsWith('key'));
};

/**
 * The keys the properties of an annotation record write.
 */
const recordKeys = (record: ESTree.ObjectExpression): readonly AnnotatedKey[] => {
  return Array.flatMap(record.properties, (property) => {
    return Match.value(property).pipe(
      Match.discriminator('type')('Property', (written) => {
        return Array.map(Option.toArray(propertyName(written)), (key) => {
          return Tuple.make(key, written.key);
        });
      }),
      Match.orElse(Function.constant([])),
    );
  });
};

/**
 * The keys an argument annotates: the properties of a record, or a string that a value follows
 * (`annotateLogs('draftId', id)`).
 */
const annotatedKeys = (argument: Argument, isFollowed: boolean): readonly AnnotatedKey[] => {
  return Match.value(argument).pipe(
    Match.discriminator('type')('ObjectExpression', recordKeys),
    Match.discriminator('type')('Literal', (literal) => {
      if (!isFollowed || !Predicate.isString(literal.value)) {
        return [];
      }

      return [Tuple.make(literal.value, literal)];
    }),
    Match.orElse(Function.constant([])),
  );
};

/**
 * The keys every argument of an annotating call writes.
 */
const callKeys = (call: ESTree.CallExpression): readonly AnnotatedKey[] => {
  return Array.flatMap(call.arguments, (argument, index) => {
    return annotatedKeys(argument, index < call.arguments.length - 1);
  });
};

/**
 * Bans log annotations that carry content: a log entry's annotations hold ids, states and sizes, never a message,
 * URL, prompt, payload, body, secret, token or key, since logs leave the Worker for the hosting platform and keep
 * whatever they hold.
 */
export const noSensitiveLogAnnotations = defineRule({
  create: (context) => {
    const imports = packageImports(context.sourceCode.ast, EFFECT);

    return {
      CallExpression: (node) => {
        if (!isAnnotateCall(imports, node.callee)) {
          return;
        }

        Array.forEach(Array.filter(callKeys(node), isSensitiveKey), ([, key]) => {
          context.report({
            messageId: 'sensitiveAnnotation',
            node: key,
          });
        });
      },
    };
  },
  meta: {
    docs: {
      description: 'Disallow log annotations that carry messages, URLs, prompts, payloads, bodies, secrets, tokens or keys.',
    },
    messages: {
      sensitiveAnnotation: 'Logs leave the Worker and keep whatever they hold, so a log annotation carries ids, states and sizes only, never a message, URL, prompt, payload, body, secret, token or key. Annotate the id or the size of this value instead.',
    },
    type: 'problem',
  },
});
