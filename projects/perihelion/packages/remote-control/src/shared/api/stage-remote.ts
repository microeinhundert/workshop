import { Context, Effect, Function, Layer, Match, Option, Schema } from 'effect';

import { WireControl, WireCue, WireFixtureFrame, WireLaserFrame, WireShow, WireStageState, WireTransport, WireViewCommand } from '#src/shared/api/stage-wire.ts';
import { RemoteAnswerUnreadable, RemoteCallRefused, RemoteCommandInvalid } from '#src/shared/model/remote-control-failures.ts';
import { RemoteControl, type RemoteControlPort, type RemoteRequest, type RemoteResponse } from '#src/shared/model/remote-control.ts';
import { COMMAND_PARAMETER, STAGE_OBJECT_PATH, type StageFunction } from '#src/shared/model/stage-object.ts';

/**
 * Where a property lives and which: the object path of an actor's component and the property's C++ name.
 */
export interface PropertyAddress {
  readonly objectPath: string;
  readonly propertyName: string;
}

/**
 * A property and the value to write to it.
 */
export interface PropertyWrite extends PropertyAddress {
  readonly value: Schema.Json;
}

/**
 * The reason Remote Control gives for refusing a request.
 */
const decodeRefusal = Schema.decodeUnknownOption(
  Schema.Struct({
    errorMessage: Schema.String,
  }),
);

/**
 * The answer of a call with a return value, `GetState`'s.
 */
const decodeState = Schema.decodeUnknownEffect(
  Schema.Struct({
    ReturnValue: WireStageState,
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
 * A property's value as Remote Control answers a read: an object whose key is the property's name.
 */
const decodePropertyValue = Schema.decodeUnknownEffect(Schema.JsonObject);

/**
 * The reason in a refusal's body, or a note that it gave none.
 */
const refusalReason = (body: Option.Option<Schema.Json>) => {
  return Option.flatMap(body, decodeRefusal).pipe(
    Option.match({
      onNone: Function.constant('no reason given'),
      onSome: (refusal) => {
        return refusal.errorMessage;
      },
    }),
  );
};

/**
 * The body of an answer, or `RemoteCallRefused` with Remote Control's reason where its status is no success.
 */
const requireAccepted = (what: string, response: RemoteResponse) => {
  return Match.value(response.status).pipe(
    Match.when(200, () => {
      return Effect.succeed(response.body);
    }),
    Match.orElse((status) => {
      return Effect.fail(
        RemoteCallRefused.make({
          message: `Remote Control refused ${what} with ${status}: ${refusalReason(response.body)}`,
          status,
        }),
      );
    }),
  );
};

/**
 * Sends a request and gives the body of its answer, failing with `RemoteCallRefused` where it was refused.
 */
const accepted = Effect.fnUntraced(function* (remoteControl: RemoteControlPort, what: string, request: RemoteRequest) {
  const response = yield* remoteControl.send(request);

  return yield* requireAccepted(what, response);
});

/**
 * Reads an answer's body with the decoder, failing with `RemoteAnswerUnreadable` naming what was asked where it does
 * not fit.
 */
const readAnswer = <
  Value,
  Failure extends {
    readonly message: string;
  },
>(
  what: string,
  decode: (body: Schema.Json) => Effect.Effect<Value, Failure>,
  body: Option.Option<Schema.Json>,
) => {
  return decode(Option.getOrNull(body)).pipe(
    Effect.mapError((error) => {
      return RemoteAnswerUnreadable.make({
        message: `Remote Control answered ${what} with a body the client cannot read: ${error.message}`,
      });
    }),
  );
};

/**
 * A call of a function of the stage actor with its parameters.
 */
const stageCall = (functionName: StageFunction, parameters: Schema.JsonObject): RemoteRequest => {
  return {
    body: Option.some({
      FunctionName: functionName,
      GenerateTransaction: false,
      ObjectPath: STAGE_OBJECT_PATH,
      Parameters: parameters,
    }),
    route: '/remote/object/call',
    verb: 'PUT',
  };
};

/**
 * A request to a property of an object: a read, or a write where it carries a value.
 */
const propertyRequest = (address: PropertyAddress, value: Option.Option<Schema.Json>): RemoteRequest => {
  const target = {
    ObjectPath: address.objectPath,
    PropertyName: address.propertyName,
  };

  return {
    body: Option.some(
      Option.match(value, {
        onNone: () => {
          return {
            ...target,
            Access: 'READ_ACCESS',
          };
        },
        onSome: (written) => {
          return {
            ...target,
            Access: 'WRITE_ACCESS',
            PropertyValue: {
              [address.propertyName]: written,
            },
          };
        },
      }),
    ),
    route: '/remote/object/property',
    verb: 'PUT',
  };
};

/**
 * Writes a `Cue` command as the stage actor takes it.
 */
const encodeCue = Schema.encodeEffect(WireCue);

/**
 * Writes a `SetControl` command as the stage actor takes it.
 */
const encodeControl = Schema.encodeEffect(WireControl);

/**
 * Writes a `SetFixtures` command as the stage actor takes it.
 */
const encodeFixtureFrame = Schema.encodeEffect(WireFixtureFrame);

/**
 * Writes a `SetLasers` command as the stage actor takes it.
 */
const encodeLaserFrame = Schema.encodeEffect(WireLaserFrame);

/**
 * Writes a `SetShow` command as the stage actor takes it.
 */
const encodeShow = Schema.encodeEffect(WireShow);

/**
 * Writes a `SetTransport` command as the stage actor takes it.
 */
const encodeTransport = Schema.encodeEffect(WireTransport);

/**
 * Writes a `SetView` command as the stage actor takes it.
 */
const encodeViewCommand = Schema.encodeEffect(WireViewCommand);

/**
 * Calls a command function of the stage actor with its command as its encoder writes it: it fails with
 * `RemoteCommandInvalid` before sending anything where the stage cannot take the command, and calls the function.
 */
const sendCommand = Effect.fnUntraced(function* (remoteControl: RemoteControlPort, functionName: StageFunction, encoding: Effect.Effect<Schema.Json, Schema.SchemaError>) {
  const encoded = yield* encoding.pipe(
    Effect.mapError((error) => {
      return RemoteCommandInvalid.make({
        message: `The stage cannot take this ${functionName}: ${error.message}`,
      });
    }),
  );

  yield* accepted(
    remoteControl,
    functionName,
    stageCall(functionName, {
      [COMMAND_PARAMETER]: encoded,
    }),
  );
});

/**
 * Jumps the stage to the next Act (`Cue`).
 */
const cueOn = Effect.fn('StageRemote.cueOn')(function* (remoteControl: RemoteControlPort) {
  yield* sendCommand(remoteControl, 'Cue', encodeCue({}));
});

/**
 * Gives control of the Show to the Score or to Remote Control (`SetControl`).
 */
const setControlOn = (remoteControl: RemoteControlPort) => {
  return Effect.fn('StageRemote.setControl')(function* (control: typeof WireControl.Type) {
    yield* sendCommand(remoteControl, 'SetControl', encodeControl(control));
  });
};

/**
 * Sets the fixtures it lists (`SetFixtures`).
 */
const setFixturesOn = (remoteControl: RemoteControlPort) => {
  return Effect.fn('StageRemote.setFixtures')(function* (frame: typeof WireFixtureFrame.Type) {
    yield* sendCommand(remoteControl, 'SetFixtures', encodeFixtureFrame(frame));
  });
};

/**
 * Sets the laser apertures it lists (`SetLasers`).
 */
const setLasersOn = (remoteControl: RemoteControlPort) => {
  return Effect.fn('StageRemote.setLasers')(function* (frame: typeof WireLaserFrame.Type) {
    yield* sendCommand(remoteControl, 'SetLasers', encodeLaserFrame(frame));
  });
};

/**
 * Sets the Show's parameters for a frame (`SetShow`).
 */
const setShowOn = (remoteControl: RemoteControlPort) => {
  return Effect.fn('StageRemote.setShow')(function* (parameters: typeof WireShow.Type) {
    yield* sendCommand(remoteControl, 'SetShow', encodeShow(parameters));
  });
};

/**
 * Moves the Show to a moment of the Score, held or playing (`SetTransport`).
 */
const setTransportOn = (remoteControl: RemoteControlPort) => {
  return Effect.fn('StageRemote.setTransport')(function* (transport: typeof WireTransport.Type) {
    yield* sendCommand(remoteControl, 'SetTransport', encodeTransport(transport));
  });
};

/**
 * Shows the stage from a View, turned, tilted and zoomed (`SetView`).
 */
const setViewOn = (remoteControl: RemoteControlPort) => {
  return Effect.fn('StageRemote.setView')(function* (view: typeof WireViewCommand.Type) {
    yield* sendCommand(remoteControl, 'SetView', encodeViewCommand(view));
  });
};

/**
 * The stage's state, read from what `GetState` returns.
 */
const stateOn = Effect.fn('StageRemote.stateOn')(function* (remoteControl: RemoteControlPort) {
  const body = yield* accepted(remoteControl, 'GetState', stageCall('GetState', {}));
  const answer = yield* readAnswer('GetState', decodeState, body);

  return answer.ReturnValue;
});

/**
 * The routes Remote Control serves, from `/remote/info`.
 */
const infoOn = Effect.fn('StageRemote.infoOn')(function* (remoteControl: RemoteControlPort) {
  const body = yield* accepted(remoteControl, '/remote/info', {
    body: Option.none(),
    route: '/remote/info',
    verb: 'GET',
  });

  return yield* readAnswer('/remote/info', decodeInfo, body);
});

/**
 * Reads a property of any object, `null` where the answer names no value for it.
 */
const readPropertyOn = (remoteControl: RemoteControlPort) => {
  return Effect.fn('StageRemote.readProperty')(function* (address: PropertyAddress) {
    const body = yield* accepted(remoteControl, `${address.objectPath}.${address.propertyName}`, propertyRequest(address, Option.none()));
    const values = yield* readAnswer(address.propertyName, decodePropertyValue, body);

    return Option.getOrNull(Option.fromUndefinedOr(values[address.propertyName]));
  });
};

/**
 * Writes a property of any object.
 */
const writePropertyOn = (remoteControl: RemoteControlPort) => {
  return Effect.fn('StageRemote.writeProperty')(function* (write: PropertyWrite) {
    yield* accepted(remoteControl, `${write.objectPath}.${write.propertyName}`, propertyRequest(write, Option.some(write.value)));
  });
};

/**
 * The stage actor over Remote Control: each of its command functions called with its command in the original's
 * metres and axes, its state read back, the routes Remote Control serves, and any object's property read or written.
 */
const make = Effect.gen(function* () {
  const remoteControl = yield* RemoteControl;

  return {
    cue: cueOn(remoteControl),
    info: infoOn(remoteControl),
    readProperty: readPropertyOn(remoteControl),
    setControl: setControlOn(remoteControl),
    setFixtures: setFixturesOn(remoteControl),
    setLasers: setLasersOn(remoteControl),
    setShow: setShowOn(remoteControl),
    setTransport: setTransportOn(remoteControl),
    setView: setViewOn(remoteControl),
    state: stateOn(remoteControl),
    writeProperty: writePropertyOn(remoteControl),
  };
});

/**
 * The stage actor over Remote Control, over the `RemoteControl` connection of the context (HTTP or WebSocket).
 */
export class StageRemote extends Context.Service<StageRemote>()('@microeinhundert/perihelion-remote-control/shared/api/stage-remote/StageRemote', {
  make,
}) {
  static readonly layerNoDeps = Layer.effect(this, this.make);
}
