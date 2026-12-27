import { Array, Function, Match, Option, pipe } from 'effect';
import { type Context, defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { holdsNode } from '../../shared/lib/child-nodes.ts';
import { fileSystemCallee } from '../../shared/lib/effect/file-system-calls.ts';
import { enclosingBoundary } from '../../shared/lib/function-boundary.ts';
import { isIdentifierNamed } from '../../shared/lib/identifier-name.ts';
import { isMemberNamed, memberName } from '../../shared/lib/member-name.ts';
import { ancestorsBelowProgram } from '../../shared/lib/node-ancestors.ts';
import { isRuntimeFunction } from '../../shared/lib/node-types.ts';
import { staticKeyName } from '../../shared/lib/static-name.ts';

/**
 * Whether a node calls a method of the `fileSystem` service.
 */
const callsMethod = (node: ESTree.Node, method: string): boolean => {
  return Option.contains(Option.flatMap(fileSystemCallee(node), memberName), method);
};

/**
 * Whether a node reads the `type` of what `stat` answers: `info.type`, or `type` destructured from it.
 */
const readsType = (node: ESTree.Node): boolean => {
  return Match.value(node).pipe(
    Match.discriminator('type')('MemberExpression', (member) => {
      return isMemberNamed(member, 'type');
    }),
    Match.discriminator('type')('Property', (property) => {
      return property.parent.type === 'ObjectPattern' && Option.contains(staticKeyName(property), 'type');
    }),
    Match.orElse(Function.constFalse),
  );
};

/**
 * Whether a `stat` runs for each entry of a listing to learn its type: the function it is in reads a `type`, and a
 * function around that one calls `readDirectory`.
 */
const isStatPerEntry = (context: Context, call: ESTree.CallExpression): boolean => {
  const { visitorKeys } = context.sourceCode;
  const perEntry = enclosingBoundary(call);

  if (!holdsNode(perEntry, visitorKeys, readsType)) {
    return false;
  }

  return pipe(
    ancestorsBelowProgram(perEntry),
    Array.filter(isRuntimeFunction),
    Array.some((lister) => {
      return holdsNode(lister, visitorKeys, (node) => {
        return callsMethod(node, 'readDirectory');
      });
    }),
  );
};

/**
 * Whether a node defines a `readDirectoryEntries` of its own: the method of a stand-in, or a `const` of that name.
 */
const definesListing = (node: ESTree.Node): boolean => {
  return Match.value(node).pipe(
    Match.discriminator('type')('Property', (property) => {
      return Option.contains(staticKeyName(property), 'readDirectoryEntries');
    }),
    Match.discriminator('type')('VariableDeclarator', ({ id }) => {
      return isIdentifierNamed(id, 'readDirectoryEntries');
    }),
    Match.orElse(Function.constFalse),
  );
};

/**
 * Whether a call is in the `readDirectoryEntries` of a stand-in, which passes the listing on.
 */
const isInStandIn = (call: ESTree.CallExpression): boolean => {
  return Array.some(ancestorsBelowProgram(call), definesListing);
};

/**
 * Bans the two ways of walking a folder that lose or misread an entry: `readDirectory` with a `stat` per entry for its
 * type, which follows symbolic links out of the folder, into loops and into nothing, and the platform's
 * `readDirectoryEntries`, which may answer `Unknown` for an entry that a match on the types then drops. Effect-kit's
 * `folderEntries` and `filesBelow` give each entry its own type; its module is exempt in that package's
 * configuration. A `stat` for anything but the type (a time, a size, whether a file is there) is left alone, and so is
 * one behind a function of the module that the listing calls.
 */
export const noUntypedFolderWalk = defineRule({
  create: (context) => {
    return {
      CallExpression: (node) => {
        if (callsMethod(node, 'stat') && isStatPerEntry(context, node)) {
          context.report({
            messageId: 'statPerEntry',
            node,
          });
        }

        if (callsMethod(node, 'readDirectoryEntries') && !isInStandIn(node)) {
          context.report({
            messageId: 'rawEntries',
            node,
          });
        }
      },
    };
  },
  meta: {
    docs: {
      description: 'Disallow a stat per entry of a listing for its type, and a listing whose entries may be Unknown; effect-kit’s folderEntries, filesBelow and filesAndLinksBelow type every entry.',
    },
    messages: {
      rawEntries:
        '`readDirectoryEntries` may type an entry `Unknown`, where the file system does not say what it is, and a match on the types then drops the entry. List the folder with `folderEntries(folder)` of `@microeinhundert/effect-kit`, which looks at such an entry itself, or walk it with `filesBelow(folder)`, or with `filesAndLinksBelow(folder)` where the symbolic links count too, as for a caller that clears the folder.',
      statPerEntry:
        'This asks `stat` for the type of each entry of a listing. `stat` follows a symbolic link, so it fails on a dangling one, leaves the folder through a link and loops on a link to a folder above. `folderEntries(folder)` of `@microeinhundert/effect-kit` lists each entry with its own type, `filesBelow(folder)` lists the files below a folder, and `filesAndLinksBelow(folder)` the links too, for a caller that clears the folder.',
    },
    type: 'problem',
  },
});
