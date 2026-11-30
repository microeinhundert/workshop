import { Array, Effect, Option, pipe, Predicate, String } from 'effect';

import type { RuleRun } from '#src/features/config/lib/built-in-constructor.ts';
import { DecisionSchema } from '#src/features/hook/model/decision.ts';
import type { ProtectedPathsOptions } from '#src/features/paths/lib/protected-paths-constructor.ts';
import { rootRelative, toolCallRule } from '#src/features/paths/lib/tool-call-rule.ts';
import { PolicyRoot } from '#src/features/project/model/policy-root.ts';
import { callWrites, type ToolCall, WRITE_MARKER } from '#src/features/protection/lib/tool-call-writes.ts';
import type { FileWrite } from '#src/features/protection/model/protected-areas.ts';
import { matchesAnyGlob } from '#src/shared/model/glob-match.ts';

/**
 * A character that makes a glob segment match more than its own text.
 */
const WILDCARD = /[*?{}]/u;

/**
 * The plain segments of the globs (`settings.json` of `.claude/settings.json`), which raw command text names a
 * protected file by.
 */
const plainSegments = (globs: readonly string[]) => {
  return pipe(
    globs,
    Array.flatMap(String.split('/')),
    Array.filter((segment) => {
      return String.isNonEmpty(segment) && !WILDCARD.test(segment);
    }),
  );
};

/**
 * The step that clears a refused shell write: the configured hint, else the kit's.
 */
const refusalFix = (options: ProtectedPathsOptions) => {
  return Option.getOrElse(Option.fromUndefinedOr(options.hint), () => {
    return `Leave the file as it is, or change it with the Edit or Write tool, where the person running the session sees the change; a shell command may not write ${Array.join(options.paths, ', ')}.`;
  });
};

/**
 * Whether a write lands in a protected path inside the folder the Policy works in.
 */
const isProtected = (options: ProtectedPathsOptions, root: string) => {
  const protectedPath = matchesAnyGlob(options.paths);

  return (write: FileWrite) => {
    return Effect.map(rootRelative(root, write.path), Option.exists(protectedPath));
  };
};

/**
 * The first write of a call into a protected path.
 */
const protectedWrite = Effect.fnUntraced(function* (options: ProtectedPathsOptions, writes: readonly FileWrite[]) {
  const { root } = yield* PolicyRoot;

  return yield* Effect.findFirst(writes, isProtected(options, root));
});

/**
 * Whether raw command text may write: it holds a redirection or a program that writes the files it is given.
 */
const mayWrite = (raw: string) => {
  return WRITE_MARKER.test(raw);
};

/**
 * Whether raw command text names one of the protected paths by a plain segment of its glob.
 */
const namesProtectedPath = (options: ProtectedPathsOptions) => {
  const segments = plainSegments(options.paths);

  return (raw: string) => {
    return Array.some(segments, (segment) => {
      return pipe(raw, String.includes(segment));
    });
  };
};

/**
 * Whether raw command text the parser could not read completely names a protected path next to a word that may write.
 */
const rawMention = (options: ProtectedPathsOptions, unparsed: Option.Option<string>) => {
  return Option.exists(unparsed, pipe(mayWrite, Predicate.and(namesProtectedPath(options))));
};

/**
 * The Decision of `protected-paths` for a Bash call: a deny for its first write into a protected path, or, for a
 * command the parser cannot read completely, for raw text that names one next to a word that may write.
 */
const protectedPathsDecision = (options: ProtectedPathsOptions) => {
  return Effect.fnUntraced(function* (call: ToolCall) {
    const found = yield* callWrites(call);
    const write = yield* protectedWrite(options, found.writes);

    if (Option.isSome(write)) {
      return DecisionSchema.cases.Deny.make({
        fix: refusalFix(options),
        reason: `${write.value.form} would write ${write.value.path}, which this configuration protects from shell writes (${Array.join(options.paths, ', ')}).`,
      });
    }

    if (rawMention(options, found.unparsed)) {
      return DecisionSchema.cases.Deny.make({
        fix: `Write the command so the shell parser reads it completely (close every quote and substitution). ${refusalFix(options)}`,
        reason: `harness-kit could not parse the command completely and matched its raw text: it names a protected path (${Array.join(options.paths, ', ')}) next to a word that may write it.`,
      });
    }

    return DecisionSchema.cases.Allow.make({});
  });
};

/**
 * The rule of `protected-paths` (`protected-paths-constructor.ts`): it decides the `PreToolUse` calls its constructor's matchers name.
 */
export const protectedPathsRule = (options: ProtectedPathsOptions): RuleRun => {
  return toolCallRule(protectedPathsDecision(options));
};
