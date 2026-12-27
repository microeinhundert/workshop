import { afterEach } from '@storybook/addon-a11y/preview';
import { Array, Effect, Function, MutableRef, Option } from 'effect';
import { combineParameters, type Report, waitForAnimations } from 'storybook/preview-api';

import { awaited, emulateInBrowser } from '#src/shared/lib/test-browser.ts';
import { withoutRules } from '#src/shared/model/accessibility-rules.ts';
import { axeFindings, type Finding, type Findings } from '#src/shared/model/axe-findings.ts';
import { featuresOf, SYSTEM_FEATURES } from '#src/shared/model/media-features.ts';
import { modesBeside } from '#src/shared/model/story-modes.ts';
import type { TestedStory } from '#src/shared/model/tested-story.ts';

/**
 * What Storybook's addon needs of a story to run axe over it, and what takes its report.
 */
interface AxeRun extends Pick<TestedStory, 'globals' | 'id' | 'parameters'> {
  readonly reporting: {
    readonly addReport: (report: Report) => void;
  };
  readonly viewMode: 'story';
}

/**
 * The addon's own run of axe, which it does after each story, with the story's rules. It reads no more of its context
 * than {@link AxeRun}.
 */
const runAxe = Function.cast<typeof afterEach, (run: AxeRun) => Promise<void>>(afterEach);

/**
 * What axe says of a place, and under which setting of the reader's system.
 */
export interface FindingInMode extends Finding {
  /**
   * What the setting is called, none for that of the story itself.
   */
  readonly mode: string;
}

/**
 * What axe says of a story under each setting.
 */
export interface FindingsInModes {
  readonly undecided: readonly FindingInMode[];
  readonly violations: readonly FindingInMode[];
}

/**
 * The findings of a report under a setting.
 */
const inMode = (mode: string, findings: Findings): FindingsInModes => {
  const labelled = Array.map((finding: Finding): FindingInMode => {
    return {
      ...finding,
      mode,
    };
  });

  return {
    undecided: labelled(findings.undecided),
    violations: labelled(findings.violations),
  };
};

/**
 * What axe says of the page of a story as it stands now.
 */
const axeNow = Effect.fn('axeNow')(function* ({ globals, id, parameters }: TestedStory, without: readonly string[]) {
  const reports = MutableRef.make<readonly Report[]>([]);

  yield* awaited('run axe over the story', async () => {
    await waitForAnimations();
    await runAxe({
      globals,
      id,
      parameters: combineParameters(parameters, {
        a11y: {
          options: withoutRules(without),
          // What it finds is reported here, with its setting, and does not end the run.
          test: 'todo',
        },
      }),
      reporting: {
        addReport: (report) => {
          MutableRef.update(reports, Array.append(report));
        },
      },
      viewMode: 'story',
    });
  });

  return yield* Effect.fromOption(axeFindings(MutableRef.get(reports))).pipe(Effect.orDie);
});

/**
 * What axe says of a story whose test has just passed: under its own setting, from the report of that test, and where
 * the story is asked for in every one, under the others.
 */
export const axeInModes = Effect.fn('axeInModes')(function* (story: TestedStory, reports: readonly Report[], isInEveryMode: boolean) {
  const own = Option.getOrElse(featuresOf(story.globals), () => {
    return SYSTEM_FEATURES;
  });

  // A story axe was kept from has no report, and fails here: a rule that does not fit is named, never all of them.
  const first = yield* Effect.fromOption(axeFindings(reports)).pipe(Effect.orDie);

  const others = yield* Effect.forEach(
    isInEveryMode ? modesBeside(own) : [],
    ({ features, name, without }) => {
      return emulateInBrowser(features).pipe(
        Effect.andThen(axeNow(story, without)),
        Effect.map((findings) => {
          return inMode(name, findings);
        }),
      );
    },
    {
      concurrency: 1,
    },
  );

  const all = [inMode('', first), ...others];

  yield* emulateInBrowser(own);

  return {
    undecided: Array.flatMap(all, ({ undecided }) => {
      return undecided;
    }),
    violations: Array.flatMap(all, ({ violations }) => {
      return violations;
    }),
  };
});
