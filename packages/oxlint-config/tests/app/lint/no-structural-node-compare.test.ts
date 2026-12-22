import { assert, describe, it } from '@effect/vitest';

import { noStructuralNodeCompare } from '#src/app/lint/no-structural-node-compare.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';
import { messageOf } from '#tests/helpers/message-of.ts';

/**
 * The diagnostic each rejected case reports.
 */
const ERROR = {
  messageId: 'structuralNodeCompare',
};

ruleTester.run('house/no-structural-node-compare', noStructuralNodeCompare, {
  invalid: [
    {
      code: "import { Option } from 'effect'; const same = (found: Option.Option<ESTree.Node>, owner: ESTree.Node) => Option.contains(found, owner);",
      errors: [ERROR],
      name: 'Option.contains of a parameter annotated with an ESTree type',
    },
    {
      code: "import { Array } from 'effect'; const held = (nodes: readonly ESTree.Node[], node: ESTree.Identifier) => Array.contains(nodes, node);",
      errors: [ERROR],
      name: 'Array.contains of a parameter annotated with an ESTree type',
    },
    {
      code: "import { Equal } from 'effect'; const same = (left: ESTree.Node, right: ESTree.Node) => Equal.equals(left, right);",
      errors: [ERROR],
      name: 'Equal.equals of two nodes',
    },
    {
      code: "import { Option } from 'effect'; const owner: ESTree.Node = pick(); const same = (found: Option.Option<ESTree.Node>) => Option.contains(owner)(found);",
      errors: [ERROR],
      name: 'a constant annotated with an ESTree type, in the data-last form',
    },
  ],
  valid: [
    {
      code: "import { Option } from 'effect'; const same = (found: Option.Option<string>, name: string) => Option.contains(found, name);",
      name: 'a string parameter',
    },
    {
      code: "import { Option } from 'effect'; import { containsNode } from './node-types.ts'; const same = (found: Option.Option<ESTree.Node>, owner: ESTree.Node) => containsNode(found, owner);",
      name: 'containsNode, the identity comparison',
    },
    {
      code: "import { Option } from 'effect'; const same = (found: Option.Option<Thing>, owner: Thing) => Option.contains(found, owner);",
      name: 'a type that is no syntax-tree node',
    },
    {
      code: "import { Option } from 'other'; const same = (found: Option.Option<ESTree.Node>, owner: ESTree.Node) => Option.contains(found, owner);",
      name: 'an Option that is not the import of effect',
    },
  ],
});

describe('house/no-structural-node-compare message', () => {
  it('names the identity comparisons that replace it', () => {
    const message = messageOf(noStructuralNodeCompare, 'structuralNodeCompare');

    assert.include(message, 'containsNode');
    assert.include(message, 'listContainsNode');
  });
});
