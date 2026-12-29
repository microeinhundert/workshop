import { Array, type Predicate } from 'effect';
import { type Context, defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { isReferenceTo, packageAndGlobalReferences } from './references.ts';
import type { RuleLevel } from './rule-plugin.ts';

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
   * The level the plugin's configuration enables the rule at; an error when absent.
   */
  readonly level?: RuleLevel;
  /**
   * The qualified members the rule bans (`Effect.runPromise`).
   */
  readonly members: readonly string[];
  /**
   * The diagnostic the rule reports.
   */
  readonly message: string;
  /**
   * Why the rule is not an error, when `level` says so.
   */
  readonly note?: string;
  /**
   * The packages the members are exported from (`vite-plus/lint/plugins`); without it, `effect` and its entry points.
   */
  readonly packages?: readonly string[];
}

/**
 * The submodule entry points of the package the banned members are exported from (`effect/http`, `effect/sql`):
 * `import { HttpEffect } from 'effect/http'` reads as `HttpEffect.x`, so a rule lists each member once, as
 * `Owner.member`, whichever entry point the code imports it from.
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
 * The rule's visitors: each import of a banned member by name and each read of one.
 */
export const bannedReads = (context: Context, { members, packages = PACKAGES }: BannedMembers, messageId: string) => {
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
  };
};

/**
 * A rule that reports every read of the given qualified members, called or passed as a value, as `referencePath`
 * resolves it: `Owner.member`, through an aliased or a namespace import of the package (`import * as Fx from
 * 'effect/Effect'` then `Fx.runPromise`), through a TypeScript wrapper, or imported by name (`import {
 * runPromise } from 'effect/Effect'`, reported at the import).
 */
export const bannedMembersRule = (banned: BannedMembers) => {
  return defineRule({
    create: (context) => {
      if (banned.allowsFile?.(context.filename) === true) {
        return {};
      }

      return bannedReads(context, banned, 'banned');
    },
    meta: {
      docs: {
        description: banned.description,
      },
      messages: {
        banned: banned.message,
      },
      type: 'problem',
    },
  });
};
