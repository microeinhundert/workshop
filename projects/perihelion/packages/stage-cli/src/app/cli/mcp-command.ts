import { Console, Effect, Option, Schema } from 'effect';
import { Command, Flag, Primitive } from 'effect/cli';

import { schemaFlag } from '#src/app/cli/schema-flag.ts';
import { runTool } from '#src/features/engine-runs/api/engine-process.ts';
import { mcpListRun, mcpWaitRun } from '#src/features/engine-runs/model/engine-runs.ts';
import { readMcpRecord } from '#src/features/mcp/api/mcp-record.ts';
import { McpArguments, type McpCall } from '#src/features/mcp/model/mcp-call.ts';
import { StageProject } from '#src/shared/api/stage-project.ts';
import { locateEngine } from '#src/shared/api/unreal-install.ts';
import type { ProjectLayout } from '#src/shared/model/project-layout.ts';
import type { UnrealEngine } from '#src/shared/model/unreal-engine.ts';

/**
 * Encodes call arguments again as the compact JSON text the client is given.
 */
const encodeArguments = Schema.encodeEffect(McpArguments);

/**
 * The flags of `mcp`.
 */
interface McpFlags {
  readonly json: typeof McpArguments.Type;
  readonly tool: Option.Option<string>;
}

/**
 * Prints what a call answered, one line per item, from the record the client wrote.
 */
const printCallAnswer = Effect.fn('printCallAnswer')(function* (stage: ProjectLayout) {
  const record = yield* readMcpRecord(stage.mcpRecord);

  yield* Effect.forEach(
    record.call.content,
    (line) => {
      return Console.log(line);
    },
    {
      concurrency: 1,
      discard: true,
    },
  );
});

/**
 * Lists the editor's tools and calls one, then prints what the call answered,
 * also where the call failed: the client itself prints only whether it passed.
 */
const callTool = Effect.fn('callTool')(function* (engine: UnrealEngine, stage: ProjectLayout, call: McpCall) {
  // The run's own failure is the verdict; what the failed call answered is printed where the client recorded it. Where
  // an earlier call's record could not be cleared, the client did not run, and that record is not this call's answer.
  yield* runTool(mcpListRun(engine, stage, Option.some(call))).pipe(
    Effect.tapErrorTag(['EngineRunFailed', 'EngineRunSignalled', 'EngineRunTimedOut', 'EngineRunUnfinished'], () => {
      return Effect.ignore(printCallAnswer(stage));
    }),
  );

  yield* printCallAnswer(stage);
});

/**
 * Waits for the editor's MCP server, then lists its tools and, where a tool is named, calls it.
 */
const mcp = Effect.fn('mcp')(function* ({ json, tool }: McpFlags) {
  const engine = yield* locateEngine;
  const stageProject = yield* StageProject;

  yield* runTool(mcpWaitRun(engine, stageProject));

  if (Option.isNone(tool)) {
    yield* runTool(mcpListRun(engine, stageProject, Option.none()));

    return;
  }

  const encoded = yield* encodeArguments(json);

  yield* callTool(engine, stageProject, {
    arguments: encoded,
    tool: tool.value,
  });
});

/**
 * `mcp`: waits for the editor's MCP server, lists its tools and, where asked, calls one and prints its answer.
 */
export const mcpCommand = Command.make(
  'mcp',
  {
    json: schemaFlag(Primitive.String, 'arguments', McpArguments).pipe(Flag.withDefault({}), Flag.withMetavar('JSON'), Flag.withDescription("The call's arguments, as a JSON object")),
    tool: Flag.String('call').pipe(Flag.optional, Flag.withDescription('A tool to call once the tools are listed, such as list_toolsets')),
  },
  mcp,
).pipe(Command.withDescription("Wait for the MCP server of the editor `npm run unreal:editor` opened, list its tools and, with --call, call one and print its answer, with the engine's MCP client"));
