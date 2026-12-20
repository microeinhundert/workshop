import { Context, Effect, Layer, Option, Schema } from 'effect';

import { nextActOn, releaseOn, setFixturesOn, setLasersOn, setShowOn, setTrussesOn } from '#src/shared/api/programmer-commands.ts';
import { accepted, readAnswer, sendCommand, stageCall } from '#src/shared/api/stage-calls.ts';
import { WireStageState, WireTransport, WireViewCommand } from '#src/shared/api/stage-wire.ts';
import { RemoteControl, type RemoteControlPort, type RemoteRequest } from '#src/shared/model/remote-control.ts';
import type { StageTransport } from '#src/shared/model/stage-transport.ts';
import type { ViewCommand } from '#src/shared/model/view-command.ts';

/**
 * Where a property lives and which: the object path of an actor or its component and the property's C++ name.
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
 * A request to a property of an object, in the keys Remote Control documents for `/remote/object/property`: a read, or
 * a write where it carries a value.
 */
const propertyRequest = (address: PropertyAddress, value: Option.Option<Schema.Json>): RemoteRequest => {
  const target = {
    objectPath: address.objectPath,
    propertyName: address.propertyName,
  };

  return {
    body: Option.some(
      Option.match(value, {
        onNone: () => {
          return {
            ...target,
            access: 'READ_ACCESS',
          };
        },
        onSome: (written) => {
          return {
            ...target,
            access: 'WRITE_ACCESS',
            propertyValue: {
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
 * Writes a `SetTransport` command as the stage actor takes it.
 */
const encodeTransport = Schema.encodeEffect(WireTransport);

/**
 * Writes a `SetView` command as the stage actor takes it.
 */
const encodeViewCommand = Schema.encodeEffect(WireViewCommand);

/**
 * Moves the transport to a moment of the Score, held or playing (`SetTransport`).
 */
const setTransportOn = (remoteControl: RemoteControlPort) => {
  return Effect.fn('StageRemote.setTransport')(function* (transport: StageTransport) {
    yield* sendCommand(remoteControl, 'SetTransport', encodeTransport(transport));
  });
};

/**
 * Shows the stage from a View, turned, tilted and zoomed (`SetView`).
 */
const setViewOn = (remoteControl: RemoteControlPort) => {
  return Effect.fn('StageRemote.setView')(function* (view: ViewCommand) {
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
 * The stage actor over Remote Control: its transport and View, the programmer's commands (the show's state, the
 * Fixtures, the trusses, the lasers) and their release, the jump to the next Act, its state read back, the routes
 * Remote Control serves, and any object's property read or written.
 */
const make = Effect.gen(function* () {
  const remoteControl = yield* RemoteControl;

  return {
    info: infoOn(remoteControl),
    nextAct: nextActOn(remoteControl),
    readProperty: readPropertyOn(remoteControl),
    release: releaseOn(remoteControl),
    setFixtures: setFixturesOn(remoteControl),
    setLasers: setLasersOn(remoteControl),
    setShow: setShowOn(remoteControl),
    setTransport: setTransportOn(remoteControl),
    setTrusses: setTrussesOn(remoteControl),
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
