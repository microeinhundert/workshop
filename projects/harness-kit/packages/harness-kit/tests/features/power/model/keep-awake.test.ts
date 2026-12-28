import { assert, describe, it } from '@effect/vitest';
import { Array, Effect, Schema } from 'effect';

import type { HookEvent } from '#src/features/hook/model/claude-code/hook-input-codec.ts';
import { type Decision, DecisionSchema } from '#src/features/hook/model/decision.ts';
import { mergeDecisions } from '#src/features/hook/model/verdict.ts';
import { DEFAULT_KEEP_AWAKE_COMMANDS } from '#src/features/power/model/keep-awake-options.ts';
import { decodeKeepAwakeRecord, isRecordedProcess, type KeepAwakeRecord, keepAwakeStep } from '#src/features/power/model/keep-awake.ts';

/**
 * The record of a keep-awake process started at a stand-in second.
 */
const RECORD: KeepAwakeRecord = {
  command: 'caffeinate -i -t 3600',
  pid: 4242,
  started: 'Mon Nov 30 10:00:00 2026',
};

/**
 * Writes the text of a PID file naming any number as its process id, which the kit's own codec would refuse.
 */
const fileWith = Schema.encodeEffect(
  Schema.fromJsonString(
    Schema.Struct({
      command: Schema.String,
      pid: Schema.Finite,
      started: Schema.String,
    }),
  ),
);

/**
 * A deny of a stand-in Policy.
 */
const DENY = DecisionSchema.cases.Deny.make({
  fix: 'Ask again.',
  reason: 'The prompt names a secret.',
});

/**
 * A block of a stand-in stop check.
 */
const BLOCK_STOP = DecisionSchema.cases.BlockStop.make({
  fix: 'Fix the lint.',
  reason: 'Lint fails.',
});

/**
 * A question of a stand-in Policy.
 */
const ASK = DecisionSchema.cases.Ask.make({
  reason: 'Really?',
});

describe('keep-awake', () => {
  describe('isRecordedProcess', () => {
    it('the process started at the recorded second with the recorded command is the keep-awake process', () => {
      assert.isTrue(
        isRecordedProcess(RECORD, {
          commandLine: 'caffeinate -i -t 3600',
          started: 'Mon Nov 30 10:00:00 2026',
        }),
      );
    });

    it('a process still on its way to the command, behind nohup, is the keep-awake process', () => {
      assert.isTrue(
        isRecordedProcess(RECORD, {
          commandLine: 'nohup caffeinate -i -t 3600',
          started: 'Mon Nov 30 10:00:00 2026',
        }),
      );
    });

    it('a process with the same command started at another second holds a reused PID', () => {
      assert.isFalse(
        isRecordedProcess(RECORD, {
          commandLine: 'caffeinate -i -t 3600',
          started: 'Mon Nov 30 11:30:00 2026',
        }),
      );
    });

    it('a process that runs another command is not the keep-awake process', () => {
      assert.isFalse(
        isRecordedProcess(RECORD, {
          commandLine: 'vim notes.txt',
          started: 'Mon Nov 30 10:00:00 2026',
        }),
      );
    });

    it('a command that only ends in the same words is not the keep-awake process', () => {
      assert.isFalse(
        isRecordedProcess(RECORD, {
          commandLine: 'notcaffeinate -i -t 3600',
          started: 'Mon Nov 30 10:00:00 2026',
        }),
      );
    });
  });

  describe('decodeKeepAwakeRecord', () => {
    it.effect.each([
      {
        pid: 0,
      },
      {
        pid: -1,
      },
      {
        pid: 1.5,
      },
    ])('a PID file naming the process id $pid is refused', ({ pid }) => {
      return Effect.gen(function* () {
        const text = yield* fileWith({
          ...RECORD,
          pid,
        });

        const failure = yield* Effect.flip(decodeKeepAwakeRecord(text));

        assert.include(failure.message, '["pid"]');
      });
    });

    it.effect('a PID file naming a positive process id is read', () => {
      return Effect.gen(function* () {
        const text = yield* fileWith(RECORD);
        const record = yield* decodeKeepAwakeRecord(text);

        assert.deepStrictEqual(record, RECORD);
      });
    });
  });

  describe('keepAwakeStep', () => {
    it.each<{
      readonly decisions: readonly Decision[];
      readonly event: HookEvent;
      readonly rearm: boolean;
      readonly step: string;
    }>([
      {
        decisions: [],
        event: 'UserPromptSubmit',
        rearm: true,
        step: 'arm',
      },
      {
        decisions: [DENY],
        event: 'UserPromptSubmit',
        rearm: true,
        step: 'keep',
      },
      {
        decisions: [ASK],
        event: 'UserPromptSubmit',
        rearm: true,
        step: 'keep',
      },
      {
        decisions: [BLOCK_STOP],
        event: 'UserPromptSubmit',
        rearm: true,
        step: 'keep',
      },
      {
        decisions: [],
        event: 'Stop',
        rearm: true,
        step: 'release',
      },
      {
        decisions: [BLOCK_STOP],
        event: 'Stop',
        rearm: true,
        step: 'arm',
      },
      {
        decisions: [BLOCK_STOP],
        event: 'Stop',
        rearm: false,
        step: 'release',
      },
      {
        decisions: [],
        event: 'PreToolUse',
        rearm: true,
        step: 'keep',
      },
      {
        decisions: [],
        event: 'PostToolUseFailure',
        rearm: true,
        step: 'keep',
      },
    ])('$event with $decisions.length objections, re-arm $rearm: $step', ({ decisions, event, rearm, step }) => {
      assert.strictEqual(keepAwakeStep(event, mergeDecisions(decisions), rearm), step);
    });
  });

  it('every default keep-awake command ends by itself within an hour', () => {
    assert.isTrue(
      Array.every(DEFAULT_KEEP_AWAKE_COMMANDS, (command) => {
        return Array.contains(command, '3600');
      }),
    );
    assert.deepStrictEqual(Array.map(DEFAULT_KEEP_AWAKE_COMMANDS, Array.headNonEmpty), ['caffeinate', 'systemd-inhibit']);
  });
});
