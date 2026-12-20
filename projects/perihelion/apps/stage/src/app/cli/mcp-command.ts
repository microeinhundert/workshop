import { Effect, Option } from 'effect';
import { Command, Flag } from 'effect/cli';

import { runEngine } from '#src/shared/api/engine-process.ts';
import { StageProject } from '#src/shared/api/stage-project.ts';
import { locateEngine } from '#src/shared/api/unreal-install.ts';
import { mcpListRun, mcpWaitRun } from '#src/shared/lib/engine-runs.ts';

/**
 * `mcp`: waits for the editor's MCP server, lists its tools and, where asked, calls one.
 */
export const mcpCommand = Command.make(
  'mcp',
  {
    json: Flag.String('arguments').pipe(Flag.withDefault('{}'), Flag.withDescription("The call's arguments, as JSON")),
    tool: Flag.String('call').pipe(Flag.optional, Flag.withDescription('A tool to call once the tools are listed, such as list_toolsets')),
  },
  ({ json, tool }) => {
    return Effect.gen(function* () {
      const engine = yield* locateEngine;
      const stageProject = yield* StageProject;

      yield* runEngine(mcpWaitRun(engine, stageProject));

      const call = Option.map(tool, (name) => {
        return {
          arguments: json,
          tool: name,
        };
      });

      yield* runEngine(mcpListRun(engine, stageProject, call));
    });
  },
).pipe(Command.withDescription("Wait for the MCP server of the editor `npm run unreal:editor` opened, list its tools and, with --call, call one, with the engine's MCP client"));
