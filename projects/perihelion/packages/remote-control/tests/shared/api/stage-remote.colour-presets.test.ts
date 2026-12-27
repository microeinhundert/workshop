import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, Effect, Option, Predicate, Schema, Struct } from 'effect';

import { ColourPreset, ColourPresetRemoval, ColourPresetsCommand, PresetName } from '#src/shared/model/colour-preset.ts';
import { Level } from '#src/shared/model/desk-measures.ts';
import { FixturesCommand } from '#src/shared/model/fixtures-command.ts';
import { answered } from '#tests/helpers/scripted-remote-control.ts';
import { readJson, stageCallOf } from '#tests/helpers/session-quotes.ts';
import { accepted, againstRemote, programmed } from '#tests/helpers/stage-remote-fixtures.ts';

/**
 * A preset by its name and its colour's channels.
 */
const HOUSE_RED = ColourPreset.make({
  color: {
    blue: Level.make(0.05),
    green: Level.make(0.1),
    red: Level.make(1),
  },
  name: PresetName.make('House red'),
});

layer(NodeServices.layer)('Stage remote colour presets', (it) => {
  it.effect('stores a colour under its name and gives whether the stage plays what follows it as asked', () => {
    return Effect.gen(function* () {
      const { requests, result } = yield* againstRemote((stageRemote) => {
        return stageRemote.setColourPresets(
          ColourPresetsCommand.make({
            presets: [HOUSE_RED],
          }),
        );
      }, programmed('SomeHeldBack'));

      const expected = yield* readJson('{"Command": {"Presets": [{"Name": "House red", "Color": {"R": 1, "G": 0.1, "B": 0.05}}]}}');

      assert.deepStrictEqual(Option.getOrThrow(requests[0]?.body ?? Option.none()), stageCallOf('SetColorPresets', expected));
      assert.strictEqual(result.flashForecast, 'some-held-back');
    });
  });

  it.effect('removes presets by their names', () => {
    return Effect.gen(function* () {
      const { requests } = yield* againstRemote((stageRemote) => {
        return stageRemote.removeColourPresets(
          ColourPresetRemoval.make({
            names: [PresetName.make('House red'), PresetName.make('Sky')],
          }),
        );
      }, accepted);

      const expected = yield* readJson('{"Command": {"Names": ["House red", "Sky"]}}');

      assert.deepStrictEqual(Option.getOrThrow(requests[0]?.body ?? Option.none()), stageCallOf('RemoveColorPresets', expected));
    });
  });

  it.effect('writes a colour that follows a preset by its name alone', () => {
    return Effect.gen(function* () {
      const { requests } = yield* againstRemote((stageRemote) => {
        return stageRemote.setFixtures(
          FixturesCommand.make({
            fixtures: [
              {
                group: 'rails',
                parameters: {
                  color: {
                    preset: PresetName.make('Accent'),
                  },
                },
              },
            ],
          }),
        );
      }, programmed('NoneHeldBack'));

      const expected = yield* readJson('{"Command": {"Fixtures": [{"Group": {"Group": "Rails"}, "Parameters": {"Color": {"Values": [{"Preset": "Accent"}]}}}]}}');

      assert.deepStrictEqual(Option.getOrThrow(requests[0]?.body ?? Option.none()), stageCallOf('SetFixtures', expected));
    });
  });

  it.effect('fails with RemoteCommandInvalid, and sends nothing, where a colour gives its channels and a preset', () => {
    return Effect.gen(function* () {
      const { requests, result } = yield* againstRemote((stageRemote) => {
        return Effect.flip(
          stageRemote.setFixtures({
            fixtures: [
              {
                group: 'rails',
                parameters: {
                  // @ts-expect-error A colour has its channels or a preset.
                  color: {
                    ...HOUSE_RED.color,
                    preset: PresetName.make('Accent'),
                  },
                },
              },
            ],
          }),
        );
      }, programmed('NoneHeldBack'));

      assert.isTrue(Predicate.isTagged(result, 'RemoteCommandInvalid'));
      assert.lengthOf(requests, 0);
    });
  });

  it.effect('fails with RemoteCommandInvalid, and sends nothing, where a command stores more presets than the Desk holds', () => {
    return Effect.gen(function* () {
      const { requests, result } = yield* againstRemote((stageRemote) => {
        return Effect.flip(
          stageRemote.setColourPresets({
            presets: Array.makeBy(65, (index) => {
              return Struct.assign(HOUSE_RED, {
                name: PresetName.make(`Red ${index}`),
              });
            }),
          }),
        );
      }, programmed('NoneHeldBack'));

      assert.isTrue(Predicate.isTagged(result, 'RemoteCommandInvalid'));
      assert.include(result.message, 'one preset more than the Desk holds, 64');
      assert.include(result.message, '["presets"][64]');
      assert.lengthOf(requests, 0);
    });
  });

  it.effect('fails with RemoteCommandRefused where the stage refuses a name, which names its field', () => {
    return Effect.gen(function* () {
      const { result } = yield* againstRemote(
        (stageRemote) => {
          return Effect.flip(
            stageRemote.removeColourPresets(
              ColourPresetRemoval.make({
                names: [PresetName.make('Key')],
              }),
            ),
          );
        },
        () => {
          return answered(403, {
            errorMessage: 'Command.Names[0] is Key, one of the palette’s own.',
            field: 'Command.Names[0]',
          });
        },
      );

      assert.isTrue(Predicate.isTagged(result, 'RemoteCommandRefused'));
    });
  });

  it.each([
    {
      name: '',
    },
    {
      name: '1st',
    },
    {
      name: ' Sky',
    },
    {
      name: 'Sky!',
    },
    {
      name: 'Himmelblau über der Bühne',
    },
    {
      name: 'The name with 33 characters in it',
    },
  ])('takes no name the stage would refuse: "$name"', ({ name }) => {
    assert.isFalse(Schema.is(PresetName)(name));
  });

  it.each([
    {
      name: 'K',
    },
    {
      name: 'House red',
    },
    {
      name: 'Sky-2_b',
    },
    {
      name: 'The name with 32 characters in i',
    },
  ])('takes a name the stage takes: "$name"', ({ name }) => {
    assert.isTrue(Schema.is(PresetName)(name));
  });
});
