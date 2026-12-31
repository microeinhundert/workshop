import { Array, Option } from 'effect';
import { defineRule } from 'vite-plus/lint/plugins';

import { isReferenceTo, packageAndGlobalReferences } from '../../shared/lib/references.ts';
import { unwrapSyntax } from '../../shared/lib/typed-wrappers.ts';

/**
 * The functions that build a decoder for input of an unknown type.
 */
const UNKNOWN_DECODERS = ['Schema.decodeUnknownEffect', 'Schema.decodeUnknownExit', 'Schema.decodeUnknownOption', 'Schema.decodeUnknownPromise', 'Schema.decodeUnknownResult', 'Schema.decodeUnknownSync'];

/**
 * Requires the typed decoder (`Schema.decodeEffect`, `decodeOption` and their like) for a schema that reads JSON text
 * (`Schema.fromJsonString`), whose input is a string: the `Unknown` form takes a value that was never text, and says so
 * only when it runs. Whether another schema's input is typed is for the type checker to say, which no rule can ask.
 */
export const preferTypedJsonDecoder = defineRule({
  create: (context) => {
    const references = packageAndGlobalReferences(context.sourceCode, 'effect');

    return {
      CallExpression: (node) => {
        if (!isReferenceTo(references, node.callee, UNKNOWN_DECODERS)) {
          return;
        }

        const readsJsonText = Option.exists(Array.head(node.arguments), (argument) => {
          const schema = unwrapSyntax(argument);

          return schema.type === 'CallExpression' && isReferenceTo(references, schema.callee, ['Schema.fromJsonString']);
        });

        if (!readsJsonText) {
          return;
        }

        context.report({
          messageId: 'typedJsonDecoder',
          node: node.callee,
        });
      },
    };
  },
  meta: {
    docs: {
      description: 'Require the typed decoder for a schema that reads JSON text, not its `Unknown` form.',
    },
    messages: {
      typedJsonDecoder: 'JSON text is a string, so decode it with the typed form (`Schema.decodeEffect`, `Schema.decodeOption` and their like), which reports any other input when it is written. Make a value of an unknown type a text first.',
    },
    type: 'suggestion',
  },
});
