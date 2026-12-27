import { Array, Function, Match, Option, pipe, Predicate, String } from 'effect';
import type { ESTree } from 'vite-plus/lint/plugins';

import { VENDOR_PROGRAMS } from '../model/vendors.ts';
import { memberName } from './member-name.ts';
import { ancestorsBelowProgram } from './node-ancestors.ts';
import { listContainsNode } from './node-types.ts';
import { staticKeyName } from './static-name.ts';

/**
 * How many characters of a text a message quotes.
 */
const QUOTED = 60;

/**
 * How many of them stand before the vendor where it is too far into the text to quote it from its start.
 */
const QUOTED_BEFORE = 15;

/**
 * A word that is a name and nothing else, by which code chooses among vendors: `Schema.Literals(['github', 'jira'])`.
 */
const BARE_NAME = /^[a-z]+$/u;

/**
 * The parents of a string that is the path of a module.
 */
const PATH_PARENTS = ['ExportAllDeclaration', 'ExportNamedDeclaration', 'ImportDeclaration', 'ImportExpression', 'TSImportType'];

/**
 * The calls that annotate a schema.
 */
const ANNOTATING_CALLS = ['annotate', 'annotateEncoded', 'annotateKey'];

/**
 * The annotations that document it.
 */
const DOCUMENTATION_KEYS = ['description', 'examples'];

/**
 * The calls that document a command or a flag.
 */
const DOCUMENTING_CALLS = ['withDescription', 'withExamples', 'withShortDescription'];

/**
 * A text of a module in which a vendor may stand, and its node.
 */
export interface VendorMention {
  readonly node: ESTree.Node;
  readonly text: string;
}

/**
 * A module's path below its package's `src/`.
 */
export const pathBelowSource = (filename: string): string => {
  const segments = pipe(filename, String.replaceAll('\\', '/'), String.split('/'));

  return pipe(
    Array.findLastIndex(segments, (segment) => {
      return segment === 'src';
    }),
    Option.match({
      onNone: Function.constant(segments),
      onSome: (index) => {
        return Array.drop(segments, index + 1);
      },
    }),
    Array.join('/'),
  );
};

/**
 * What a message quotes of a text: its start, or the part round the vendor where that stands further on.
 */
export const quotedMention = (text: string, vendor: RegExp): string => {
  const found = Option.getOrElse(String.search(text, vendor), Function.constant(0));
  const start = found + QUOTED_BEFORE > QUOTED ? found - QUOTED_BEFORE : 0;
  const head = start > 0 ? '…' : '';
  const tail = start + QUOTED < text.length ? '…' : '';

  return pipe(head, String.concat(pipe(text, String.slice(start, start + QUOTED))), String.concat(tail));
};

/**
 * Whether a name is known and one of a list.
 */
const isOneOf = (name: Option.Option<string>, names: readonly string[]): boolean => {
  return Option.exists(name, (known) => {
    return Array.contains(names, known);
  });
};

/**
 * Whether a node calls a member of one of the names, whatever it is a member of.
 */
const callsMember = (node: ESTree.Node | null | undefined, names: readonly string[]): boolean => {
  if (node?.type !== 'CallExpression') {
    return false;
  }

  return node.callee.type === 'MemberExpression' && isOneOf(memberName(node.callee), names);
};

/**
 * Whether one of the nodes a string stands in, innermost first, documents a value for the person who reads a reference
 * or a command's help: the description or the examples of a schema, or those of a command or a flag, which are the last
 * argument of their call (the first may be the whole command).
 */
const isDocumentation = (nodes: readonly ESTree.Node[]): boolean => {
  return Array.some(nodes, (node) => {
    return Match.value(node).pipe(
      Match.discriminator('type')('CallExpression', (call) => {
        return (
          callsMember(call, DOCUMENTING_CALLS) &&
          Option.exists(Array.last(call.arguments), (documentation) => {
            return listContainsNode(nodes, documentation);
          })
        );
      }),
      Match.discriminator('type')('Property', (property) => {
        return callsMember(property.parent.parent, ANNOTATING_CALLS) && isOneOf(staticKeyName(property), DOCUMENTATION_KEYS);
      }),
      Match.orElse(Function.constFalse),
    );
  });
};

/**
 * Whether a string says what the code works with, and not the path of a module, a name to choose a vendor by or
 * documentation.
 */
export const isWorkedWith = ({ node, text }: VendorMention): boolean => {
  if (BARE_NAME.test(text) && !Array.contains(VENDOR_PROGRAMS, text)) {
    return false;
  }

  const ancestors = ancestorsBelowProgram(node);

  const isPath = Option.exists(Array.head(ancestors), ({ type }) => {
    return Array.contains(PATH_PARENTS, type);
  });

  return !isPath && !isDocumentation([node, ...ancestors]);
};

/**
 * The nodes that name what a declaration declares.
 */
const declaredNodes = (declaration: ESTree.Declaration): readonly ESTree.Node[] => {
  return Match.value(declaration).pipe(
    Match.discriminator('type')('VariableDeclaration', ({ declarations }): readonly ESTree.Node[] => {
      return Array.map(declarations, ({ id }) => {
        return id;
      });
    }),
    Match.orElse(({ id }) => {
      return Option.toArray(Option.fromNullOr(id));
    }),
  );
};

/**
 * The names a statement exports of its own module; none for a re-export, whose path says where they come from, and for
 * a destructuring.
 */
export const exportedNames = ({ declaration, source, specifiers }: ESTree.ExportNamedDeclaration): readonly VendorMention[] => {
  if (Predicate.isNotNull(source)) {
    return [];
  }

  const declared = Option.match(Option.fromNullOr(declaration), {
    onNone: () => {
      return Array.map(specifiers, ({ exported }): ESTree.Node => {
        return exported;
      });
    },
    onSome: declaredNodes,
  });

  return Array.flatMap(declared, (node) => {
    if (node.type !== 'Identifier') {
      return [];
    }

    return [
      {
        node,
        text: node.name,
      },
    ];
  });
};
