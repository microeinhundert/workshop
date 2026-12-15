import { Array, Console, Effect, Option, Predicate } from 'effect';
import { Argument, Command, Flag } from 'effect/cli';

import { catalogOf, validatePlugin } from '#src/features/plugin/lib/plugin-validation.ts';

/**
 * The MCP servers a valid plugin declares, as the confirmation names them, or nothing when it declares none.
 */
const serversOf = (mcpServers: readonly string[]): readonly string[] => {
  if (Array.isReadonlyArrayEmpty(mcpServers)) {
    return [];
  }

  const noun = Predicate.isTupleOf(mcpServers, 1) ? 'server' : 'servers';

  return [`MCP ${noun} ${Array.join(mcpServers, ', ')}`];
};

/**
 * What a valid plugin connects, as the confirmation names it: its bound app, its MCP servers, or both.
 */
const connectionsOf = (appId: Option.Option<string>, mcpServers: readonly string[]) => {
  const app = Option.toArray(
    Option.map(appId, (id) => {
      return `app ${id}`;
    }),
  );

  return Array.join([...app, ...serversOf(mcpServers)], '; ');
};

/**
 * Validates a plugin root without changing its files or invoking a connected service.
 */
export const validatePluginCommand = Command.make(
  'validate',
  {
    catalogSkill: Flag.String('catalog-skill').pipe(Flag.withDescription('Skill that must defer to the catalog tool instead of listing its stages'), Flag.optional),
    catalogTool: Flag.String('catalog-tool').pipe(Flag.withDescription('Tool the catalog skill defers to; given with --catalog-skill'), Flag.optional),
    directory: Argument.Directory('plugin', {
      mustExist: true,
    }),
  },
  Effect.fnUntraced(function* ({ catalogSkill, catalogTool, directory }) {
    const catalog = yield* catalogOf(catalogSkill, catalogTool);
    const identity = yield* validatePlugin(directory, catalog);
    yield* Console.log(`plugin ${identity.name} ${identity.version} is valid (${connectionsOf(identity.appId, identity.mcpServers)})`);
  }),
).pipe(Command.withDescription('Validate plugin manifests, the app binding or MCP servers, skills and local reference links'));
