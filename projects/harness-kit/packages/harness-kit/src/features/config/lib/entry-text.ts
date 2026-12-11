import { filledPlaceholders, mentionsPlaceholder } from '@microeinhundert/kit-foundation';
import { Effect, Function, Match, Option, Predicate, String, Struct } from 'effect';

import { CALL_PLACEHOLDERS } from '#src/features/config/model/hint-placeholders.ts';
import type { ConstructorServices, PolicyRule } from '#src/features/config/model/policy-constructor.ts';
import { type HookInput, HookInputSchema } from '#src/features/hook/model/claude-code/hook-input-codec.ts';
import { type Decision, DecisionSchema, type Facts } from '#src/features/hook/model/decision.ts';
import type { PolicyServices } from '#src/features/project/model/policy-root.ts';
import { SessionState } from '#src/features/session/api/session-state.ts';

/**
 * The text an entry gives every refusal of its Policy.
 */
export interface EntryText {
  /**
   * Replaces the fix of every refusal of the Policy.
   */
  readonly hint?: string;
  /**
   * The document every refusal names.
   */
  readonly ruleDoc?: string;
}

/**
 * The fix of a refusal as the Policy wrote it: the text, the facts its placeholders may name, and whether an option of
 * the Policy wrote it.
 */
interface WrittenFix {
  readonly facts?: Facts;
  readonly fix: string;
  readonly ownFix?: boolean;
}

/**
 * The branch the call's working copy is on, as the session state reads it; empty when it is detached or no repository.
 */
const branchOf = Effect.fnUntraced(function* (input: HookInput) {
  const sessionState = yield* SessionState;
  const checkout = yield* sessionState.checkout(input.cwd);

  return Option.getOrElse(
    Option.flatMap(checkout, ({ branch }) => {
      return branch;
    }),
    Function.constant(''),
  );
});

/**
 * The facts of a hook call that a hint names: the command of a Bash call and the file an editing tool writes, as the
 * call gives them, and the call's branch, looked up only when the hint names it.
 */
const callFacts = Effect.fnUntraced(function* (input: HookInput, hint: string) {
  const call = Option.liftPredicate(input, HookInputSchema.isAnyOf(['PostToolUse', 'PreToolUse']));

  const command = Option.flatMap(call, ({ toolInput }) => {
    return toolInput.command;
  });

  const file = Option.flatMap(call, ({ toolInput }) => {
    return Option.orElse(toolInput.filePath, Function.constant(toolInput.notebookPath));
  });

  const branch = mentionsPlaceholder(hint, 'branch') ? yield* branchOf(input) : '';

  const facts: Facts = {
    branch,
    command: Option.getOrElse(command, Function.constant('')),
    path: Option.getOrElse(file, Function.constant('')),
  };

  return facts;
});

/**
 * The entry's hint filled from the call and the refusal's own facts.
 */
const filledHint = Effect.fnUntraced(function* (hint: string, input: HookInput, facts: Facts) {
  const fromCall = yield* callFacts(input, hint);

  return filledPlaceholders(hint, Struct.assign(fromCall, facts));
});

/**
 * The fix an entry's text gives a refusal: the entry's `hint` with its placeholders filled, unless a Policy's own
 * option wrote the fix; then `ruleDoc`, named once.
 */
const entryFix = Effect.fnUntraced(function* (text: EntryText, input: HookInput, written: WrittenFix) {
  const useHint = Predicate.isNotUndefined(text.hint) && written.ownFix !== true;
  const filled = useHint ? yield* filledHint(text.hint ?? '', input, written.facts ?? {}) : written.fix;

  if (Predicate.isUndefined(text.ruleDoc) || String.includes(filled, text.ruleDoc)) {
    return filled;
  }

  return `${filled}\nSee ${text.ruleDoc}.`;
});

/**
 * A question with the entry's text after its reason.
 */
const entryQuestion = Effect.fnUntraced(function* (text: EntryText, input: HookInput, reason: string) {
  const note = yield* entryFix(text, input, {
    fix: '',
  });

  if (String.isEmpty(note)) {
    return reason;
  }

  return `${reason} ${note}`;
});

/**
 * A question of a Policy.
 */
type AskDecision = Extract<
  Decision,
  {
    readonly _tag: 'Ask';
  }
>;

/**
 * A question with the entry's text, except one that merges what a guard could not resolve, which keeps the kit's own.
 */
const textedAsk = (text: EntryText, input: HookInput, ask: AskDecision) => {
  if (Predicate.isNotUndefined(ask.unresolved)) {
    return Effect.succeed<Decision>(ask);
  }

  return Effect.map(entryQuestion(text, input, ask.reason), (reason): Decision => {
    return DecisionSchema.cases.Ask.make({
      reason,
    });
  });
};

/**
 * The reason and the fix a refusal is made of.
 */
interface RefusalText {
  readonly fix: string;
  readonly reason: string;
}

/**
 * The stop block with the given reason and fix.
 */
const blockStop = (refusal: RefusalText): Decision => {
  return DecisionSchema.cases.BlockStop.make(refusal);
};

/**
 * The denial with the given reason and fix.
 */
const denial = (refusal: RefusalText): Decision => {
  return DecisionSchema.cases.Deny.make(refusal);
};

/**
 * A refusal as the Policy wrote it: its reason and fix, and what the entry's text needs of them.
 */
interface Refusal extends WrittenFix {
  readonly reason: string;
}

/**
 * A refusal's fix with the entry's text applied, as the Decision the given constructor makes of it; the reason stays
 * the kit's own.
 */
const textedRefusal = (text: EntryText, input: HookInput, refusal: Refusal) => {
  return (make: (texted: RefusalText) => Decision) => {
    return Effect.map(entryFix(text, input, refusal), (fix) => {
      return make({
        fix,
        reason: refusal.reason,
      });
    });
  };
};

/**
 * A Decision with the entry's text applied: the fix of a deny or a stop block is the entry's `hint` (the Policy's own
 * option wins) and names its `ruleDoc`; a question gets both after its reason. The reason stays the kit's own.
 */
const withText = (text: EntryText, input: HookInput) => {
  return (decision: Decision) => {
    return Match.valueTags(decision, {
      Allow: (allow) => {
        return Effect.succeed<Decision>(allow);
      },
      Ask: (ask) => {
        return textedAsk(text, input, ask);
      },
      BlockStop: (block) => {
        return textedRefusal(text, input, block)(blockStop);
      },
      Context: (context) => {
        return Effect.succeed<Decision>(context);
      },
      Deny: (deny) => {
        return textedRefusal(text, input, deny)(denial);
      },
    });
  };
};

/**
 * The names an entry's `hint` may use: the call's ({@link CALL_PLACEHOLDERS}) and the ones its constructor documents.
 */
export const hintPlaceholders = (facts: readonly string[]) => {
  return [...CALL_PLACEHOLDERS, ...facts];
};

/**
 * A rule whose refusals carry the entry's `hint` and `ruleDoc`; a rule of an entry that gives neither stays as it is.
 */
export const withEntryText = (rule: PolicyRule, text: EntryText): PolicyRule => {
  if (Predicate.isUndefined(text.hint) && Predicate.isUndefined(text.ruleDoc)) {
    return rule;
  }

  return {
    ...rule,
    run: (input) => {
      return Effect.flatMap(rule.run(input), (decision): Effect.Effect<Decision, Error, ConstructorServices | PolicyServices> => {
        return withText(text, input)(decision);
      });
    },
  };
};
