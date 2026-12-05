import { Array, Effect, Function, Option, Order, pipe, Predicate, String } from 'effect';

import type { RuleRun } from '#src/features/config/lib/built-in-constructor.ts';
import { type Decision, DecisionSchema, ownFixWhen } from '#src/features/hook/model/decision.ts';
import type { ProtectedPathsOptions } from '#src/features/paths/lib/protected-paths-constructor.ts';
import { rootRelative, toolCallRule } from '#src/features/paths/lib/tool-call-rule.ts';
import { PolicyRoot } from '#src/features/project/model/policy-root.ts';
import { interpreterNaming, type NamedCode } from '#src/features/protection/lib/interpreter-code.ts';
import { callWrites, HIDDEN_CODE_FIX, hiddenCodeReason, type ToolCall, unresolvedQuestion, WRITE_MARKER } from '#src/features/protection/lib/tool-call-writes.ts';
import type { FileWrite } from '#src/features/protection/model/protected-areas.ts';
import type { ShellWrites } from '#src/features/protection/model/shell-writes.ts';
import type { Unresolved } from '#src/features/protection/model/write-resolution.ts';
import { braceAlternatives, matchesAnyGlob, nameSegments, PathSegment, patternSegments, segmentsMeet } from '#src/shared/model/glob-match.ts';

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
 * Any number of segments, none included: what a removal of a folder reaches below it.
 */
const BELOW = PathSegment.AnyDepth();

/**
 * The protected paths as absolute path patterns in the folder the Policy works in, a brace group that spans a slash
 * (`{config/app.json,keys/*.pem}`) read as its alternatives; a glob of more alternatives than a guard reads protects
 * every path below the folder.
 */
const protectedPatterns = (options: ProtectedPathsOptions, root: string) => {
  const folder = nameSegments(root);

  return Array.flatMap(options.paths, (glob) => {
    return Array.map(Option.getOrElse(braceAlternatives(glob), Function.constant(['**'])), (alternative) => {
      return [...folder, ...patternSegments(alternative)];
    });
  });
};

/**
 * Whether a write, its path read into segments by `segmentsOf`, may reach a protected path: name one, or, for a
 * removal, name a folder that holds one.
 */
const mayReach = (options: ProtectedPathsOptions, root: string, segmentsOf: (path: string) => readonly PathSegment[]) => {
  const patterns = protectedPatterns(options, root);

  return (write: FileWrite) => {
    const written = segmentsOf(write.path);
    const reached = write.removal ? [...written, BELOW] : written;

    return Array.some(patterns, (pattern) => {
      return segmentsMeet(reached, pattern);
    });
  };
};

/**
 * Whether a write lands in a protected path inside the folder the Policy works in, or removes a folder that holds one.
 */
const isProtected = (options: ProtectedPathsOptions, root: string) => {
  const protectedPath = matchesAnyGlob(options.paths);
  const removesHolder = mayReach(options, root, nameSegments);

  return (write: FileWrite) => {
    return Effect.map(rootRelative(root, write.path), (relative) => {
      if (Option.exists(relative, protectedPath)) {
        return true;
      }

      return write.removal && removesHolder(write);
    });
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
 * The first write of a call whose path is a pattern the shell expands that may name a protected path, as an unresolved
 * construct.
 */
const patternReach = Effect.fnUntraced(function* (options: ProtectedPathsOptions, patterns: readonly FileWrite[]) {
  const { root } = yield* PolicyRoot;

  return pipe(
    Array.findFirst(patterns, mayReach(options, root, patternSegments)),
    Option.map((write): Unresolved => {
      return {
        text: `${write.form} ${write.path}`,
        why: 'a pattern the shell expands, which may name a protected path',
      };
    }),
    Option.toArray,
  );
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
 * The refusal of a write whose target an expansion builds from text that names a protected path (`> "${d:0}"`, matched
 * on `candidateText`).
 */
const substitutedRefusal = (options: ProtectedPathsOptions, found: ShellWrites) => {
  const names = namesProtectedPath(options);

  return Option.map(
    Array.findFirst(found.substituted, ({ text }) => {
      return names(text);
    }),
    (write) => {
      return DecisionSchema.cases.Deny.make({
        ...ownFixWhen(Predicate.isNotUndefined(options.hint)),
        fix: `Write the target path out without an expansion, so harness-kit can tell where it lies. ${refusalFix(options)}`,
        reason: `${write.form} writes to a path an expansion builds, which harness-kit cannot resolve; what it may expand to names a protected path (${Array.join(options.paths, ', ')}).`,
      });
    },
  );
};

/**
 * The refusal of raw text the parser could not read completely that names a protected path next to a word that may
 * write.
 */
const rawRefusal = (options: ProtectedPathsOptions, found: ShellWrites) => {
  return Option.as(
    Option.liftPredicate(found.unparsed, Function.constant(rawMention(options, found.unparsed))),
    DecisionSchema.cases.Deny.make({
      ...ownFixWhen(Predicate.isNotUndefined(options.hint)),
      fix: `Write the command so the shell parser reads it completely (close every quote and substitution). ${refusalFix(options)}`,
      reason: `harness-kit could not parse the command completely and matched its raw text: it names a protected path (${Array.join(options.paths, ', ')}) next to a word that may write it.`,
    }),
  );
};

/**
 * The refusal of a call whose writes the hook cannot resolve to paths: a write whose target an expansion builds from
 * text that names a protected path, a command hidden in text bash evaluates (`hiddenCode`), which may write anything, or
 * raw text the parser could not read completely that names a protected path. None otherwise.
 */
const unresolvedRefusal = (options: ProtectedPathsOptions, found: ShellWrites) => {
  const hidden = Option.map(found.hidden, (text) => {
    return DecisionSchema.cases.Deny.make({
      fix: HIDDEN_CODE_FIX,
      reason: `${hiddenCodeReason(text)} This configuration protects ${Array.join(options.paths, ', ')} from shell writes.`,
    });
  });

  return pipe(
    substitutedRefusal(options, found),
    Option.orElse(Function.constant(hidden)),
    Option.orElse(() => {
      return rawRefusal(options, found);
    }),
  );
};

/**
 * A part of a glob that is no wildcard: the pieces between its wildcard characters, without the slashes around them.
 */
const WILDCARD_RUN = /[*?{}[\]]+/u;

/**
 * The text that names the paths one brace alternative of a glob matches in code (`codeMentions`).
 */
const alternativeMentions = (alternative: string) => {
  if (!WILDCARD.test(alternative)) {
    return [alternative, pipe(alternative, String.split('/'), Array.lastNonEmpty)];
  }

  return pipe(alternative, String.split(WILDCARD_RUN), Array.map(String.replace(/^\/+/u, '')), Array.sortBy(Order.flip(Order.mapInput(Order.Number, String.length))), Array.head, Option.toArray);
};

/**
 * The text that names a protected path in code an interpreter runs: for each glob (its brace alternatives apart), the
 * path itself and its file name when it holds no wildcard (`config/master.key`, `master.key`), else its longest literal
 * piece, a folder with its slash (`.env` of `.env*`, `secrets/` of `secrets/**`). A glob of more alternatives than a guard reads gives none.
 */
const codeMentions = (options: ProtectedPathsOptions) => {
  const names = Array.flatMap(options.paths, (glob) => {
    return Array.flatMap(Option.getOrElse(braceAlternatives(glob), Function.constant([])), alternativeMentions);
  });

  return Array.dedupe(Array.filter(names, String.isNonEmpty));
};

/**
 * The text of a protected path that code names.
 */
interface Mention {
  readonly mention: string;
}

/**
 * The refusal of an interpreter run on code that names a protected path, which harness-kit cannot read for what it
 * writes.
 */
const interpreterRefusal = (options: ProtectedPathsOptions, { mention, program, where }: NamedCode<Mention>) => {
  return DecisionSchema.cases.Deny.make({
    ...ownFixWhen(Predicate.isNotUndefined(options.hint)),
    fix: refusalFix(options),
    reason: `${program} would run ${where}, which names \`${mention}\`, a protected path (${Array.join(options.paths, ', ')}) this configuration protects from shell writes; harness-kit cannot read what that code writes.`,
  });
};

/**
 * The refusal of the first interpreter run of a call whose code names a protected path (`interpreterNaming`); none when
 * no code it runs names one.
 */
const interpreterDecision = Effect.fnUntraced(function* (options: ProtectedPathsOptions, call: ToolCall, found: ShellWrites) {
  const mentions = codeMentions(options);

  const interpreted = yield* interpreterNaming(call, found, (code) => {
    return Option.map(
      Array.findFirst(mentions, (mention) => {
        return pipe(code, String.includes(mention));
      }),
      (mention): Mention => {
        return {
          mention,
        };
      },
    );
  });

  return Option.map(interpreted, (named) => {
    return interpreterRefusal(options, named);
  });
});

/**
 * The refusal of a call: its first write into a protected path, else what it cannot resolve that names one
 * (`unresolvedRefusal`), else an interpreter run whose code names one (`interpreterDecision`); none otherwise.
 */
const callRefusal = Effect.fnUntraced(function* (options: ProtectedPathsOptions, call: ToolCall, found: ShellWrites) {
  const write = yield* protectedWrite(options, [...found.writes, ...found.resolved]);

  if (Option.isSome(write)) {
    return Option.some<Decision>(
      DecisionSchema.cases.Deny.make({
        ...ownFixWhen(Predicate.isNotUndefined(options.hint)),
        fix: refusalFix(options),
        reason: `${write.value.form} would write ${write.value.path}, which this configuration protects from shell writes (${Array.join(options.paths, ', ')}).`,
      }),
    );
  }

  const unresolved = unresolvedRefusal(options, found);

  if (Option.isSome(unresolved)) {
    return unresolved;
  }

  return yield* interpreterDecision(options, call, found);
});

/**
 * The Decision of `protected-paths` for a Bash call: a deny for its first write into a protected path (from any folder
 * it may run in, or a removal of a folder holding one), else for a write or raw text it cannot resolve that names one
 * (`unresolvedRefusal`), else for an interpreter run whose code names one (`interpreterNaming`); else a question for a
 * write or evaluated code it cannot resolve, or a pattern that may name a protected path; else an allow.
 */
const protectedPathsDecision = (options: ProtectedPathsOptions) => {
  return Effect.fnUntraced(function* (call: ToolCall) {
    const found = yield* callWrites(call);
    const refusal = yield* callRefusal(options, call, found);

    if (Option.isSome(refusal)) {
      return refusal.value;
    }

    const pattern = yield* patternReach(options, found.patterns);

    const question = unresolvedQuestion(found, pattern, `the paths this configuration protects (${Array.join(options.paths, ', ')})`);

    return Option.getOrElse<Decision, Decision>(question, () => {
      return DecisionSchema.cases.Allow.make({});
    });
  });
};

/**
 * The rule of `protected-paths` (`protected-paths-constructor.ts`): it decides the `PreToolUse` calls its constructor's matchers name.
 */
export const protectedPathsRule = (options: ProtectedPathsOptions): RuleRun => {
  return toolCallRule(protectedPathsDecision(options));
};
