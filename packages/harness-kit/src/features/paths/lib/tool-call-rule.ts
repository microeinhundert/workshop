import { Effect, Option, Path, pipe, String } from 'effect';

import type { ConstructorServices, PolicyRule } from '#src/features/config/model/policy-constructor.ts';
import { HookInputSchema } from '#src/features/hook/model/claude-code/hook-input-codec.ts';
import { type Decision, DecisionSchema } from '#src/features/hook/model/decision.ts';
import type { PolicyServices } from '#src/features/project/model/policy-root.ts';
import type { ToolCall } from '#src/features/protection/lib/tool-call-writes.ts';

/**
 * The rule of a Policy that decides the `PreToolUse` calls of the given tools; every other call is allowed.
 */
export const toolCallRule = (tools: readonly string[], decide: (call: ToolCall) => Effect.Effect<Decision, Error, ConstructorServices | PolicyServices>) => {
  return {
    events: ['PreToolUse'],
    run: (input) => {
      return Option.match(Option.liftPredicate(input, HookInputSchema.isAnyOf(['PreToolUse'])), {
        onNone: () => {
          return Effect.succeed(DecisionSchema.cases.Allow.make({}));
        },
        onSome: decide,
      });
    },
    tools,
  } satisfies PolicyRule;
};

/**
 * A file's path relative to the folder the Policy works in (`PolicyRoot`), segments joined by `/`; none for a file
 * outside it.
 */
export const rootRelative = Effect.fnUntraced(function* (root: string, file: string) {
  const path = yield* Path.Path;
  const relative = path.relative(root, file);

  if (relative === '..' || pipe(relative, String.startsWith('../')) || path.isAbsolute(relative)) {
    return Option.none<string>();
  }

  return Option.some(relative);
});
