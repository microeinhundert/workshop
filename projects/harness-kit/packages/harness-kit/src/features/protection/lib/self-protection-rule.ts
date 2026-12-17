import { Array, Effect, Option, Path, pipe, String } from 'effect';

import type { RuleRun } from '#src/features/config/lib/built-in-constructor.ts';
import { ConfigChain } from '#src/features/config/model/config-chain.ts';
import { type HookInput, HookInputSchema } from '#src/features/hook/model/claude-code/hook-input-codec.ts';
import { DecisionSchema } from '#src/features/hook/model/decision.ts';
import { withDirectoryInputs } from '#src/features/protection/lib/input-directories.ts';
import { type InterpreterMention, interpreterMention } from '#src/features/protection/lib/interpreter-code.ts';
import { describeArea, type SelfProtectionOptions } from '#src/features/protection/lib/self-protection-constructor.ts';
import { callWrites, HIDDEN_CODE_FIX, hiddenCodeReason, projectFolder, type ToolCall, unreadSuffix, unresolvedQuestion, WRITE_MARKER } from '#src/features/protection/lib/tool-call-writes.ts';
import { mentionedInPieces, mentionsArea, patternWrite, type ProtectedArea, ProtectedAreaSchema, type ProtectedPlaces, type ProtectedWrite, protectedWrite } from '#src/features/protection/model/protected-areas.ts';
import type { SubstitutedWrite } from '#src/features/protection/model/redirection-targets.ts';
import type { ShellWrites } from '#src/features/protection/model/shell-writes.ts';
import type { Unresolved } from '#src/features/protection/model/write-resolution.ts';
import { findCheckout } from '#src/features/session/api/git-checkout.ts';
import { STATE_FOLDER, temporaryStateRoot } from '#src/features/session/api/state-entry.ts';
import { sessionVariable } from '#src/shared/lib/session-variable.ts';

/**
 * The settings files of the project and of the user (`CLAUDE_CONFIG_DIR`, else `~/.claude`).
 */
const settingsFiles = Effect.fnUntraced(function* (project: string) {
  const path = yield* Path.Path;
  const home = yield* sessionVariable('HOME');
  const configured = yield* sessionVariable('CLAUDE_CONFIG_DIR');

  const userFolder = Option.orElse(configured, () => {
    return Option.map(home, (folder) => {
      return path.join(folder, '.claude');
    });
  });

  return Array.flatMap([path.join(project, '.claude'), ...Option.toArray(userFolder)], (folder) => {
    return [path.join(folder, 'settings.json'), path.join(folder, 'settings.local.json')];
  });
});

/**
 * The state folders of the project's working copy and of the temporary folder.
 */
const stateFolders = Effect.fnUntraced(function* (project: string) {
  const path = yield* Path.Path;
  const checkout = yield* findCheckout(project);
  const temporaryRoot = yield* temporaryStateRoot;

  const checkoutFolder = Option.map(checkout, ({ gitDir }) => {
    return path.join(gitDir, STATE_FOLDER);
  });

  return [...Option.toArray(checkoutFolder), temporaryRoot];
});

/**
 * Where the protected areas lie for a call: the loaded configuration's files, the settings of the project and of the
 * user, the hooks of the plugin that runs the hook (`CLAUDE_PLUGIN_ROOT`), and the state folders.
 */
const protectedPlaces = Effect.fnUntraced(function* (input: HookInput) {
  const path = yield* Path.Path;
  const configChain = yield* ConfigChain;
  const project = yield* projectFolder(input);
  const pluginRoot = yield* sessionVariable('CLAUDE_PLUGIN_ROOT');
  const settings = yield* settingsFiles(project);
  const state = yield* stateFolders(project);

  const pluginHooks = Option.map(pluginRoot, (root) => {
    return path.join(root, 'hooks', 'hooks.json');
  });

  const places: ProtectedPlaces = {
    config: [...configChain.files, ...configChain.allowFiles, ...configChain.logFiles],
    pluginHooks: Option.toArray(pluginHooks),
    settings,
    state,
  };

  return places;
});

/**
 * The step that clears a refused write into an area.
 */
const refusalFix = (area: ProtectedArea, file: string) => {
  return `Leave ${file} as it is and hand the change to the person running the session; reading it is unaffected. Only they may change ${describeArea(area)}: they edit the harness configuration and run \`harness-kit settings sync\`.`;
};

/**
 * The areas a configuration guards.
 */
const guardedAreas = (options: SelfProtectionOptions) => {
  return Array.filter(ProtectedAreaSchema.literals, (area) => {
    return options[area];
  });
};

/**
 * The refusal of a write into a protected area.
 */
const writeRefusal = ({ area, write }: ProtectedWrite) => {
  return DecisionSchema.cases.Deny.make({
    fix: refusalFix(area, write.path),
    reason: `${write.form} would write ${write.path}, ${describeArea(area)}, which harness-kit protects from the agent.`,
  });
};

/**
 * The refusal of a command the parser could not read completely whose raw text mentions a protected area.
 */
const rawRefusal = (area: ProtectedArea, unread: Option.Option<string>) => {
  return DecisionSchema.cases.Deny.make({
    fix: `Write the command so the shell parser reads it completely (close every quote and substitution). ${refusalFix(area, 'the file')}`,
    reason: `harness-kit could not parse the command completely and matched its raw text${unreadSuffix(unread)}: it mentions ${describeArea(area)} next to a word that may write it.`,
  });
};

/**
 * The refusal of a command that hides a command substitution in text bash evaluates (`hiddenCode`).
 */
const hiddenRefusal = (text: string) => {
  return DecisionSchema.cases.Deny.make({
    fix: HIDDEN_CODE_FIX,
    reason: hiddenCodeReason(text),
  });
};

/**
 * A variable, parameter expansion, command substitution or backtick substitution in a word.
 */
const EXPANSION = /\$\{[^}]*\}?|\$\([^)]*\)?|\$\w+|`[^`]*`?/gu;

/**
 * The expansions and substitutions in the text of a target, as the sentence that names what harness-kit cannot resolve
 * in it (`` (`$f`) ``); nothing when the text holds none.
 */
const expansionsIn = (text: string) => {
  const found = pipe(
    text,
    String.matchAll(EXPANSION),
    Array.fromIterable,
    Array.map(([word]) => {
      return `\`${word}\``;
    }),
    Array.dedupe,
  );

  if (!Array.isReadonlyArrayNonEmpty(found)) {
    return '';
  }

  return ` (${Array.join(found, ', ')})`;
};

/**
 * The refusal of a redirection whose target a substitution builds from text that names a protected area.
 */
const substitutedRefusal = (unread: Option.Option<string>) => {
  return ({ area, mention, write }: SubstitutedArea) => {
    const built = pipe(expansionsIn(write.target), String.concat(unreadSuffix(unread)));

    return DecisionSchema.cases.Deny.make({
      fix: `Write the target path out without an expansion or command substitution, so harness-kit can tell where it lies. ${refusalFix(area, 'the file')}`,
      reason: `${write.form} writes to a path an expansion or command substitution builds (${write.text}), which harness-kit cannot resolve${built}; its text names \`${mention}\`, part of ${describeArea(area)}, which harness-kit protects from the agent.`,
    });
  };
};

/**
 * The refusal of a language interpreter run on code that names a protected area, which harness-kit cannot read for what
 * it writes: the name alone is the cause, so the fix says how to change another file with code that names it.
 */
const interpreterRefusal = ({ area, mention, program, quote, text, where }: InterpreterMention) => {
  const quoted = String.isNonEmpty(quote) ? ` (in ${quote})` : '';

  return DecisionSchema.cases.Deny.make({
    fix: `If the code only names \`${mention}\` and changes another file, make that change with the Edit or Write tool, which harness-kit judges by the file it writes. Otherwise: ${refusalFix(area, mention)}`,
    reason: `${program} would run ${where}; ${text} names \`${mention}\`${quoted}, part of ${describeArea(area)}, which harness-kit protects from the agent. harness-kit cannot read what that code writes, so it is refused for naming it, even in a string or a comment, whether or not the code writes there.`,
  });
};

/**
 * A write whose target an expansion builds from text that names a guarded area: the area and the place of it the text
 * names.
 */
interface SubstitutedArea {
  readonly area: ProtectedArea;
  readonly mention: string;
  readonly write: SubstitutedWrite;
}

/**
 * The first write whose target an expansion or substitution builds from text that names a guarded area, with the area
 * and the place the text names.
 */
const substitutedArea = (places: ProtectedPlaces, guarded: readonly ProtectedArea[], substituted: readonly SubstitutedWrite[]) => {
  return Array.findFirst(substituted, (write) => {
    return Array.findFirst(guarded, (area) => {
      return Option.map(mentionedInPieces(places, write.text, area), (mention): SubstitutedArea => {
        return {
          area,
          mention,
          write,
        };
      });
    });
  });
};

/**
 * The guarded area raw text mentions next to a word that may write, for a command the parser could not read
 * completely.
 */
const mentionedArea = (places: ProtectedPlaces, guarded: readonly ProtectedArea[], unparsed: Option.Option<string>) => {
  return pipe(
    unparsed,
    Option.filter((raw) => {
      return WRITE_MARKER.test(raw);
    }),
    Option.flatMap((raw) => {
      return Array.findFirst(guarded, mentionsArea(places, raw));
    }),
  );
};

/**
 * The guarded areas as a question names them.
 */
const guardedText = (guarded: readonly ProtectedArea[]) => {
  return Array.join(Array.map(guarded, describeArea), ', ');
};

/**
 * The question about a Bash command whose writes or evaluated code self-protection cannot resolve, or whose writes
 * name a pattern that may expand into a guarded area; none when it resolves everything.
 */
const protectionQuestion = (places: ProtectedPlaces, guarded: readonly ProtectedArea[], found: ShellWrites) => {
  const pattern = Option.toArray(
    Option.map(patternWrite(places, guarded, found.patterns), ({ area, write }): Unresolved => {
      return {
        text: `${write.form} ${write.path}`,
        why: `a pattern the shell expands, which may name ${describeArea(area)}`,
      };
    }),
  );

  return unresolvedQuestion(found, pattern, guardedText(guarded));
};

/**
 * The refusal of the first write a command makes into a guarded area, whether named, built by an expansion or found in
 * the raw text of a command the parser could not read completely; none when it makes none.
 */
const writeDecision = (places: ProtectedPlaces, guarded: readonly ProtectedArea[], found: ShellWrites) => {
  return pipe(
    Option.map(found.hidden, hiddenRefusal),
    Option.orElse(() => {
      return Option.map(protectedWrite(places, guarded, [...found.writes, ...found.resolved]), writeRefusal);
    }),
    Option.orElse(() => {
      return Option.map(substitutedArea(places, guarded, found.substituted), substitutedRefusal(found.unread));
    }),
    Option.orElse(() => {
      return Option.map(mentionedArea(places, guarded, found.unparsed), (area) => {
        return rawRefusal(area, found.unread);
      });
    }),
  );
};

/**
 * The Decision of self-protection for a tool call: a deny for a command hidden in text bash evaluates, for the first
 * write that resolves into a guarded area (from any folder it may run in), for a write whose target an expansion builds
 * from text that names a guarded area, or, for a Bash command the parser cannot read completely, for raw text that
 * mentions a guarded area next to a word that may write; else a deny for an interpreter run whose code names a guarded
 * place (`interpreterMention`); else a question for a write or evaluated code it cannot resolve, or a pattern that may
 * name a guarded area; else an allow.
 */
const decideCall = Effect.fnUntraced(function* (call: ToolCall, guarded: readonly ProtectedArea[]) {
  const places = yield* protectedPlaces(call);
  const found = yield* callWrites(call);

  const refusal = writeDecision(places, guarded, found);

  if (Option.isSome(refusal)) {
    return refusal.value;
  }

  const interpreted = yield* interpreterMention(
    call,
    {
      guarded,
      places,
    },
    found,
  );

  if (Option.isSome(interpreted)) {
    return interpreterRefusal(interpreted.value);
  }

  const asked = yield* withDirectoryInputs(found);

  return Option.getOrElse(protectionQuestion(places, guarded, asked), () => {
    return DecisionSchema.cases.Allow.make({});
  });
});

/**
 * Self-protection's decision for a tool call (`decideCall`); an allow while every area is off.
 */
const protectionDecision = (options: SelfProtectionOptions) => {
  const guarded = guardedAreas(options);

  return (call: ToolCall) => {
    if (!Array.isReadonlyArrayNonEmpty(guarded)) {
      return Effect.succeed(DecisionSchema.cases.Allow.make({}));
    }

    return decideCall(call, guarded);
  };
};

/**
 * Self-protection's rule: it decides tool calls of Bash and the editing tools (`self-protection-constructor.ts`).
 */
export const selfProtectionRule = (options: SelfProtectionOptions): RuleRun => {
  const decide = protectionDecision(options);

  return (input: HookInput) => {
    return Option.match(Option.liftPredicate(input, HookInputSchema.isAnyOf(['PreToolUse'])), {
      onNone: () => {
        return Effect.succeed(DecisionSchema.cases.Allow.make({}));
      },
      onSome: decide,
    });
  };
};
