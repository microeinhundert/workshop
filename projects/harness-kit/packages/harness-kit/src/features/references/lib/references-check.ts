import { Array, Effect, FileSystem, Function, Option, Predicate } from 'effect';

import { PolicyRoot } from '#src/features/project/model/policy-root.ts';
import { ProjectResolver } from '#src/features/project/model/project-resolver.ts';
import { bareReferences, type ReferenceScan } from '#src/features/references/model/bare-references.ts';
import { transcriptReply } from '#src/features/references/model/final-reply.ts';
import { ReferenceKindSchema, type ReferencesOptions } from '#src/features/references/model/references-options.ts';
import type { Objection, StopInput } from '#src/features/session/lib/stop-check.ts';
import type { Touch } from '#src/features/session/model/touch.ts';
import { Tracker } from '#src/features/tracker/model/tracker.ts';
import { absentWhenUnreadable } from '#src/shared/lib/absent-when-unreadable.ts';
import { RegExpTextSchema } from '#src/shared/model/regexp-text.ts';

/**
 * The pattern of a tracker key when the tracker cannot say: a project key of capitals and digits, a dash and a number.
 */
const DEFAULT_KEY_PATTERN = RegExpTextSchema.make('[A-Z][A-Z0-9]*-[0-9]+');

/**
 * The final reply of a stop: Claude Code's `last_assistant_message`, else the last assistant message of the transcript;
 * none when neither can be read.
 */
const finalReply = Effect.fnUntraced(function* (input: StopInput) {
  if (Option.isSome(input.lastAssistantMessage)) {
    return input.lastAssistantMessage;
  }

  const fileSystem = yield* FileSystem.FileSystem;
  const transcript = yield* absentWhenUnreadable(fileSystem.readFileString(input.transcriptPath));

  return Option.flatMap(transcript, transcriptReply);
});

/**
 * The project prefixes of tracker keys: the configured ones, else the tracker projects of the repository's project.
 */
const keyPrefixes = Effect.fnUntraced(function* (options: ReferencesOptions) {
  if (Predicate.isNotUndefined(options.keyPrefixes)) {
    return options.keyPrefixes;
  }

  const { root } = yield* PolicyRoot;
  const projectResolver = yield* ProjectResolver;
  const project = yield* Effect.option(projectResolver.resolve(root));

  return Option.match(project, {
    onNone: Array.empty<string>,
    onSome: (found) => {
      return found.tracker.projects;
    },
  });
});

/**
 * The pattern of the tracker's keys, as its `capabilities` report it, else the common one.
 */
const keyPattern = Effect.gen(function* () {
  const tracker = yield* Tracker;
  const capabilities = yield* Effect.option(tracker.capabilities({}));

  return Option.match(capabilities, {
    onNone: Function.constant(DEFAULT_KEY_PATTERN),
    onSome: (found) => {
      return found.keyPattern;
    },
  });
});

/**
 * What the scan looks for: tracker keys only where prefixes are known, so the tracker is asked only then.
 */
const referenceScan = Effect.fnUntraced(function* (options: ReferencesOptions) {
  const kinds = options.kinds ?? ReferenceKindSchema.literals;
  const prefixes = Array.contains(kinds, 'tracker_key') ? yield* keyPrefixes(options) : [];

  const scan: ReferenceScan = {
    keyPattern: Array.isReadonlyArrayNonEmpty(prefixes) ? yield* keyPattern : DEFAULT_KEY_PATTERN,
    keyPrefixes: prefixes,
    kinds,
  };

  return scan;
});

/**
 * The objection to the bare references of a reply.
 */
const bareObjection = (bare: readonly string[], options: ReferencesOptions): Objection => {
  const guide = Option.match(Option.fromUndefinedOr(options.ruleDoc), {
    onNone: Function.constant(''),
    onSome: (document) => {
      return ` (${document})`;
    },
  });

  return {
    fix: `Restate each with its link, the reference alone as the link's text and not a title, such as [#32](https://github.com/<owner>/<repo>/pull/32)${guide}, and end the turn again.`,
    reason: `Bare reference: ${Array.join(bare, ', ')}.`,
    state: Array.join(bare, '\n'),
  };
};

/**
 * The `judge` of the references check (P14): every bare tracker key, `#123`, `owner/repo#123` or "PR 123" in the final
 * reply must be a link (`bareReferences`). A reply that cannot be read passes.
 */
export const judgeReferences = (options: ReferencesOptions) => {
  return Effect.fnUntraced(function* (_touches: readonly Touch[], input: StopInput) {
    const reply = yield* finalReply(input);

    if (Option.isNone(reply)) {
      return Option.none<Objection>();
    }

    const scan = yield* referenceScan(options);
    const bare = bareReferences(reply.value, scan);

    return Option.map(
      Array.match(bare, {
        onEmpty: Option.none,
        onNonEmpty: Option.some,
      }),
      (found) => {
        return bareObjection(found, options);
      },
    );
  });
};
