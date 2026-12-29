import { Data, Function, Option, type Schema, Struct } from 'effect';

import type { RepositoryFiles } from '#tests/helpers/example-files.ts';

/**
 * Environment variables by name.
 */
type Variables = { readonly [Name in string]: string };

/**
 * The fields of a hook call's payload, by Claude Code's names.
 */
type HookFields = { readonly [Name in string]: Schema.Json };

/**
 * A hook call Claude Code makes.
 */
export interface HookCall {
  readonly event: string;
  /**
   * The payload's fields beyond the session's own, for the root of the repository.
   */
  readonly fields: (root: string) => HookFields;
  /**
   * The folder of the repository the agent works in.
   */
  readonly folder: string;
}

/**
 * What happens in a step of a session: Claude Code calls a hook, a person runs a `harness-kit` command at the root of
 * the repository, with a hook call on its standard input if it reads one, or looks into the debug log of the session.
 */
export type Action = Data.TaggedEnum<{
  readonly Command: {
    readonly args: readonly string[];
    readonly call: Option.Option<HookCall>;
  };
  readonly Hook: {
    readonly call: HookCall;
  };
  readonly Log: { readonly [Key in never]: never };
}>;

/**
 * The constructors and the match of an {@link Action}.
 */
export const ActionKind = Data.taggedEnum<Action>();

/**
 * What a step prints, as a page shows it: the file of `examples/` that holds it and the exit code it ends with.
 */
interface Shown {
  readonly exitCode: number;
  readonly output: string;
}

/**
 * What every step of a session may have.
 */
interface StepOptions {
  /**
   * The commits the step makes before it runs, by their subjects.
   */
  readonly commits?: readonly string[];
  /**
   * The configuration, a file of `examples/`, that takes the place of the one before it.
   */
  readonly config?: string;
  /**
   * Environment variables beside the session's own.
   */
  readonly environment?: Variables;
  /**
   * What the step prints, where a page shows it.
   */
  readonly shown?: Shown;
  /**
   * The files the step writes before it runs, as the command of a Bash call does before its
   * `PostToolUse`. `/home/ada` in a path or a text is the person's home folder.
   */
  readonly writes?: RepositoryFiles;
}

/**
 * A step of a session.
 */
export interface Step extends StepOptions {
  readonly action: Action;
}

/**
 * A step in which Claude Code calls a hook.
 */
interface HookStep extends StepOptions {
  readonly action: Data.TaggedEnum.Value<Action, 'Hook'>;
}

/**
 * A step with more options.
 */
export const withOptions = (step: Step, options: StepOptions): Step => {
  return Struct.assign(step, options);
};

/**
 * A step whose output, in the given file of `examples/`, a page shows.
 */
export const showing = (step: Step, output: string, exitCode = 0): Step => {
  return withOptions(step, {
    shown: {
      exitCode,
      output,
    },
  });
};

/**
 * A hook call from the root of the repository, with the fields it has there.
 */
const hookIn = (event: string, fields: (root: string) => HookFields): HookStep => {
  return {
    action: ActionKind.Hook({
      call: {
        event,
        fields,
        folder: '.',
      },
    }),
  };
};

/**
 * A hook call with fields that do not depend on the repository.
 */
export const hook = (event: string, fields: HookFields = {}): HookStep => {
  return hookIn(event, Function.constant(fields));
};

/**
 * A `harness-kit` command with the given arguments.
 */
export const command = (...args: readonly string[]): Step => {
  return {
    action: ActionKind.Command({
      args,
      call: Option.none(),
    }),
  };
};

/**
 * `harness-kit explain` over the hook call of the given step.
 */
export const explain = (step: HookStep): Step => {
  return {
    action: ActionKind.Command({
      args: ['explain'],
      call: Option.some(step.action.call),
    }),
  };
};

/**
 * A Bash call of the given command, before it runs.
 */
export const bash = (line: string): HookStep => {
  return hook('PreToolUse', {
    tool_input: {
      command: line,
    },
    tool_name: 'Bash',
  });
};

/**
 * A Bash call of the given command, after it ran.
 */
export const ranBash = (line: string): HookStep => {
  return hook('PostToolUse', {
    tool_input: {
      command: line,
    },
    tool_name: 'Bash',
    tool_response: {},
  });
};

/**
 * A write of the given file of the repository, before it lands.
 */
export const write = (file: string): HookStep => {
  return hookIn('PreToolUse', (root) => {
    return {
      tool_input: {
        file_path: `${root}/${file}`,
      },
      tool_name: 'Write',
    };
  });
};

/**
 * An edit of the given file of the repository, after it landed.
 */
export const edited = (file: string): HookStep => {
  return hookIn('PostToolUse', (root) => {
    return {
      tool_input: {
        file_path: `${root}/${file}`,
      },
      tool_name: 'Edit',
      tool_response: {},
    };
  });
};

/**
 * The hook call of the given step from a folder of the repository, as an agent in a worktree makes it.
 */
export const from = (folder: string, step: HookStep): HookStep => {
  return {
    ...step,
    action: ActionKind.Hook({
      call: {
        ...step.action.call,
        folder,
      },
    }),
  };
};

/**
 * The agent ending its turn, with the given final reply.
 */
export const stop = (reply = 'Done.'): HookStep => {
  return hook('Stop', {
    last_assistant_message: reply,
    stop_hook_active: false,
  });
};

/**
 * The session starting.
 */
export const START = hook('SessionStart', {
  source: 'startup',
});

/**
 * A look into the debug log the session's hook calls wrote.
 */
export const LOG: Step = {
  action: ActionKind.Log(),
};

/**
 * The person sending a prompt.
 */
export const prompt = (text: string): HookStep => {
  return hook('UserPromptSubmit', {
    prompt: text,
  });
};
