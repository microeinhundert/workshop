import { Array, Option } from 'effect';
import { defineRule } from 'vite-plus/lint/plugins';

import { isReferenceTo, packageAndGlobalReferences } from '../../shared/lib/references.ts';
import { unwrapSyntax } from '../../shared/lib/typed-wrappers.ts';

/**
 * The functions that test an array for being empty, or not.
 */
const ARRAY_EMPTINESS_TESTS = ['Array.isArrayEmpty', 'Array.isArrayNonEmpty', 'Array.isReadonlyArrayEmpty', 'Array.isReadonlyArrayNonEmpty'];

/**
 * The functions that list the keys of a record.
 */
const KEY_LISTS = ['Object.keys', 'Record.keys', 'Struct.keys'];

/**
 * Requires `Record.isEmptyReadonlyRecord` (or `Record.isEmptyRecord`) to test whether a record is empty, instead of an
 * array emptiness test (`Array.isReadonlyArrayEmpty`, `isArrayEmpty` and their `NonEmpty` forms) applied to the list of
 * its keys (`Struct.keys(x)`, `Object.keys(x)`, `Record.keys(x)`), which hides the intent behind a list built to be
 * counted.
 */
export const preferRecordIsEmpty = defineRule({
  create: (context) => {
    const references = packageAndGlobalReferences(context.sourceCode, 'effect');

    return {
      CallExpression: (node) => {
        if (!isReferenceTo(references, node.callee, ARRAY_EMPTINESS_TESTS)) {
          return;
        }

        const listsKeys = Option.exists(Array.head(node.arguments), (argument) => {
          const list = unwrapSyntax(argument);

          return list.type === 'CallExpression' && isReferenceTo(references, list.callee, KEY_LISTS);
        });

        if (!listsKeys) {
          return;
        }

        context.report({
          messageId: 'recordIsEmpty',
          node,
        });
      },
    };
  },
  meta: {
    docs: {
      description: 'Require `Record.isEmptyReadonlyRecord` to test whether a record is empty, not an array emptiness test of its keys.',
    },
    messages: {
      recordIsEmpty: 'Test whether a record is empty with `Record.isEmptyReadonlyRecord(record)` (`Record.isEmptyRecord` for a mutable one), and for a non-empty one its negation, not an array emptiness test of its keys.',
    },
    type: 'suggestion',
  },
});
