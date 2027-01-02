import { assert, layer } from '@effect/vitest';
import { LookupTable } from '@microeinhundert/effect-kit';
import { Array, Effect, Option, Order, pipe, Schema, String, Tuple } from 'effect';

import { STAGE_FUNCTIONS } from '#src/shared/api/stage-functions.ts';
import { placedFields } from '#src/shared/model/reference/stage-field.ts';
import { requireStageFields } from '#src/shared/model/reference/stage-fields.ts';
import type { StageFunction } from '#src/shared/model/stage-object.ts';
import { requireCommandInitials } from '#tests/helpers/cpp-fields.ts';
import { StageCpp } from '#tests/helpers/stage-sources.ts';

/**
 * A field of a command, by its path, with the value the stage takes for it where a request leaves it out.
 */
type Fallback = readonly [path: string, value: Schema.Json];

/**
 * The one default of the C++ no request can rest on: the guard refuses a
 * laser entry that names no projector, which would program projector 0.
 */
const REFUSED_WITHOUT = 'SetLasers.Command.Lasers[].Index';

/**
 * Whether a path leads to the value of a phaser's step: the stage
 * takes 0 for one left out, and the client never leaves it out.
 */
const isStepValue = (path: string) => {
  return String.endsWith(path, '.Steps[].Value');
};

/**
 * Whether a path leads to a channel of a colour: the stage takes 0 for one left out,
 * which the reference says of every colour at once and the client never writes.
 */
const isChannel = (path: string) => {
  return Array.some(['.R', '.G', '.B'], (channel) => {
    return String.endsWith(path, channel);
  });
};

/**
 * Whether a path leads to the default no request can rest on.
 */
const isRefusedWithout = (path: string) => {
  return path === REFUSED_WITHOUT;
};

/**
 * Whether a path leads to what draws a layer of the screens or to what one
 * of its effects does: the guard refuses a layer or an effect without it.
 */
const isDrawnBy = (path: string) => {
  return Option.isSome(String.match(path, /(?:\.Generator|\.Effects\[\]\.Kind)$/u));
};

/**
 * Whether a path leads to a field of the screens the client does not have, since it sets nothing there: a panel neither
 * pans nor tilts, so a selection mirrors neither, and a channel of a picture spreads no values, so it takes no steps.
 */
const setsNothing = (path: string) => {
  return Option.isSome(String.match(path, /^SetScreen.*\.(?:bIsPanMirrored|bIsTiltMirrored|bIsStepped)$/u));
};

/**
 * Whether the client always or never writes the field at a path, and so says no default for it.
 */
const hasNoDefault = (path: string) => {
  return Array.some([isChannel, isStepValue, isRefusedWithout, isDrawnBy, setsNothing], (isKind) => {
    return isKind(path);
  });
};

/**
 * Whether the default of the field at a path is no initial value of its struct: a parameter of the screens' layers,
 * their masks and their effects takes the default of its generator or kind (`screen-tables.test.ts`).
 */
const isOfTables = (path: string) => {
  return Option.isSome(String.match(path, /\.(?:Layers\[\](?:\.Mask)?|Effects\[\])\.\w+$/u));
};

/**
 * Reads a default of the C++ that is a number or a yes or no.
 */
const decodeJson = Schema.decodeOption(Schema.fromJsonString(Schema.Json));

/**
 * A default of the C++ as a request writes the value: a number, a yes or no, or an enumerator by its own name.
 */
const requestValue = (initial: string): Schema.Json => {
  return Option.getOrElse(decodeJson(initial), () => {
    return pipe(initial, String.replace(/^EPerihelion\w+::/u, ''));
  });
};

/**
 * Fallbacks by their paths' order.
 */
const BY_PATH = Order.mapInput(Order.String, ([path]: Fallback) => {
  return path;
});

/**
 * How many fields of each command have a default a request can rest on: a reading of the C++ that misses some
 * reads fewer. They are one of the transport and four of the View, the start of the Show's one, the Desk's
 * own two in `SetTrusses`, each selection's 8 (6 of the panels'), the isStepped, Beats, Width and Transition
 * of every channel, and the 6 of how a use of the screens shows its picture with the 3 of its crossing.
 */
const RESTED = LookupTable.make<StageFunction, number>({
  GetApi: 0,
  GetFlashesLeftOut: 0,
  GetState: 0,
  LoadShow: 0,
  LoadTrack: 0,
  NextAct: 0,
  Release: 0,
  RemoveColorPresets: 0,
  RemoveScreenDrawings: 0,
  RemoveScreenPresets: 0,
  SetColorPresets: 0,
  SetFixtures: 203,
  SetFlashes: 0,
  SetLasers: 70,
  SetPixelLines: 0,
  SetScreenDrawings: 0,
  SetScreenPresets: 278,
  SetScreens: 571,
  SetShow: 0,
  SetStrobes: 0,
  SetTransport: 1,
  SetTrusses: 2,
  SetView: 4,
  SkipOpening: 0,
  StartShow: 1,
  UnloadTrack: 0,
});

/**
 * The functions that take a command.
 */
const COMMANDS = Array.filter(STAGE_FUNCTIONS, ({ takes }) => {
  return Option.isSome(takes);
});

layer(StageCpp.layer)('The defaults the client’s schemas give the commands’ fields', (it) => {
  it('are read of every function whose command has any', () => {
    const named = Array.map(COMMANDS, ({ name }) => {
      return name;
    });

    const withDefaults = Array.filter(STAGE_FUNCTIONS, ({ name }) => {
      return RESTED.get(name) > 0;
    });

    assert.includeMembers(
      named,
      Array.map(withDefaults, ({ name }) => {
        return name;
      }),
    );
  });

  it.effect.each(COMMANDS)('are the values the stage’s structs start with, field for field, in $name', ({ name, takes }) => {
    return Effect.gen(function* () {
      const { sources } = yield* StageCpp;
      const stage = yield* Effect.fromResult(requireCommandInitials(sources.commandStructs, name));
      const client = yield* Effect.fromResult(requireStageFields(Option.getOrThrow(takes)));

      const initials = Array.map(stage, ({ initial, path }): Fallback => {
        return Tuple.make(path, requestValue(initial));
      });

      const rested = Array.filter(initials, ([path]) => {
        return !hasNoDefault(path);
      });

      const ofStructs = Array.filter(placedFields(client, `${name}.Command`), ({ path }) => {
        return !isOfTables(path);
      });

      const fallbacks = Array.flatMap(ofStructs, ({ field, path }) => {
        return Array.map(Option.toArray(field.fallback), (value): Fallback => {
          return Tuple.make(path, value);
        });
      });

      assert.strictEqual(rested.length, RESTED.get(name));
      assert.deepStrictEqual(Array.sort(fallbacks, BY_PATH), Array.sort(rested, BY_PATH));
    });
  });
});
