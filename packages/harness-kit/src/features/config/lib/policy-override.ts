import { Array, Config, Effect, FileSystem, Function, Match, Option, Path, pipe, Predicate, Result, String } from 'effect';

import type { HookInput } from '#src/features/hook/model/claude-code/hook-input-codec.ts';
import { type Decision, DecisionSchema } from '#src/features/hook/model/decision.ts';
import type { Policy, PolicyOverride } from '#src/features/hook/model/policy.ts';

/**
 * The values of an override variable that leave it off.
 */
const OFF_VALUES = ['', '0'];

/**
 * The prefix that names a file in the home folder.
 */
const HOME_PREFIX = '~/';

/**
 * The text of a Decision that refuses: its reason; none for a Decision that lets the call through.
 */
const refusalReason = (decision: Decision) => {
  return Match.valueTags(decision, {
    Allow: Option.none<string>,
    Ask: ({ reason }) => {
      return Option.some(reason);
    },
    BlockStop: ({ reason }) => {
      return Option.some(reason);
    },
    Context: Option.none<string>,
    Deny: ({ reason }) => {
      return Option.some(reason);
    },
  });
};

/**
 * A variable of the environment the hook runs in, which Claude Code gives it from the session's start: never one a
 * screened command sets, which is only text to the hook.
 */
const variable = (name: string) => {
  return Config.option(Config.String(name)).pipe(
    Effect.orElseSucceed(() => {
      return Option.none<string>();
    }),
  );
};

/**
 * The override an environment variable gives: on when it is set to anything but nothing or `0`.
 */
const variableSource = (name: string) => {
  return Effect.map(variable(name), (value) => {
    return pipe(
      value,
      Option.filter((text) => {
        return !Array.contains(OFF_VALUES, String.trim(text));
      }),
      Option.as(`the environment variable ${name}`),
    );
  });
};

/**
 * The absolute path of an allow file: `~/` names the home folder, and a relative path starts from it.
 */
export const allowFilePath = Effect.fnUntraced(function* (file: string) {
  const path = yield* Path.Path;
  const home = yield* Effect.map(variable('HOME'), Option.getOrElse(Function.constant('/')));

  if (pipe(file, String.startsWith(HOME_PREFIX))) {
    return path.join(home, pipe(file, String.slice(HOME_PREFIX.length)));
  }

  return path.resolve(home, file);
});

/**
 * Whether a path lies in the given folder or is the folder itself.
 */
const inside = (path: Path.Path, folder: string, file: string) => {
  const relative = path.relative(folder, file);

  return !pipe(relative, String.startsWith('..')) && !path.isAbsolute(relative);
};

/**
 * The ids an allow file lists: its lines without comments and blanks.
 */
const listedIds = (text: string) => {
  return pipe(
    text,
    String.split('\n'),
    Array.filterMap((line) => {
      const id = pipe(line, String.split('#'), Array.headNonEmpty, String.trim);

      if (String.isEmpty(id)) {
        return Result.failVoid;
      }

      return Result.succeed(id);
    }),
  );
};

/**
 * The override a user-level allow file gives a Policy: on when one of its lines is the Policy's id. A file in the
 * project the call works in, which the agent could write, and a file that cannot be read give none.
 */
const allowFileSource = Effect.fnUntraced(function* (policy: Pick<Policy, 'id'>, file: string, input: HookInput) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const allowFile = yield* allowFilePath(file);
  const project = yield* Effect.map(variable('CLAUDE_PROJECT_DIR'), Option.getOrElse(Function.constant(input.cwd)));

  if (inside(path, path.resolve(project), allowFile)) {
    return Option.none<string>();
  }

  const text = yield* fileSystem.readFileString(allowFile).pipe(Effect.option);

  return pipe(
    text,
    Option.filter((content) => {
      return Array.contains(listedIds(content), policy.id);
    }),
    Option.as(`the allow file ${allowFile}`),
  );
});

/**
 * The first source of an override that is on for the call: the environment variable, then the allow file.
 */
const activeSource = (policy: Pick<Policy, 'id'>, override: PolicyOverride, input: HookInput) => {
  const sources = [
    Option.map(Option.fromUndefinedOr(override.env), variableSource),
    Option.map(Option.fromUndefinedOr(override.allowFile), (file) => {
      return allowFileSource(policy, file, input);
    }),
  ];

  return Effect.all(Array.getSomes(sources), {
    concurrency: 1,
  }).pipe(Effect.map(Array.findFirst(Option.isSome)), Effect.map(Option.flatten));
};

/**
 * The Decision of a Policy once its override is looked at: a refusal the override lets through becomes a note that
 * names the override, the Policy and what it refused; every other Decision stays.
 */
const overriddenDecision = (policy: Pick<Policy, 'id'>, override: PolicyOverride, input: HookInput) => {
  return (decision: Decision) => {
    return Option.match(refusalReason(decision), {
      onNone: () => {
        return Effect.succeed(decision);
      },
      onSome: (reason) => {
        return Effect.map(
          activeSource(policy, override, input),
          Option.match({
            onNone: Function.constant(decision),
            onSome: (source): Decision => {
              return DecisionSchema.cases.Context.make({
                text: `Override: ${source} lets through what Policy ${policy.id} refuses (${reason}).`,
              });
            },
          }),
        );
      },
    });
  };
};

/**
 * A Policy with its override applied: when the override is on for a call it refuses, the refusal becomes a note in the
 * hook's output naming the override. Only that Policy is loosened, and only the environment the session started with
 * and the user's allow file are read, so a screened command cannot set its own override. A Policy without an override
 * stays as it is.
 */
export const withOverride = <Requirements>(policy: Policy<Requirements>): Policy<FileSystem.FileSystem | Path.Path | Requirements> => {
  const { override } = policy;

  if (Predicate.isUndefined(override)) {
    return policy;
  }

  return {
    ...policy,
    run: (input) => {
      return Effect.flatMap(policy.run(input), overriddenDecision(policy, override, input));
    },
  };
};
