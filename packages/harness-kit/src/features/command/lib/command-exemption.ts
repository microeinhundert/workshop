import type { Invocation, ParseResult } from '@microeinhundert/harness-kit-shell-syntax';
import { Array, Effect, Function, Option, Path, pipe, Predicate } from 'effect';

import { commonGitDir } from '#src/features/command/api/repository-identity.ts';
import type { ScreenedCall } from '#src/features/command/lib/context-screening.ts';
import type { CommandCall } from '#src/features/command/model/command-call.ts';
import { type ChainLink, isPlainCd, runsAfterPlainChain, sameSpan, topLevelLinks } from '#src/features/command/model/command-chain.ts';
import { optionValue } from '#src/features/command/model/command-context.ts';
import type { CommandTable } from '#src/features/command/model/command-table.ts';
import { DecisionSchema } from '#src/features/hook/model/decision.ts';
import { repositoryRoot } from '#src/features/project/api/repository-root.ts';
import { standardCommands } from '#src/shared/model/command-words.ts';

/**
 * A line the parser read, as a table screens it: the table, the parse result, the commands it runs and the session's
 * folder.
 */
export interface ParsedLine {
  readonly cwd: string;
  readonly read: readonly Invocation[];
  readonly result: ParseResult;
  readonly table: CommandTable;
}

/**
 * What the exemption needs to know of a line: the line, its top-level links, the commands the table refuses in it, and
 * the common git dir of the session's repository.
 */
interface ExemptionLine {
  readonly line: ParsedLine;
  readonly links: readonly ChainLink[];
  readonly refused: readonly Invocation[];
  readonly repository: Option.Option<string>;
}

/**
 * The invocation a top-level link runs, when the parser read it there with no wrapper.
 */
const linkInvocation = (read: readonly Invocation[], link: ChainLink) => {
  return Option.flatMap(link.command, (command) => {
    return Array.findFirst(read, (invocation) => {
      return Array.isReadonlyArrayEmpty(invocation.wrappers) && sameSpan(invocation.segment, command.span);
    });
  });
};

/**
 * Whether a link before a command keeps the folder it runs in certain: a plain `cd`, or a command the table refuses
 * itself, which is judged on its own.
 */
const passes = (exemption: ExemptionLine): Predicate.Predicate<ChainLink> => {
  return (link) => {
    const isCd = Option.exists(link.command, (command) => {
      return isPlainCd(command, exemption.line.result.source);
    });

    return (
      isCd ||
      Option.exists(linkInvocation(exemption.line.read, link), (linked) => {
        return Array.contains(exemption.refused, linked);
      })
    );
  };
};

/**
 * The folder a command of the tool surely runs in: the folder the parser followed it to, moved by the table's folder
 * option when it has one (`--prefix <folder>`); none when the parser could not follow it.
 */
const surelyRunsIn = Effect.fnUntraced(function* (table: CommandTable, call: CommandCall, invocation: Invocation) {
  const path = yield* Path.Path;
  const folderFlags = table.exemptWhen?.outsideRepository.folderFlags ?? [];

  const folder = pipe(
    invocation.command,
    standardCommands,
    Array.head,
    Option.flatMap((command) => {
      return Option.fromUndefinedOr(command.options.cwd);
    }),
  );

  const moved = Array.findFirst(folderFlags, (flag) => {
    return optionValue(call.args, flag);
  });

  return Option.map(folder, (base) => {
    return Option.match(moved, {
      onNone: Function.constant(base),
      onSome: (target) => {
        return path.resolve(base, target);
      },
    });
  });
});

/**
 * Whether a refused command of the tool is exempt because it surely runs in another repository: it runs on the line's
 * top level, behind no wrapper, after nothing but plain `cd`s and commands the table refuses itself, joined by `;` or
 * `&&`, and its folder lies in a repository whose common git dir differs from the session's.
 */
const isExempt = Effect.fnUntraced(function* (exemption: ExemptionLine, call: CommandCall, invocation: Invocation) {
  if (!Array.isReadonlyArrayEmpty(invocation.wrappers) || !runsAfterPlainChain(exemption.links, invocation.segment, passes(exemption))) {
    return false;
  }

  const folder = yield* surelyRunsIn(exemption.line.table, call, invocation);
  const common = yield* Effect.transposeOption(Option.map(folder, commonGitDir));

  return Option.exists(Option.flatten(common), (found) => {
    return !Option.contains(exemption.repository, found);
  });
});

/**
 * The commands the table refuses in a line, as the parser read them.
 */
const refusedInvocations = (screened: readonly ScreenedCall[]) => {
  return Array.flatMap(screened, ({ call, decision }): readonly Invocation[] => {
    if (DecisionSchema.guards.Allow(decision)) {
      return [];
    }

    return Option.toArray(call.invocation);
  });
};

/**
 * What the exemption knows of a line.
 */
const exemptionOf = Effect.fnUntraced(function* (line: ParsedLine, screened: readonly ScreenedCall[]) {
  const root = yield* repositoryRoot(Option.some(line.cwd));
  const repository = yield* commonGitDir(root);

  const exemption: ExemptionLine = {
    line,
    links: topLevelLinks(line.result.script, line.result.source),
    refused: refusedInvocations(screened),
    repository,
  };

  return exemption;
});

/**
 * A screened command with its refusal turned into an allow when it is exempt.
 */
const exempted = (exemption: ExemptionLine) => {
  return (entry: ScreenedCall) => {
    if (DecisionSchema.guards.Allow(entry.decision) || Option.isNone(entry.call.invocation)) {
      return Effect.succeed(entry);
    }

    return Effect.map(isExempt(exemption, entry.call, entry.call.invocation.value), (exempt): ScreenedCall => {
      if (!exempt) {
        return entry;
      }

      return {
        call: entry.call,
        decision: DecisionSchema.cases.Allow.make({}),
      };
    });
  };
};

/**
 * The parsed commands of a line with each exempt refusal turned into an allow, for a table with `exemptWhen`.
 */
export const withExemptions = Effect.fnUntraced(function* (line: ParsedLine, screened: readonly ScreenedCall[]) {
  if (Predicate.isUndefined(line.table.exemptWhen)) {
    return screened;
  }

  const exemption = yield* exemptionOf(line, screened);

  return yield* Effect.forEach(screened, exempted(exemption), {
    concurrency: 1,
  });
});
