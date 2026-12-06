import { Array, type Predicate } from 'effect';
import { type Context, defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { isDestructuredReferenceTo, isReferenceTo, packageAndGlobalReferences } from './references.ts';

/**
 * What a rule that bans members of imported modules reports.
 */
export interface BannedMembers {
  /**
   * Which modules may read the members, by file name, when some may.
   */
  readonly allowsFile?: Predicate.Predicate<string>;
  /**
   * The rule's description.
   */
  readonly description: string;
  /**
   * The qualified members the rule bans (`Effect.runPromise`).
   */
  readonly members: readonly string[];
  /**
   * The diagnostic the rule reports.
   */
  readonly message: string;
  /**
   * The id of the diagnostic.
   */
  readonly messageId: string;
  /**
   * The packages the members are exported from (`@effect/ui`); without it, `effect` and its entry points.
   */
  readonly packages?: readonly string[];
}

/**
 * The submodule entry points of the package the banned members are exported from (`effect/http`, `effect/sql`): `import { HttpEffect } from 'effect/http'` reads as
 * `HttpEffect.x`, so a rule lists each member once, as `Owner.member`, whichever entry point the code imports it from.
 */
const SUBMODULES = [
  'ai',
  'chat',
  'cli',
  'cluster',
  'crypto',
  'devtools',
  'encoding',
  'eventlog',
  'graphql',
  'http',
  'http-api',
  'jose',
  'net',
  'observability',
  'persistence',
  'process',
  'protobuf',
  'reactivity',
  'rpc',
  'schema',
  'socket',
  'sql',
  'testing',
  'workers',
  'workflow',
];

/**
 * The package and its submodule entry points, as the references resolve imports against them.
 */
const PACKAGES = [
  'effect',
  ...Array.map(SUBMODULES, (name) => {
    return `effect/${name}`;
  }),
];

/**
 * The rule's visitors: each import of a banned member by name, each destructuring of one, and each read of one.
 */
export const bannedReads = (context: Context, { members, messageId, packages = PACKAGES }: BannedMembers) => {
  const references = packageAndGlobalReferences(context.sourceCode, ...packages);

  /**
   * Reports a node when it holds.
   */
  const reportWhen = (holds: boolean, node: ESTree.Node) => {
    if (!holds) {
      return;
    }

    context.report({
      messageId,
      node,
    });
  };

  return {
    ImportSpecifier: (node: ESTree.ImportSpecifier) => {
      reportWhen(isReferenceTo(references, node.local, members), node);
    },
    MemberExpression: (node: ESTree.MemberExpression) => {
      reportWhen(isReferenceTo(references, node, members), node);
    },
    Property: (node: ESTree.Node) => {
      reportWhen(isDestructuredReferenceTo(references, node, members), node);
    },
  };
};

/**
 * A rule that reports every read of the given qualified members, called or passed as a value, however the reference
 * reaches it (`referencePath`): `Owner.member`, through an aliased or a namespace import of the package
 * (`import * as Fx from 'effect/Effect'` then `Fx.runPromise`, `import * as effect from 'effect'` then
 * `effect.Effect.runPromise`), through a TypeScript wrapper, or imported or destructured by name
 * (`import { runPromise } from 'effect/Effect'`, reported at the import; `const { runPromise } = Effect`, reported at
 * the destructuring).
 */
export const bannedMembersRule = (banned: BannedMembers) => {
  return defineRule({
    create: (context) => {
      if (banned.allowsFile?.(context.filename) === true) {
        return {};
      }

      return bannedReads(context, banned);
    },
    meta: {
      docs: {
        description: banned.description,
      },
      messages: {
        [banned.messageId]: banned.message,
      },
      type: 'problem',
    },
  });
};
