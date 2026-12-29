import { NodeHttpClient } from '@effect/platform-node';
import { assert, inject, layer } from '@effect/vitest';
import { inRealTime } from '@microeinhundert/test-kit';
import { FIRST_PART, INSTALL_PLATFORM } from '@microeinhundert/updates/testing';
import { Array, Duration, Effect, FileSystem, Layer, MutableRef, Option, Path, Schedule, String } from 'effect';
import type { ElectronApplication, Page } from 'playwright';

import { answerFor } from '#tests/helpers/announcement-runs.ts';
import { electronPath } from '#tests/helpers/electron.ts';
import { VOICE_FOLDER } from '#tests/helpers/fetched-voice.ts';
import { pressed, quit, screenShown, showPlayed, soughtToEnd, stageStarted, typed } from '#tests/helpers/opened-launcher.ts';
import { freePort, isGroupLeft } from '#tests/helpers/playback/stage-fixtures.ts';
import { readyToOpen } from '#tests/helpers/ready-launcher.ts';

/**
 * The folder of the Launcher that only has its folder and its port from the test.
 */
const WHOLE = 'tests/whole';

/**
 * An archive of Electron's with no file in it: how long what follows is, four times over, and the list of its files.
 */
const EMPTY_ARCHIVE = '\u0004\0\0\0\u0014\0\0\0\u0010\0\0\0\u000C\0\0\0{"files":{}}';

/**
 * How long the build, Electron's starts, the whole run and its end may take together on a loaded machine.
 */
const RUN_TIMEOUT = Duration.toMillis(Duration.minutes(3));

/**
 * Starts the ready Stage, and waits until its Show plays.
 */
const begun = Effect.fnUntraced(function* (page: Page) {
  yield* stageStarted(page);
  yield* showPlayed(page);
});

/**
 * Waits until the notice of the header says these words, and no others.
 */
const noticeShown = (page: Page, name: string) => {
  return Effect.promise(() => {
    return page
      .getByRole('button', {
        exact: true,
        name,
      })
      .waitFor();
  });
};

/**
 * Quits the Launcher while its Stage runs: gives its exit code, and whether a process of the Stage's is left.
 */
const quitWithStage = Effect.fnUntraced(function* (application: ElectronApplication, stagePid: number) {
  const exitCode = yield* quit(application);
  const isLeft = yield* isGroupLeft(stagePid);

  return {
    exitCode,
    isLeft,
  };
});

/**
 * The ID of the one announcement a Launcher keeps in its folder, once it is there.
 */
const announcedIn = Effect.fnUntraced(
  function* (folder: string) {
    const fileSystem = yield* FileSystem.FileSystem;
    const names = yield* fileSystem.readDirectory(`${folder}/announcements`);

    return yield* Effect.fromOption(
      Array.findFirst(names, (name) => {
        return name.length === 64;
      }),
    );
  },
  Effect.retry(Schedule.spaced(Duration.millis(100))),
  inRealTime('the announcement being kept', Duration.seconds(30)),
);

// The live clock, so that a build or a program that hangs is ended.
layer(Layer.merge(INSTALL_PLATFORM, NodeHttpClient.layerUndici), {
  excludeTestServices: true,
})('the whole Launcher in Electron', (it) => {
  it.effect.skipIf(Option.isNone(electronPath()))(
    'downloads the Stage and plays it, leaves no process, and is ready without its source from then on',
    () => {
      return Effect.gen(function* () {
        const { open, pid, server } = yield* readyToOpen(WHOLE);
        const { application, page } = yield* open();

        yield* begun(page);

        const firstPid = yield* pid;

        yield* pressed(page, 'Pause');
        yield* screenShown(page, 'The Show is paused');
        yield* pressed(page, 'Play');
        yield* screenShown(page, 'The Show is playing');
        yield* pressed(page, 'Pause');
        yield* screenShown(page, 'The Show is paused');
        yield* soughtToEnd(page);
        yield* pressed(page, 'Close the Stage');
        yield* screenShown(page, 'The Stage is ready');

        const isFirstLeft = yield* isGroupLeft(firstPid);

        assert.isFalse(isFirstLeft);

        yield* begun(page);

        const secondPid = yield* pid;
        const end = yield* quitWithStage(application, secondPid);

        assert.notStrictEqual(secondPid, firstPid);
        assert.deepStrictEqual(end, {
          exitCode: 0,
          isLeft: false,
        });

        const gonePort = yield* freePort;

        const again = yield* open({
          PERIHELION_STAGE_VERSIONS: `http://127.0.0.1:${gonePort}/list.json`,
        });

        yield* screenShown(again.page, 'The Stage is ready');

        const lastExitCode = yield* quit(again.application);

        assert.strictEqual(lastExitCode, 0);
        assert.lengthOf(MutableRef.get(server.asked), 1);
      });
    },
    RUN_TIMEOUT,
  );

  it.effect.skipIf(Option.isNone(electronPath()) || !inject('isVoiceFetched'))(
    'speaks the artist typed on the page, and serves the announcement to the Stage it starts, on the port it hands it',
    () => {
      return Effect.gen(function* () {
        const { announcementsVariables, folder, open, pid } = yield* readyToOpen(WHOLE);

        const { application, page } = yield* open({
          WHOLE_VOICE: VOICE_FOLDER,
        });

        yield* stageStarted(page);
        yield* typed(page, {
          label: 'Artist',
          text: 'Daft Punk',
        });
        yield* showPlayed(page);
        yield* pid;

        const variables = yield* announcementsVariables;
        const port = String.replace(Array.join(variables, ' '), 'PERIHELION_ANNOUNCEMENTS_PORT=', '');
        const id = yield* announcedIn(folder);
        const welcome = yield* answerFor(port, `/${id}/welcome.wav`);
        const unknown = yield* answerFor(port, `/${String.repeat('0', 64)}/welcome.wav`);
        const exitCode = yield* quit(application);

        assert.match(port, /^\d+$/u);
        assert.strictEqual(welcome.type, 'audio/wav');
        assert.isTrue(String.startsWith(welcome.text, 'RIFF'));
        assert.strictEqual(unknown.status, 404);
        assert.strictEqual(exitCode, 0);
      });
    },
    RUN_TIMEOUT,
  );

  it.effect.skipIf(Option.isNone(electronPath()))(
    'gets a newer Stage by itself beside the installed one, and starts it the next time',
    () => {
      return Effect.gen(function* () {
        const { offerVersion, open, server } = yield* readyToOpen(WHOLE);
        const first = yield* open();

        yield* noticeShown(first.page, 'Stage 1.0.0');
        yield* quit(first.application);
        yield* offerVersion('1.1.0');

        const { application, page } = yield* open();

        yield* noticeShown(page, 'New Stage ready');
        yield* screenShown(page, 'The Stage is ready');
        yield* begun(page);
        yield* noticeShown(page, 'Stage 1.1.0');

        const exitCode = yield* quit(application);

        assert.strictEqual(exitCode, 0);
        assert.lengthOf(MutableRef.get(server.asked), 2);
      });
    },
    RUN_TIMEOUT,
  );

  it.effect.skipIf(Option.isNone(electronPath()))(
    'plays the Stage it has where a newer one does not start, and never gets that one again',
    () => {
      return Effect.gen(function* () {
        const { offerCrashing, open, server } = yield* readyToOpen(WHOLE);
        const first = yield* open();

        yield* noticeShown(first.page, 'Stage 1.0.0');
        yield* quit(first.application);
        yield* offerCrashing('1.1.0');

        const { application, page } = yield* open();

        yield* noticeShown(page, 'New Stage ready');
        yield* begun(page);
        yield* noticeShown(page, 'New Stage set aside');
        yield* quit(application);

        const again = yield* open();

        yield* begun(again.page);
        yield* noticeShown(again.page, 'Stage 1.0.0');
        yield* quit(again.application);

        assert.lengthOf(MutableRef.get(server.asked), 2);
      });
    },
    RUN_TIMEOUT,
  );

  it.effect.skipIf(Option.isNone(electronPath()))(
    'removes a whole app that is made with Electron, whose archive Electron takes for a folder',
    () => {
      return Effect.gen(function* () {
        const fileSystem = yield* FileSystem.FileSystem;
        const path = yield* Path.Path;
        const { folder, open } = yield* readyToOpen(WHOLE);
        const removing = path.join(folder, 'stage', 'removing');
        const resources = path.join(removing, '0.9.0', 'content', 'Shelf.app', 'Contents', 'Resources');

        yield* fileSystem.makeDirectory(resources, {
          recursive: true,
        });
        yield* fileSystem.writeFileString(path.join(resources, 'app.asar'), EMPTY_ARCHIVE);

        const { application, page } = yield* open();

        yield* screenShown(page, 'The Stage is ready');
        yield* quit(application);

        const isLeft = yield* fileSystem.exists(removing);

        assert.isFalse(isLeft);
      });
    },
    RUN_TIMEOUT,
  );

  it.effect.skipIf(Option.isNone(electronPath()))(
    'goes on where the connection broke once the person tries again',
    () => {
      return Effect.gen(function* () {
        const { open, server } = yield* readyToOpen(WHOLE);

        MutableRef.set(server.manner, 'breaks');

        const { application, page } = yield* open();

        yield* screenShown(page, 'The download stopped');
        MutableRef.set(server.manner, 'serves');
        yield* pressed(page, 'Try again');
        yield* screenShown(page, 'The Stage is ready');

        const exitCode = yield* quit(application);

        assert.strictEqual(exitCode, 0);
        assert.deepStrictEqual(Array.last(MutableRef.get(server.asked)), Option.some(Option.some(`bytes=${FIRST_PART}-`)));
      });
    },
    RUN_TIMEOUT,
  );
});
