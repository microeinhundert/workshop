// @public-surface: part of Perihelion's public surface, so a change here updates its docs in the same change.

import { LookupTable } from '@microeinhundert/effect-kit';
import { Context, Effect, Layer, Option, Schema } from 'effect';

import { WireReportedFlashesLeftOut } from '#src/shared/api/flashes-left-out-wire.ts';
import { WireFlashes } from '#src/shared/api/flashes-wire.ts';
import { nextAct, releaseOn, removeColourPresetsOn, setColourPresetsOn, setFixturesOn, setLasersOn, setPixelLinesOn, setShowOn, setStrobesOn, setTrussesOn } from '#src/shared/api/programmer-commands.ts';
import { WireControlSource } from '#src/shared/api/release-wire.ts';
import { removeScreenDrawingsOn, removeScreenPresetsOn, setScreenDrawingsOn, setScreenPresetsOn, setScreensOn } from '#src/shared/api/screen-commands.ts';
import { functionSpan, OPERATION_SPAN } from '#src/shared/api/sentry-operations.ts';
import { skipOpening, startShowOn } from '#src/shared/api/show-start-commands.ts';
import { WireStageApi } from '#src/shared/api/stage-api-wire.ts';
import { accepted, commandEncoder, readAnswer, sendCommand, stageCall, type StageConnection } from '#src/shared/api/stage-calls.ts';
import { withOutcome } from '#src/shared/api/stage-spans.ts';
import { WireReportedState } from '#src/shared/api/stage-state-wire.ts';
import { checkedConnection } from '#src/shared/api/stage-version.ts';
import { trackCommands } from '#src/shared/api/track-commands.ts';
import { WireTransport } from '#src/shared/api/transport-wire.ts';
import { UnrealView, WireViewCommand } from '#src/shared/api/view-wire.ts';
import type { FlashesCommand } from '#src/shared/model/flashes-command.ts';
import type { ControlSource } from '#src/shared/model/programmer-channel.ts';
import { RemoteControl, type RemoteControlPort, type RemoteRequest } from '#src/shared/model/remote-control.ts';
import { ScoreSeconds } from '#src/shared/model/show-measures.ts';
import { STAGE_ACTOR_NAME, STAGE_OBJECT_PATH, type StageProperty } from '#src/shared/model/stage-object.ts';
import type { StageTransport } from '#src/shared/model/stage-transport.ts';
import type { StageView } from '#src/shared/model/stage-view.ts';
import type { ViewCommand } from '#src/shared/model/view-command.ts';

/**
 * The answer of a call with a return value, `GetState`'s.
 */
const decodeState = Schema.decodeUnknownEffect(
  Schema.Struct({
    ReturnValue: WireReportedState,
  }),
);

/**
 * The answer of `GetFlashesLeftOut`.
 */
const decodeFlashesLeftOut = Schema.decodeUnknownEffect(
  Schema.Struct({
    ReturnValue: WireReportedFlashesLeftOut,
  }),
);

/**
 * The answer of `GetApi`.
 */
const decodeApi = Schema.decodeUnknownEffect(
  Schema.Struct({
    ReturnValue: WireStageApi,
  }),
);

/**
 * What `/remote/info` answers that the client reads: the routes Remote Control serves.
 */
const decodeInfo = Schema.decodeUnknownEffect(
  Schema.Struct({
    routes: Schema.Array(
      Schema.Struct({
        description: Schema.String,
        path: Schema.String,
        verb: Schema.String,
      }).pipe(
        Schema.encodeKeys({
          description: 'Description',
          path: 'Path',
          verb: 'Verb',
        }),
      ),
    ),
  }).pipe(
    Schema.encodeKeys({
      routes: 'HttpRoutes',
    }),
  ),
);

/**
 * The value of each property the stage actor's guard lets Remote Control read, as the stage's state holds it.
 */
interface PropertyValues {
  readonly ControlSource: ControlSource;
  readonly Seconds: ScoreSeconds;
  readonly View: StageView;
}

/**
 * The reader of each property's value from the answer to its read, typed by the property.
 */
type PropertyDecoders = {
  readonly [Property in StageProperty]: (body: Schema.Json) => Effect.Effect<PropertyValues[Property], Schema.SchemaError>;
};

/**
 * Reads a property's value from the answer to its read, an object whose one key
 * is the property's name, by the schema of the same field of the stage's state.
 */
const decodePropertyValue = <Value, Encoded>(property: StageProperty, schema: Schema.Codec<Value, Encoded>) => {
  const decode = Schema.decodeUnknownEffect(
    Schema.Struct({
      value: schema,
    }).pipe(
      Schema.encodeKeys({
        value: property,
      }),
    ),
  );

  return (body: Schema.Json) => {
    return decode(body).pipe(
      Effect.map(({ value }) => {
        return value;
      }),
    );
  };
};

/**
 * The reader of each property's value, as `GetState` reads the same
 * field: the View and the control source by their enumerators' names.
 */
const PROPERTY_DECODERS = LookupTable.make<PropertyDecoders>({
  ControlSource: decodePropertyValue('ControlSource', WireControlSource),
  Seconds: decodePropertyValue('Seconds', ScoreSeconds),
  View: decodePropertyValue('View', UnrealView),
});

/**
 * A read of a property of the stage actor, in the keys Remote Control documents for `/remote/object/property`.
 */
const propertyRead = (property: StageProperty): RemoteRequest => {
  return {
    body: Option.some({
      access: 'READ_ACCESS',
      objectPath: STAGE_OBJECT_PATH,
      propertyName: property,
    }),
    route: '/remote/object/property',
    verb: 'PUT',
  };
};

/**
 * Writes a `SetTransport` command as the stage actor takes it.
 */
const encodeTransport = commandEncoder(WireTransport);

/**
 * Writes a `SetView` command as the stage actor takes it.
 */
const encodeViewCommand = commandEncoder(WireViewCommand);

/**
 * Writes a `SetFlashes` command as the stage actor takes it.
 */
const encodeFlashes = commandEncoder(WireFlashes);

/**
 * Holds the transport or plays it on, where it stands or from a moment of the Score (`SetTransport`).
 */
const setTransportOn = (stageConnection: StageConnection) => {
  return Effect.fn('StageRemote.setTransport', functionSpan('SetTransport'))(function* (transport: StageTransport) {
    yield* sendCommand(stageConnection, 'SetTransport', encodeTransport(transport));
  }, withOutcome);
};

/**
 * Shows the stage from a View, turned, tilted and zoomed (`SetView`).
 */
const setViewOn = (stageConnection: StageConnection) => {
  return Effect.fn('StageRemote.setView', functionSpan('SetView'))(function* (view: ViewCommand) {
    yield* sendCommand(stageConnection, 'SetView', encodeViewCommand(view));
  }, withOutcome);
};

/**
 * Softens the stage's flashes for its viewer or lets them flash, and
 * says whether the viewer has been warned of them (`SetFlashes`).
 */
const setFlashesOn = (stageConnection: StageConnection) => {
  return Effect.fn('StageRemote.setFlashes', functionSpan('SetFlashes'))(function* (command: FlashesCommand) {
    yield* sendCommand(stageConnection, 'SetFlashes', encodeFlashes(command));
  }, withOutcome);
};

/**
 * The stage's state, read from what `GetState` returns.
 */
const state = Effect.fn('StageRemote.state', functionSpan('GetState'))(function* (stageConnection: StageConnection) {
  const body = yield* accepted(stageConnection, 'GetState', stageCall('GetState', {}));
  const answer = yield* readAnswer('GetState', decodeState, body);

  return answer.ReturnValue;
}, withOutcome);

/**
 * Which flashes of the Score that plays the limit on flicker leaves out, read from what `GetFlashesLeftOut` returns.
 */
const flashesLeftOut = Effect.fn('StageRemote.flashesLeftOut', functionSpan('GetFlashesLeftOut'))(function* (stageConnection: StageConnection) {
  const body = yield* accepted(stageConnection, 'GetFlashesLeftOut', stageCall('GetFlashesLeftOut', {}));
  const answer = yield* readAnswer('GetFlashesLeftOut', decodeFlashesLeftOut, body);

  return answer.ReturnValue;
}, withOutcome);

/**
 * What the stage's API is, read from what `GetApi` returns: its version and the stage's own WebSocket messages. A stage
 * of any version is asked, so a caller can say which one it met.
 */
const api = Effect.fn('StageRemote.api', functionSpan('GetApi'))(function* (remoteControl: RemoteControlPort) {
  const body = yield* accepted(remoteControl, 'GetApi', stageCall('GetApi', {}));
  const answer = yield* readAnswer('GetApi', decodeApi, body);

  return answer.ReturnValue;
}, withOutcome);

/**
 * The routes Remote Control serves, from `/remote/info`: Unreal's own answer, whatever the version of the stage's API.
 */
const info = Effect.fn('StageRemote.info', OPERATION_SPAN)(function* (remoteControl: RemoteControlPort) {
  const body = yield* accepted(remoteControl, '/remote/info', {
    body: Option.none(),
    route: '/remote/info',
    verb: 'GET',
  });

  return yield* readAnswer('/remote/info', decodeInfo, body);
}, withOutcome);

/**
 * Reads a property of the stage's state on the stage actor, as the stage's state holds it
 * (`Seconds` a moment of the Score, `View` a View, `ControlSource` a control source), failing
 * with `RemoteAnswerUnreadable` where the answer holds no value of it the client can read.
 * The stage's guard reads no other property and writes none, so the client offers neither.
 */
const readPropertyOn = (stageConnection: StageConnection) => {
  return Effect.fn('StageRemote.readProperty', OPERATION_SPAN)(function* <Property extends StageProperty>(property: Property) {
    yield* Effect.annotateCurrentSpan('stage.property', property);

    const body = yield* accepted(stageConnection, `${STAGE_ACTOR_NAME}.${property}`, propertyRead(property));

    return yield* readAnswer(property, PROPERTY_DECODERS.get(property), body);
  }, withOutcome);
};

/**
 * What a client stores in the stage by name and removes again: the colour and screen presets, and the drawings.
 */
const storeCommands = (stageConnection: StageConnection) => {
  return {
    removeColourPresets: removeColourPresetsOn(stageConnection),
    removeScreenDrawings: removeScreenDrawingsOn(stageConnection),
    removeScreenPresets: removeScreenPresetsOn(stageConnection),
    setColourPresets: setColourPresetsOn(stageConnection),
    setScreenDrawings: setScreenDrawingsOn(stageConnection),
    setScreenPresets: setScreenPresetsOn(stageConnection),
  };
};

/**
 * The stage actor over Remote Control: its transport and View, the programmer's commands (the show's state, the
 * Fixtures, the trusses, the lasers, the strobes, the pixel lines, the LED panels) and their release, the colour and
 * screen presets, the drawings for the panels, the Track the Show plays to, the start of the Show with its Opening and
 * the skip of it, the jump to the next Act, what its viewer chose about the flashes, which flashes of the Score are
 * left out, its state read back whole or by property, its API's version and messages, and the routes Remote Control
 * serves. Every operation but the last two goes to a stage of the client's own version alone (`checkedConnection`).
 */
const make = Effect.gen(function* () {
  const remoteControl = yield* RemoteControl;
  const stageConnection = yield* checkedConnection(remoteControl);

  return {
    ...storeCommands(stageConnection),
    ...trackCommands(stageConnection),
    api: api(remoteControl),
    flashesLeftOut: flashesLeftOut(stageConnection),
    info: info(remoteControl),
    nextAct: nextAct(stageConnection),
    readProperty: readPropertyOn(stageConnection),
    release: releaseOn(stageConnection),
    setFixtures: setFixturesOn(stageConnection),
    setFlashes: setFlashesOn(stageConnection),
    setLasers: setLasersOn(stageConnection),
    setPixelLines: setPixelLinesOn(stageConnection),
    setScreens: setScreensOn(stageConnection),
    setShow: setShowOn(stageConnection),
    setStrobes: setStrobesOn(stageConnection),
    setTransport: setTransportOn(stageConnection),
    setTrusses: setTrussesOn(stageConnection),
    setView: setViewOn(stageConnection),
    skipOpening: skipOpening(stageConnection),
    startShow: startShowOn(stageConnection),
    state: state(stageConnection),
  };
});

/**
 * The stage actor over Remote Control, over the `RemoteControl` connection of the context (HTTP or WebSocket). It asks
 * the stage once for the version of its API, before the first operation that needs it, and fails every one with
 * `StageVersionUnsupported` where that is another than the client's (`STAGE_API_VERSION`).
 */
export class StageRemote extends Context.Service<StageRemote>()('@microeinhundert/perihelion-remote-control/shared/api/stage-remote/StageRemote', {
  make,
}) {
  static readonly layerNoDeps = Layer.effect(this, this.make);
}
