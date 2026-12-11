import { repositorySlugText } from '@microeinhundert/git';
import { Effect, Function, Option, Result } from 'effect';
import { Command, Flag } from 'effect/cli';

import { answerWithText } from '#src/app/cli/answer-text.ts';
import { issueFlag, runFlag } from '#src/app/cli/claim-flags.ts';
import { pullFlag, repositoryFlag } from '#src/app/cli/flags.ts';
import { answerWith } from '#src/app/cli/verdict-command.ts';
import { type StatePatch, writeState } from '#src/features/claim/api/write-state.ts';
import { encodeState } from '#src/features/claim/model/claim-records.ts';

/**
 * The fields of the state the command line may set, each absent where its flag is.
 */
interface StateFlags {
  readonly branch: Option.Option<string>;
  readonly brief: Option.Option<string>;
  readonly lastStep: Option.Option<string>;
  readonly nextStep: Option.Option<string>;
  readonly pullRequest: Option.Option<number>;
}

/**
 * The patch of a flag that sets one field of the state: the field with its value, nothing where the flag is absent.
 */
const patchFrom = <Value>(flag: Option.Option<Value>, field: (value: Value) => StatePatch) => {
  return Option.match(flag, {
    onNone: Function.constant<StatePatch>({}),
    onSome: field,
  });
};

/**
 * The fields of the state the command line sets.
 */
const patchOf = (flags: StateFlags): StatePatch => {
  return {
    ...patchFrom(flags.branch, (branch) => {
      return {
        branch,
      };
    }),
    ...patchFrom(flags.brief, (brief) => {
      return {
        brief,
      };
    }),
    ...patchFrom(flags.lastStep, (lastStep) => {
      return {
        lastStep,
      };
    }),
    ...patchFrom(flags.nextStep, (nextStep) => {
      return {
        nextStep,
      };
    }),
    ...patchFrom(flags.pullRequest, (pullRequest) => {
      return {
        pullRequest,
      };
    }),
  };
};

/**
 * `state`: writes the state of an issue for the run that holds it; a field the command line leaves out keeps its value.
 */
export const stateCommand = Command.make(
  'state',
  {
    branch: Flag.String('branch').pipe(Flag.optional, Flag.withDescription('The branch of the work')),
    brief: Flag.String('brief').pipe(Flag.optional, Flag.withDescription('The brief for the next run')),
    issue: issueFlag,
    lastStep: Flag.String('last-step').pipe(Flag.optional, Flag.withDescription('The step the run finished last')),
    nextStep: Flag.String('next-step').pipe(Flag.optional, Flag.withDescription('The step to take next')),
    pullRequest: pullFlag.pipe(Flag.optional),
    repository: repositoryFlag,
    run: runFlag,
  },
  Effect.fnUntraced(function* (flags) {
    const ref = {
      issue: flags.issue,
      repository: repositorySlugText(flags.repository),
    };

    const outcome = yield* writeState(ref, flags.run, patchOf(flags));

    yield* Result.match(outcome, {
      onFailure: (reason) => {
        return answerWith('state', [reason]);
      },
      onSuccess: (state) => {
        return Effect.flatMap(encodeState(state), answerWithText);
      },
    });
  }),
).pipe(Command.withDescription('Write the state of an issue the run holds; exit 1 refuses, 2 means GitHub could not be read'));
