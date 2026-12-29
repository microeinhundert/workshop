import { Array, Duration, Effect, Option, pipe, Result, Schema, String } from 'effect';

import { PolicyConstructorNameSchema } from '#src/features/config/model/harness-config.ts';
import { policyConstructor } from '#src/features/config/model/policy-constructor.ts';
import { type HookInput, HookInputSchema } from '#src/features/hook/model/claude-code/hook-input-codec.ts';
import { DecisionSchema } from '#src/features/hook/model/decision.ts';
import { projectPackageManager } from '#src/features/package-manager/lib/project-package-manager.ts';
import { PolicyRoot } from '#src/features/project/model/policy-root.ts';
import type { Project } from '#src/features/project/model/project-catalog.ts';
import type { NotListed, ProjectUnresolved } from '#src/features/project/model/project-failures.ts';
import { ProjectResolver } from '#src/features/project/model/project-resolver.ts';
import { Tracker } from '#src/features/tracker/model/tracker.ts';

/**
 * The options of the stand-in command guard: the command prefixes it denies.
 */
const DenyCommandsOptionsSchema = Schema.Struct({
  deny: Schema.Array(Schema.String),
});

/**
 * The command of a Bash call, when the call is one.
 */
const commandOf = (input: HookInput) => {
  return Option.flatMap(Option.liftPredicate(input, HookInputSchema.isAnyOf(['PreToolUse'])), (call) => {
    return call.toolInput.command;
  });
};

/**
 * A stand-in command guard, `deny-commands`: denies a Bash command that starts with one of its `deny` prefixes. Its
 * extending entries tighten it by denying more and loosen it by denying less.
 */
export const DENY_COMMANDS = policyConstructor({
  failMode: 'closed',
  loosenings: (central, local) => {
    return Array.map(Array.difference(central.deny, local.deny), (prefix) => {
      return `no longer denies ${prefix}`;
    });
  },
  make: (options) => {
    return {
      events: ['PreToolUse'],
      run: (input) => {
        const denied = Option.filter(commandOf(input), (command) => {
          return Array.some(options.deny, (prefix) => {
            return pipe(command, String.startsWith(prefix));
          });
        });

        return Effect.succeed(
          Option.match(denied, {
            onNone: () => {
              return DecisionSchema.cases.Allow.make({});
            },
            onSome: (command) => {
              return DecisionSchema.cases.Deny.make({
                fix: 'Run another command.',
                reason: `${command} is denied.`,
              });
            },
          }),
        );
      },
      tools: ['Bash'],
    };
  },
  name: PolicyConstructorNameSchema.make('deny-commands'),
  options: DenyCommandsOptionsSchema,
  timeout: Duration.seconds(2),
});

/**
 * A stand-in notice, `notice`: gives its `text` as context at a session start. It has no `loosenings`, so an extending
 * entry must keep its options.
 */
export const NOTICE = policyConstructor({
  failMode: 'open',
  make: (options) => {
    return {
      events: ['SessionStart'],
      run: () => {
        return Effect.succeed(
          DecisionSchema.cases.Context.make({
            text: options.text,
          }),
        );
      },
    };
  },
  name: PolicyConstructorNameSchema.make('notice'),
  options: Schema.Struct({
    text: Schema.NonEmptyString,
  }),
  timeout: Duration.seconds(1),
});

/**
 * A stand-in constructor whose `make` throws, as a buggy constructor would.
 */
export const THROWING = policyConstructor({
  failMode: 'closed',
  make: () => {
    throw new Error('the constructor is broken');
  },
  name: PolicyConstructorNameSchema.make('throwing'),
  options: Schema.Struct({}),
  timeout: Duration.seconds(1),
});

/**
 * A stand-in that names where it works, `working-folder`: gives `works in <root>` as context on every Bash call and
 * every `Write`, before it runs and when it failed, from the `PolicyRoot` the kit gives it.
 */
export const WORKING_FOLDER = policyConstructor({
  failMode: 'open',
  make: () => {
    return {
      events: ['PreToolUse', 'PostToolUseFailure'],
      run: Effect.fn('workingFolder.run')(function* () {
        const { root } = yield* PolicyRoot;

        return DecisionSchema.cases.Context.make({
          text: `works in ${root}`,
        });
      }),
      tools: ['Bash', 'Write'],
    };
  },
  name: PolicyConstructorNameSchema.make('working-folder'),
  options: Schema.Struct({}),
  timeout: Duration.seconds(5),
});

/**
 * The context the {@link PROJECT_NOTICE} stand-in gives for a resolution: the project's name and group, or the
 * failure's tag.
 */
const projectText = (resolved: Result.Result<Project, NotListed | ProjectUnresolved>) => {
  return Result.match(resolved, {
    onFailure: (failure) => {
      return `cannot resolve: ${failure._tag}`;
    },
    onSuccess: (project) => {
      return `project ${project.name} of ${project.group}`;
    },
  });
};

/**
 * A stand-in that names the project it works in, `project-notice`: gives the project its root resolves to as context
 * on every Bash call, through the `ProjectResolver` the kit gives it.
 */
export const PROJECT_NOTICE = policyConstructor({
  failMode: 'open',
  make: () => {
    return {
      events: ['PreToolUse'],
      run: Effect.fn('projectNotice.run')(function* () {
        const { root } = yield* PolicyRoot;
        const projectResolver = yield* ProjectResolver;
        const resolved = yield* Effect.result(projectResolver.resolve(root));

        return DecisionSchema.cases.Context.make({
          text: projectText(resolved),
        });
      }),
      tools: ['Bash'],
    };
  },
  name: PolicyConstructorNameSchema.make('project-notice'),
  options: Schema.Struct({}),
  timeout: Duration.seconds(5),
});

/**
 * A stand-in Policy that reads the tracker, `tracker-account`: gives the account the configured tracker is signed in as
 * as context at a session start.
 */
export const TRACKER_ACCOUNT = policyConstructor({
  failMode: 'open',
  make: () => {
    return {
      events: ['SessionStart'],
      run: () => {
        return Tracker.use((tracker) => {
          return tracker.whoami({});
        }).pipe(
          Effect.map((person) => {
            return DecisionSchema.cases.Context.make({
              text: `The tracker knows you as ${person.name}.`,
            });
          }),
        );
      },
    };
  },
  name: PolicyConstructorNameSchema.make('tracker-account'),
  options: Schema.Struct({}),
  timeout: Duration.seconds(5),
});

/**
 * A stand-in Policy that writes to the tracker, `tracker-writer`: creates an issue at a session start and gives its key
 * as context.
 */
export const TRACKER_WRITER = policyConstructor({
  failMode: 'open',
  make: () => {
    return {
      events: ['SessionStart'],
      run: () => {
        return Tracker.use((tracker) => {
          return tracker.createIssue({
            descriptionMd: '',
            fields: {},
            parent: Option.none(),
            project: 'T',
            title: 'Written by a Policy',
            type: 'Task',
          });
        }).pipe(
          Effect.map((created) => {
            return DecisionSchema.cases.Context.make({
              text: `Created ${created.key}.`,
            });
          }),
        );
      },
    };
  },
  name: PolicyConstructorNameSchema.make('tracker-writer'),
  options: Schema.Struct({}),
  timeout: Duration.seconds(5),
});

/**
 * A stand-in that names the project's package manager, `package-manager-notice`: gives `installs with <install>` as
 * context at a session start, for the package manager the kit names for the folder it works in.
 */
export const PACKAGE_MANAGER_NOTICE = policyConstructor({
  failMode: 'open',
  make: () => {
    return {
      events: ['SessionStart'],
      run: Effect.fn('packageManagerNotice.run')(function* () {
        const { root } = yield* PolicyRoot;
        const manager = yield* projectPackageManager(root);

        return DecisionSchema.cases.Context.make({
          text: `installs with ${manager.install}`,
        });
      }),
    };
  },
  name: PolicyConstructorNameSchema.make('package-manager-notice'),
  options: Schema.Struct({}),
  timeout: Duration.seconds(5),
});

/**
 * Every stand-in constructor.
 */
export const STAND_IN_CONSTRUCTORS = [DENY_COMMANDS, NOTICE, THROWING, WORKING_FOLDER, PROJECT_NOTICE, TRACKER_ACCOUNT, TRACKER_WRITER, PACKAGE_MANAGER_NOTICE];
