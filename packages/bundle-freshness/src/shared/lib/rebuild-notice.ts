import { LookupTable } from '@microeinhundert/effect-kit';
import { Config, Console, Effect, Function, Option, pipe, String } from 'effect';

/**
 * The prefix npm gives the step it runs before a script (`prelint` before `lint`).
 */
const PRE_STEP = /^pre/u;

/**
 * What npm names a command started with `npx` where it names the script otherwise.
 */
const NPX = 'npx';

/**
 * What a script needs a kit's build for, by the script's name; every other script reads the build.
 */
const NEEDS = LookupTable.make({
  lint: "reads the kit's types",
  test: "runs against the kit's build",
  'test:coverage': "runs against the kit's build",
  typecheck: "reads the kit's types",
});

/**
 * The npm script whose step started the run, without its `pre` (`lint` for a `prelint` step), read from the variable
 * npm sets for a script; none where no script did.
 */
const waitingScript = Effect.gen(function* () {
  const event = yield* Config.String('npm_lifecycle_event').pipe(Config.option);

  return pipe(
    event,
    Option.filter((name) => {
      return name !== NPX;
    }),
    Option.map(String.replace(PRE_STEP, '')),
  );
});

/**
 * A script with the package it belongs to (`@acme/site's lint`), read from the variable npm sets for it.
 */
const withOwner = Effect.fnUntraced(function* (script: string) {
  const packageName = yield* Config.String('npm_package_name').pipe(Config.option);

  return Option.match(packageName, {
    onNone: Function.constant(script),
    onSome: (owner) => {
      return `${owner}'s ${script}`;
    },
  });
});

/**
 * Says, before the build starts, that the kit `name` is built, before which script, what that script needs it for and
 * what is wrong with the build there is: a build takes long enough to look like a hang (#1980), and the line runs in
 * another package's step where that package's lint or type check needs the kit (#2091), so it names the script that
 * goes on after the build and gives its reason, since the line reads like a failure of that script otherwise (#2301).
 */
export const announceRebuild = Effect.fn('announceRebuild')(function* (name: string, problem: string) {
  const script = yield* waitingScript;
  const owned = yield* Effect.transposeOption(Option.map(script, withOwner));

  const waiter = Option.getOrElse(owned, Function.constant('this run'));
  const need = pipe(script, Option.flatMap(NEEDS.lookup), Option.getOrElse(Function.constant("reads the kit's build")));

  yield* Console.log(`${name}: building the kit before ${waiter}, which ${need}: ${problem}.`);
});
