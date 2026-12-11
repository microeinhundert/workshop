import { Array, Effect, Filter, Function, Option, pipe, Predicate } from 'effect';

import { type HookInput, HookInputSchema } from '#src/features/hook/model/claude-code/hook-input-codec.ts';
import { type Decision, DecisionSchema } from '#src/features/hook/model/decision.ts';
import { paragraphs } from '#src/features/hook/model/verdict.ts';
import type { ProjectResolverApi } from '#src/features/project/model/project-resolver.ts';
import type { PolicyScope } from '#src/features/project/model/stacks.ts';
import { editedFile } from '#src/features/protection/lib/tool-call-writes.ts';

/**
 * The files a call touches, as absolute paths: the file an editing tool changes; none for any other call.
 */
const touchedFiles = (input: HookInput) => {
  const call = Option.liftPredicate(input, HookInputSchema.isAnyOf(['PostToolUse', 'PreToolUse']));

  if (Option.isNone(call)) {
    return Effect.succeed(Array.empty<string>());
  }

  return Effect.map(editedFile(call.value), (edited) => {
    return Option.toArray(
      Option.map(edited, (write) => {
        return write.path;
      }),
    );
  });
};

/**
 * The folders a scoped Policy works in for a call: the nearest folder of its scope above each file the call
 * touches (bounded by the repository root), each folder once, in the order of the files. A file below no such folder,
 * or outside the repository, and a call that touches no file, take the scope's root from the session folder. None when
 * no folder is found, so the Policy does not run.
 */
export const scopeRootsFor = Effect.fnUntraced(function* (resolver: ProjectResolverApi, scope: PolicyScope, input: HookInput) {
  const cwd = Option.some(input.cwd);
  const session = yield* resolver.scopeRoot(cwd, scope);
  const files = yield* touchedFiles(input);

  if (Array.isReadonlyArrayEmpty(files)) {
    return Option.toArray(session);
  }

  const roots = yield* Effect.forEach(
    files,
    (file) => {
      return Effect.map(resolver.scopeRoot(cwd, scope, file), Option.orElse(Function.constant(session)));
    },
    {
      concurrency: 1,
    },
  );

  return Array.dedupe(Array.getSomes(roots));
});

/**
 * One Decision of a Policy that ran in several folders for one call, weighed as `mergeDecisions` weighs those of
 * several Policies: its first deny, else its first question or block-stop reason, else its contexts joined as
 * paragraphs, else an allow (also where it ran nowhere).
 */
export const combinedDecision = (decisions: readonly Decision[]): Decision => {
  const contexts = Array.map(Array.filterMap(decisions, Filter.tagged('Context')), (context) => {
    return context.text;
  });

  return pipe(
    Array.head(Array.filterMap(decisions, Filter.tagged('Deny'))),
    Option.orElse(() => {
      return Array.findFirst(decisions, Predicate.not(Predicate.or(Predicate.isTagged('Allow'), Predicate.isTagged('Context'))));
    }),
    Option.orElse(() => {
      return Option.map(paragraphs(contexts), (text) => {
        return DecisionSchema.cases.Context.make({
          text,
        });
      });
    }),
    Option.getOrElse(() => {
      return DecisionSchema.cases.Allow.make({});
    }),
  );
};
