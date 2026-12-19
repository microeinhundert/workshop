import { Config, Console, Effect, Function, Option, String } from 'effect';

/**
 * The prefix npm gives the step it runs before a script (`prelint` before `lint`).
 */
const PRE_STEP = 'pre';

/**
 * The npm script whose step started the run, without its `pre` (`lint` for a `prelint` step), and the package it
 * belongs to, read from the variables npm sets for a script; none where npm did not start the run.
 */
const trigger = Effect.gen(function* () {
  const event = yield* Config.String('npm_lifecycle_event').pipe(Config.option);
  const packageName = yield* Config.String('npm_package_name').pipe(Config.option);

  return Option.map(event, (name) => {
    const task = String.startsWith(name, PRE_STEP) ? String.slice(name, PRE_STEP.length) : name;

    return Option.match(packageName, {
      onNone: () => {
        return ` for ${task}`;
      },
      onSome: (owner) => {
        return ` for ${owner}'s ${task}`;
      },
    });
  });
});

/**
 * Says, before the build starts, that the bundle of the kit `name` is rebuilt, for which package's step and why: a
 * rebuild takes long enough to look like a hang (#1980), and the line runs in another package's step where that
 * package's lint or type check needs the kit (#2091), so it names the step that needs it.
 */
export const announceRebuild = Effect.fn('announceRebuild')(function* (name: string, problem: string) {
  const forStep = yield* trigger;

  yield* Console.log(`${name}: rebuilding the stale bundle${Option.getOrElse(forStep, Function.constant(''))} (\`npm run build\` shows the build output); the check found: ${problem}`);
});
