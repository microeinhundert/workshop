import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { LookupTable } from '@microeinhundert/effect-kit';
import { Array, Effect, Equal, Option, Result } from 'effect';

import { aimAHead } from '#examples/client/aim-a-head.ts';
import { alternateTwoColours } from '#examples/client/alternate-two-colours.ts';
import { answerTheWarning } from '#examples/client/answer-the-warning.ts';
import { blackOutTheWall } from '#examples/client/black-out-the-wall.ts';
import { blowTheSmoke } from '#examples/client/blow-the-smoke.ts';
import { breatheAFan } from '#examples/client/breathe-a-fan.ts';
import { breatheAStar } from '#examples/client/breathe-a-star.ts';
import { callACue } from '#examples/client/call-a-cue.ts';
import { carryTheScreens } from '#examples/client/carry-the-screens.ts';
import { chaseAlongTheRoof } from '#examples/client/chase-along-the-roof.ts';
import { chaseTwoColours } from '#examples/client/chase-two-colours.ts';
import { colourTheWall } from '#examples/client/colour-the-wall.ts';
import { cutOutTheLamp } from '#examples/client/cut-out-the-lamp.ts';
import { darkEverySecond } from '#examples/client/dark-every-second.ts';
import { drawALaserWave } from '#examples/client/draw-a-laser-wave.ts';
import { drawASlowWave } from '#examples/client/draw-a-slow-wave.ts';
import { drawATunnel } from '#examples/client/draw-a-tunnel.ts';
import { drawTheLines } from '#examples/client/draw-the-lines.ts';
import { fadeToSmoke } from '#examples/client/fade-to-smoke.ts';
import { fillTheLamp } from '#examples/client/fill-the-lamp.ts';
import { findTheLostFlashes } from '#examples/client/find-the-lost-flashes.ts';
import { fireTheConfetti } from '#examples/client/fire-the-confetti.ts';
import { fireTheFlames } from '#examples/client/fire-the-flames.ts';
import { fireTheJets } from '#examples/client/fire-the-jets.ts';
import { fireTheSparks } from '#examples/client/fire-the-sparks.ts';
import { flyABatten } from '#examples/client/fly-a-batten.ts';
import { flyTheBafflesIn } from '#examples/client/fly-the-baffles-in.ts';
import { followAPreset } from '#examples/client/follow-a-preset.ts';
import { followATrack } from '#examples/client/follow-a-track.ts';
import { giveTheScreensBack } from '#examples/client/give-the-screens-back.ts';
import { glowInColour } from '#examples/client/glow-in-colour.ts';
import { hangAnAurora } from '#examples/client/hang-an-aurora.ts';
import { holdAMoment } from '#examples/client/hold-a-moment.ts';
import { jumpToATrack } from '#examples/client/jump-to-a-track.ts';
import { laserFan } from '#examples/client/laser-fan.ts';
import { layAGradient } from '#examples/client/lay-a-gradient.ts';
import { leavesOnTheDeck } from '#examples/client/leaves-on-the-deck.ts';
import { lightAStretch } from '#examples/client/light-a-stretch.ts';
import { lightThePool } from '#examples/client/light-the-pool.ts';
import { loadAScore } from '#examples/client/load-a-score.ts';
import { loadATrack } from '#examples/client/load-a-track.ts';
import { makeAWash } from '#examples/client/make-a-wash.ts';
import { openTheShow } from '#examples/client/open-the-show.ts';
import { openTwoWings } from '#examples/client/open-two-wings.ts';
import { pauseWhatPlays } from '#examples/client/pause-what-plays.ts';
import { playAtTheTracksTempo } from '#examples/client/play-at-the-tracks-tempo.ts';
import { playFromTheStart } from '#examples/client/play-from-the-start.ts';
import { playTheFifthAct } from '#examples/client/play-the-fifth-act.ts';
import { playTheNextAct } from '#examples/client/play-the-next-act.ts';
import { playTwoTracks } from '#examples/client/play-two-tracks.ts';
import { readTheApi } from '#examples/client/read-the-api.ts';
import { readTheMoment } from '#examples/client/read-the-moment.ts';
import { readTheStage } from '#examples/client/read-the-stage.ts';
import { redRails } from '#examples/client/red-rails.ts';
import { releaseEverything } from '#examples/client/release-everything.ts';
import { releaseTheFixtures } from '#examples/client/release-the-fixtures.ts';
import { removeHouseRed } from '#examples/client/remove-house-red.ts';
import { removeHouseRings } from '#examples/client/remove-house-rings.ts';
import { removeTheLamp } from '#examples/client/remove-the-lamp.ts';
import { ringTheCurtains } from '#examples/client/ring-the-curtains.ts';
import { rippleTheRings } from '#examples/client/ripple-the-rings.ts';
import { runAFlashDownTheHall } from '#examples/client/run-a-flash-down-the-hall.ts';
import { runAlongTheRoof } from '#examples/client/run-along-the-roof.ts';
import { sendAWave } from '#examples/client/send-a-wave.ts';
import { showADrawing } from '#examples/client/show-a-drawing.ts';
import { showAPicture } from '#examples/client/show-a-picture.ts';
import { skipTheOpening } from '#examples/client/skip-the-opening.ts';
import { softenTheFlashes } from '#examples/client/soften-the-flashes.ts';
import { sparkle } from '#examples/client/sparkle.ts';
import { storeAColour } from '#examples/client/store-a-colour.ts';
import { storeADrawing } from '#examples/client/store-a-drawing.ts';
import { storeAPicture } from '#examples/client/store-a-picture.ts';
import { strikeTheHall } from '#examples/client/strike-the-hall.ts';
import { strobeTheApron } from '#examples/client/strobe-the-apron.ts';
import { strobeTooFast } from '#examples/client/strobe-too-fast.ts';
import { swapTheWallColours } from '#examples/client/swap-the-wall-colours.ts';
import { tearTheRings } from '#examples/client/tear-the-rings.ts';
import { tiltARail } from '#examples/client/tilt-a-rail.ts';
import { turnTheGaps } from '#examples/client/turn-the-gaps.ts';
import { twistTheStars } from '#examples/client/twist-the-stars.ts';
import { unloadTheTrack } from '#examples/client/unload-the-track.ts';
import { watchFromTheCrane } from '#examples/client/watch-from-the-crane.ts';
import { exampleTabsOf } from '#tests/helpers/example-tabs.ts';
import { guides, requestOf, withoutQuestions } from '#tests/helpers/guide-requests.ts';
import { bodiesSentBy } from '#tests/helpers/sent-bodies.ts';

/**
 * Every program a guide shows in a Client tab beside a JSON tab, by its file below
 * `examples/`; `follow-a-track.ts` with the beat and the tempo of the request beside it.
 */
const PROGRAMS = LookupTable.make({
  'client/aim-a-head.ts': Effect.asVoid(aimAHead),
  'client/alternate-two-colours.ts': Effect.asVoid(alternateTwoColours),
  'client/answer-the-warning.ts': Effect.asVoid(answerTheWarning),
  'client/black-out-the-wall.ts': Effect.asVoid(blackOutTheWall),
  'client/blow-the-smoke.ts': Effect.asVoid(blowTheSmoke),
  'client/breathe-a-fan.ts': Effect.asVoid(breatheAFan),
  'client/breathe-a-star.ts': Effect.asVoid(breatheAStar),
  'client/call-a-cue.ts': Effect.asVoid(callACue),
  'client/carry-the-screens.ts': Effect.asVoid(carryTheScreens),
  'client/chase-along-the-roof.ts': Effect.asVoid(chaseAlongTheRoof),
  'client/chase-two-colours.ts': Effect.asVoid(chaseTwoColours),
  'client/colour-the-wall.ts': Effect.asVoid(colourTheWall),
  'client/cut-out-the-lamp.ts': Effect.asVoid(cutOutTheLamp),
  'client/dark-every-second.ts': Effect.asVoid(darkEverySecond),
  'client/draw-a-laser-wave.ts': Effect.asVoid(drawALaserWave),
  'client/draw-a-slow-wave.ts': Effect.asVoid(drawASlowWave),
  'client/draw-a-tunnel.ts': Effect.asVoid(drawATunnel),
  'client/draw-the-lines.ts': Effect.asVoid(drawTheLines),
  'client/fade-to-smoke.ts': Effect.asVoid(fadeToSmoke),
  'client/fill-the-lamp.ts': Effect.asVoid(fillTheLamp),
  'client/find-the-lost-flashes.ts': Effect.asVoid(findTheLostFlashes),
  'client/fire-the-confetti.ts': Effect.asVoid(fireTheConfetti),
  'client/fire-the-flames.ts': Effect.asVoid(fireTheFlames),
  'client/fire-the-jets.ts': Effect.asVoid(fireTheJets),
  'client/fire-the-sparks.ts': Effect.asVoid(fireTheSparks),
  'client/fly-a-batten.ts': Effect.asVoid(flyABatten),
  'client/fly-the-baffles-in.ts': Effect.asVoid(flyTheBafflesIn),
  'client/follow-a-preset.ts': Effect.asVoid(followAPreset),
  'client/follow-a-track.ts': Effect.asVoid(followATrack(32.5, 124)),
  'client/give-the-screens-back.ts': Effect.asVoid(giveTheScreensBack),
  'client/glow-in-colour.ts': Effect.asVoid(glowInColour),
  'client/hang-an-aurora.ts': Effect.asVoid(hangAnAurora),
  'client/hold-a-moment.ts': Effect.asVoid(holdAMoment),
  'client/jump-to-a-track.ts': Effect.asVoid(jumpToATrack),
  'client/laser-fan.ts': Effect.asVoid(laserFan),
  'client/lay-a-gradient.ts': Effect.asVoid(layAGradient),
  'client/leaves-on-the-deck.ts': Effect.asVoid(leavesOnTheDeck),
  'client/light-a-stretch.ts': Effect.asVoid(lightAStretch),
  'client/light-the-pool.ts': Effect.asVoid(lightThePool),
  'client/load-a-score.ts': Effect.asVoid(loadAScore),
  'client/load-a-track.ts': Effect.asVoid(loadATrack),
  'client/make-a-wash.ts': Effect.asVoid(makeAWash),
  'client/open-the-show.ts': Effect.asVoid(openTheShow),
  'client/open-two-wings.ts': Effect.asVoid(openTwoWings),
  'client/pause-what-plays.ts': Effect.asVoid(pauseWhatPlays),
  'client/play-at-the-tracks-tempo.ts': Effect.asVoid(playAtTheTracksTempo),
  'client/play-from-the-start.ts': Effect.asVoid(playFromTheStart),
  'client/play-the-fifth-act.ts': Effect.asVoid(playTheFifthAct),
  'client/play-the-next-act.ts': Effect.asVoid(playTheNextAct),
  'client/play-two-tracks.ts': Effect.asVoid(playTwoTracks),
  'client/read-the-api.ts': Effect.asVoid(readTheApi),
  'client/read-the-moment.ts': Effect.asVoid(readTheMoment),
  'client/read-the-stage.ts': Effect.asVoid(readTheStage),
  'client/red-rails.ts': Effect.asVoid(redRails),
  'client/release-everything.ts': Effect.asVoid(releaseEverything),
  'client/release-the-fixtures.ts': Effect.asVoid(releaseTheFixtures),
  'client/remove-house-red.ts': Effect.asVoid(removeHouseRed),
  'client/remove-house-rings.ts': Effect.asVoid(removeHouseRings),
  'client/remove-the-lamp.ts': Effect.asVoid(removeTheLamp),
  'client/ring-the-curtains.ts': Effect.asVoid(ringTheCurtains),
  'client/ripple-the-rings.ts': Effect.asVoid(rippleTheRings),
  'client/run-a-flash-down-the-hall.ts': Effect.asVoid(runAFlashDownTheHall),
  'client/run-along-the-roof.ts': Effect.asVoid(runAlongTheRoof),
  'client/send-a-wave.ts': Effect.asVoid(sendAWave),
  'client/show-a-drawing.ts': Effect.asVoid(showADrawing),
  'client/show-a-picture.ts': Effect.asVoid(showAPicture),
  'client/skip-the-opening.ts': Effect.asVoid(skipTheOpening),
  'client/soften-the-flashes.ts': Effect.asVoid(softenTheFlashes),
  'client/sparkle.ts': Effect.asVoid(sparkle),
  'client/store-a-colour.ts': Effect.asVoid(storeAColour),
  'client/store-a-drawing.ts': Effect.asVoid(storeADrawing),
  'client/store-a-picture.ts': Effect.asVoid(storeAPicture),
  'client/strike-the-hall.ts': Effect.asVoid(strikeTheHall),
  'client/strobe-the-apron.ts': Effect.asVoid(strobeTheApron),
  'client/strobe-too-fast.ts': Effect.asVoid(strobeTooFast),
  'client/swap-the-wall-colours.ts': Effect.asVoid(swapTheWallColours),
  'client/tear-the-rings.ts': Effect.asVoid(tearTheRings),
  'client/tilt-a-rail.ts': Effect.asVoid(tiltARail),
  'client/turn-the-gaps.ts': Effect.asVoid(turnTheGaps),
  'client/twist-the-stars.ts': Effect.asVoid(twistTheStars),
  'client/unload-the-track.ts': Effect.asVoid(unloadTheTrack),
  'client/watch-from-the-crane.ts': Effect.asVoid(watchFromTheCrane),
});

/**
 * The bodies a program sent, without the question for the version it asks before its first command.
 */
const commandsOf = withoutQuestions(['GetApi']);

/**
 * A program a guide shows and the request of the JSON tab beside it, once for each pair however many pages show it.
 */
const shownPairs = Effect.map(guides, (pages) => {
  const pairs = Array.flatMap(pages, ({ file, text }) => {
    return Array.flatMap(exampleTabsOf(file, text), ({ client, json }) => {
      return Option.toArray(
        Option.zipWith(json, client, (request, program) => {
          return {
            program,
            request,
          };
        }),
      );
    });
  });

  return Array.dedupeWith(pairs, Equal.equals);
});

/**
 * Where a program sends anything but the request beside it, as the program, what it
 * sent and what the request holds, or where the program has no entry in `PROGRAMS`.
 */
const programMismatch = Effect.fnUntraced(function* ({ program, request }: { readonly program: string; readonly request: string }) {
  const shown = yield* requestOf(request);
  const example = PROGRAMS.lookup(program);

  if (Option.isNone(example)) {
    return Option.some({
      program,
      sent: 'not in PROGRAMS',
      shown,
    });
  }

  const bodies = yield* bodiesSentBy(example.value);
  const sent = commandsOf(bodies, shown);

  if (Equal.equals(sent, [shown])) {
    return Option.none();
  }

  return Option.some({
    program,
    sent,
    shown,
  });
});

layer(NodeServices.layer)('The client’s examples', (it) => {
  it.effect('send the request of the JSON tab beside them, value for value', () => {
    return Effect.gen(function* () {
      const pairs = yield* shownPairs;

      const mismatches = yield* Effect.forEach(pairs, programMismatch, {
        concurrency: 1,
      });

      assert.isAbove(pairs.length, 40);
      assert.deepStrictEqual(Array.getSomes(mismatches), []);
    });
  });

  it.effect('are each shown beside a request', () => {
    return Effect.gen(function* () {
      const pairs = yield* shownPairs;

      const shown = Array.map(pairs, ({ program }) => {
        return program;
      });

      const unshown = Array.filterMap(PROGRAMS.toEntries(), ([program]) => {
        if (Array.contains(shown, program)) {
          return Result.failVoid;
        }

        return Result.succeed(program);
      });

      assert.deepStrictEqual(unshown, []);
    });
  });
});
