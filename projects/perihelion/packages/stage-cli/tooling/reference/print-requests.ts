import { NodeServices } from '@effect/platform-node';
import { printJson } from '@microeinhundert/kit-foundation/json-printer';
import { readJson, sessionQuotes } from '@microeinhundert/perihelion-remote-control/testing';
import { bodyText, commandRuns, createRequests, printedText, scriptedFetch } from '@microeinhundert/test-kit';
import { Array, Console, Effect, Function, Inspectable, Layer, pipe, Runtime, Schema, Stdio, String } from 'effect';
import { FetchHttpClient } from 'effect/http';
import { TestConsole } from 'effect/testing';

import { REFUSALS_ON_STANDARD_ERROR } from '#src/app/cli/refusal-presenter.ts';
import { remoteCommand } from '#src/app/cli/remote-command.ts';

/**
 * The `remote` command line, run on the given arguments.
 */
const remote = commandRuns(remoteCommand);

/**
 * Runs one command line and gives the exit code the process would end with; a defect stays one.
 */
const exitCodeOf = (args: readonly string[]) => {
  return Effect.match(remote(args), {
    onFailure: Runtime.getErrorExitCode,
    onSuccess: Function.constant(0),
  });
};

/**
 * Reads the command lines to run: one list of arguments each, as they follow `npm run unreal:remote --`.
 */
const decodeCommandLines = Schema.decodeEffect(Schema.fromJsonString(Schema.Array(Schema.Array(Schema.String))));

/**
 * What a stage answers to a request, by its route and the text of its body.
 */
type AnswerTo = (url: string, body: string) => Schema.Json;

/**
 * What a stage that answers as the recorded one did answers to a request, by its route and the text of its body: its
 * version, its state, the flashes of a Score it leaves out, the moment, or, to a command, that it plays it as asked.
 */
const recordedAnswers = Effect.map(sessionQuotes, ({ api, firstState, flashesLeftOut, readSeconds }): AnswerTo => {
  return (url, body) => {
    if (pipe(body, String.includes('"functionName":"GetApi"'))) {
      return api;
    }

    if (pipe(body, String.includes('"functionName":"GetState"'))) {
      return firstState;
    }

    if (pipe(body, String.includes('"functionName":"GetFlashesLeftOut"'))) {
      return flashesLeftOut;
    }

    if (pipe(url, String.endsWith('/remote/object/property'))) {
      return readSeconds;
    }

    return {
      ReturnValue: {
        FlashForecast: 'NoneHeldBack',
      },
    };
  };
});

/**
 * The text of a request's body that `fetch` was given.
 */
const textOf = (init: RequestInit | undefined) => {
  return Inspectable.toStringUnknown(bodyText(init?.body));
};

/**
 * Runs one command line against a stage that answers as the recorded one did, with a console of its own, and gives the
 * bodies it sent, the question for the version included, the exit code the process would
 * end with, and what it printed on standard output and standard error.
 */
const sentBy = Effect.fnUntraced(function* (answerTo: AnswerTo, args: readonly string[]) {
  const console = yield* TestConsole.make;

  const fetch = scriptedFetch((input, init) => {
    return Promise.resolve(Response.json(answerTo(new Request(input).url, textOf(init))));
  });

  const exitCode = yield* exitCodeOf(args).pipe(Effect.provideService(FetchHttpClient.Fetch, fetch.run), Effect.provideService(Console.Console, console));
  const errorLines = yield* console.errorLines;
  const logLines = yield* console.logLines;

  const bodies = yield* Effect.forEach(
    createRequests(fetch)(''),
    ({ init }) => {
      return readJson(textOf(init));
    },
    {
      concurrency: 1,
    },
  );

  return {
    args,
    bodies,
    errors: printedText(errorLines),
    exitCode,
    output: printedText(logLines),
  };
});

/**
 * Runs every command line the first argument lists against a stand-in for the
 * running stage that answers as the recorded one did, and gives what each sent and printed.
 */
const printRequests = Effect.gen(function* () {
  const stdio = yield* Stdio.Stdio;
  const args = yield* stdio.args;
  const text = yield* Effect.fromOption(Array.head(args));
  const commandLines = yield* decodeCommandLines(text);
  const answerTo = yield* recordedAnswers;

  return yield* Effect.forEach(
    commandLines,
    (commandLine) => {
      return sentBy(answerTo, commandLine);
    },
    {
      concurrency: 1,
    },
  );
});

/**
 * Prints, as JSON on standard output, the request bodies each command line of `unreal:remote` sends, the question for
 * the version it asks before its first command and the read of the state it reports from included, with what it prints
 * and its exit code: the docs' test of their shell examples runs `node <this file> '<the command lines as JSON>'` in a
 * folder that holds the files the commands name, and compares what each sent and printed with the request and the
 * output the page shows beside it. A refused command line prints where `stage` itself does, its help on standard error.
 * No stage is reached over HTTP, where a stand-in `fetch` answers every request; a command that goes over WebSocket
 * (`watch`, `--websocket`) would reach for a real stage, so the caller leaves those out.
 */
printJson(printRequests, Layer.mergeAll(NodeServices.layer, REFUSALS_ON_STANDARD_ERROR));
