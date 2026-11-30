import { Array, Effect, Filter, Function, Option, pipe } from 'effect';

import { type Decision, DecisionSchema } from '#src/features/hook/model/decision.ts';
import { paragraphs } from '#src/features/hook/model/verdict.ts';
import type { ProjectResolverApi } from '#src/features/project/model/project-resolver.ts';
import type { PolicyScope } from '#src/features/project/model/stacks.ts';
import { callWrites, type ToolUse, WRITE_MARKER } from '#src/features/protection/lib/tool-call-writes.ts';

/**
 * The files a tool call touches, as absolute paths: the file an editing tool changes and the files a Bash command
 * writes (`callWrites`); none for a Bash command without a word that may write, which is then not parsed.
 */
const touchedFiles = (call: ToolUse) => {
  const mayWrite =
    call.toolName !== 'Bash' ||
    Option.exists(call.toolInput.command, (command) => {
      return WRITE_MARKER.test(command);
    });

  if (!mayWrite) {
    return Effect.succeed(Array.empty<string>());
  }

  return Effect.map(callWrites(call), (found) => {
    return Array.map(found.writes, (write) => {
      return write.path;
    });
  });
};

/**
 * The folders a scoped Policy works in for a tool call: the nearest folder of its scope above each file the call
 * touches (bounded by the repository root), each folder once, in the order of the files. A file below no such folder,
 * or outside the repository, and a call that touches no file, take the scope's root from the session folder. None when
 * no folder is found, so the Policy does not run.
 */
export const scopeRootsFor = Effect.fnUntraced(function* (resolver: ProjectResolverApi, scope: PolicyScope, call: ToolUse) {
  const cwd = Option.some(call.cwd);
  const session = yield* resolver.scopeRoot(cwd, scope);
  const files = yield* touchedFiles(call);

  if (Array.isReadonlyArrayEmpty(files)) {
    return Option.toArray(session);
  }

  const roots = yield* Effect.forEach(
    files,
    (file) => {
      return Effect.map(resolver.fileScopeRoot(cwd, file, scope), Option.orElse(Function.constant(session)));
    },
    {
      concurrency: 1,
    },
  );

  return Array.dedupe(Array.getSomes(roots));
});

/**
 * One Decision of a Policy that ran in several folders for one call, weighed as `mergeDecisions` weighs those of
 * several Policies: its first deny, else its first question, else its first block-stop reason, else its contexts
 * joined as paragraphs, else an allow (also where it ran nowhere).
 */
export const combinedDecision = (decisions: readonly Decision[]): Decision => {
  const contexts = Array.map(Array.filterMap(decisions, Filter.tagged('Context')), (context) => {
    return context.text;
  });

  return pipe(
    Array.head(Array.filterMap(decisions, Filter.tagged('Deny'))),
    Option.orElse((): Option.Option<Decision> => {
      return Array.head(Array.filterMap(decisions, Filter.tagged('Ask')));
    }),
    Option.orElse((): Option.Option<Decision> => {
      return Array.head(Array.filterMap(decisions, Filter.tagged('BlockStop')));
    }),
    Option.orElse((): Option.Option<Decision> => {
      return Option.map(paragraphs(contexts), (text) => {
        return DecisionSchema.cases.Context.make({
          text,
        });
      });
    }),
    Option.getOrElse((): Decision => {
      return DecisionSchema.cases.Allow.make({});
    }),
  );
};
