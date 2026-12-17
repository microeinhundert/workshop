import { Array, Function, Option, pipe, Predicate, type Schema } from 'effect';

import { arrayOf, entriesOf, objectOf, stringOf, typeName } from '#src/features/claude/model/claude-json.ts';
import { type ConfigSource, configSources } from '#src/features/claude/model/config-sources.ts';
import { HANDLER_FIELDS, HookEventSchema } from '#src/features/claude/model/hook-vocabulary.ts';
import type { PluginSnapshot } from '#src/features/plugin/model/plugin-snapshot.ts';
import { type Diagnostic, failure, isFailure, warning } from '#src/shared/model/diagnostic.ts';
import { valueAs } from '#src/shared/model/json-shape.ts';
import { fieldOf } from '#src/shared/model/text-field.ts';

/**
 * A name narrowed to a hook event where it is one.
 */
const hookEventOf = valueAs(HookEventSchema);

/**
 * What the hook rules give: the problems found, the events with at least one hook that runs, and whether a hook sends
 * data to a remote URL.
 */
export interface HooksCheck {
  readonly diagnostics: readonly Diagnostic[];
  readonly events: readonly string[];
  readonly remote: boolean;
}

/**
 * One hook handler's problems, and whether it sends data to a URL.
 */
interface HandlerCheck {
  readonly diagnostics: readonly Diagnostic[];
  readonly remote: boolean;
}

/**
 * The checks of an event's handlers that run, and the event's own problems.
 */
interface EventCheck {
  readonly diagnostics: readonly Diagnostic[];
  readonly handlers: readonly HandlerCheck[];
}

/**
 * Where a hook entry is declared: the file and the path of the entry in it, for messages.
 */
interface HookScope {
  readonly at: string;
  readonly file: string;
}

/**
 * The string fields a handler type needs, none for a type that is unknown.
 */
const handlerFields = (type: string): readonly string[] => {
  return Option.getOrElse(HANDLER_FIELDS.lookup(type), Function.constant(Array.empty<string>()));
};

/**
 * The problems of a handler of a known type: each field the type needs must be a string.
 */
const handlerFieldDiagnostics = (scope: HookScope, type: string, handler: Schema.JsonObject): readonly Diagnostic[] => {
  return Array.flatMap(handlerFields(type), (field) => {
    return pipe(
      fieldOf(handler, field),
      Option.flatMap(stringOf),
      Option.match({
        onNone: () => {
          return [warning('hook_handler_field_missing', scope.file, `${scope.at}: a ${type} hook needs a string ${field}; entry ignored at runtime`)];
        },
        onSome: Array.empty<Diagnostic>,
      }),
    );
  });
};

/**
 * The check of a handler that Claude Code skips: its problem, and no remote use.
 */
const skipped = (diagnostic: Diagnostic): readonly HandlerCheck[] => {
  return [
    {
      diagnostics: [diagnostic],
      remote: false,
    },
  ];
};

/**
 * Checks one hook handler: its type must be known and its type's fields present, or Claude Code skips it.
 */
const checkHandler = (file: string, at: string, value: Schema.Json): readonly HandlerCheck[] => {
  const handler = objectOf(value);

  if (Option.isNone(handler)) {
    return skipped(warning('hook_handler_wrong_type', file, `${at}: must be an object; received ${typeName(value)}; entry ignored at runtime`));
  }

  const type = pipe(fieldOf(handler.value, 'type'), Option.flatMap(stringOf));

  if (Option.isNone(type) || !HANDLER_FIELDS.isKey(type.value)) {
    const shown = Option.getOrElse(type, Function.constant('missing'));

    return skipped(warning('hook_type_unknown', file, `${at}: unknown hook type ${shown}; entry ignored at runtime`));
  }

  return [
    {
      diagnostics: handlerFieldDiagnostics(
        {
          at,
          file,
        },
        type.value,
        handler.value,
      ),
      remote: type.value === 'http',
    },
  ];
};

/**
 * Checks the handlers a matcher's `hooks` lists: it must be an array of handlers.
 */
const checkHandlers = (file: string, at: string, matcher: Schema.JsonObject): EventCheck => {
  const hooks = pipe(fieldOf(matcher, 'hooks'), Option.flatMap(arrayOf));

  if (Option.isNone(hooks)) {
    return {
      diagnostics: [warning('hook_matcher_hooks_missing', file, `${at}: hooks must be an array of hook entries; entry ignored at runtime`)],
      handlers: [],
    };
  }

  const handlers = Array.flatMap(hooks.value, (handler, index) => {
    return checkHandler(file, `${at}.hooks.${index}`, handler);
  });

  return {
    diagnostics: Array.flatMap(handlers, (handler) => {
      return handler.diagnostics;
    }),
    handlers: Array.filter(handlers, (handler) => {
      return Array.isReadonlyArrayEmpty(handler.diagnostics);
    }),
  };
};

/**
 * Checks one matcher of an event: its `matcher` must be a string where present, and its `hooks` a list of handlers.
 */
const checkMatcher = (file: string, at: string, value: Schema.Json): EventCheck => {
  const matcher = objectOf(value);

  if (Option.isNone(matcher)) {
    return {
      diagnostics: [warning('hook_matcher_wrong_type', file, `${at}: must be an object; received ${typeName(value)}; entry ignored at runtime`)],
      handlers: [],
    };
  }

  const pattern = fieldOf(matcher.value, 'matcher');

  if (Option.isSome(pattern) && !Predicate.isString(pattern.value)) {
    return {
      diagnostics: [failure('hook_matcher_not_string', file, `${at}: matcher must be a string; received ${typeName(pattern.value)}`)],
      handlers: [],
    };
  }

  return checkHandlers(file, at, matcher.value);
};

/**
 * Checks the matchers of one event.
 */
const checkEvent = (file: string, event: string, value: Schema.Json): EventCheck => {
  const at = `hooks.${event}`;

  if (Option.isNone(hookEventOf(event))) {
    return {
      diagnostics: [warning('hook_event_unknown', file, `${at}: unknown hook event; entry ignored at runtime`)],
      handlers: [],
    };
  }

  const matchers = arrayOf(value);

  if (Option.isNone(matchers)) {
    return {
      diagnostics: [warning('hook_event_not_array', file, `${at}: must be an array of matchers; received ${typeName(value)}; entry ignored at runtime`)],
      handlers: [],
    };
  }

  const checks = Array.map(matchers.value, (matcher, index) => {
    return checkMatcher(file, `${at}.${index}`, matcher);
  });

  return {
    diagnostics: Array.flatMap(checks, (check) => {
      return check.diagnostics;
    }),
    handlers: Array.flatMap(checks, (check) => {
      return check.handlers;
    }),
  };
};

/**
 * The events of a source, and the problems of finding them.
 */
interface SourceEvents {
  readonly diagnostics: readonly Diagnostic[];
  readonly events: Schema.JsonObject;
}

/**
 * The events of a hooks file: it wraps them in `hooks` (beside or instead of `modules`).
 */
const fileEvents = (source: ConfigSource): SourceEvents => {
  const hooks = fieldOf(source.json, 'hooks');

  if (Option.isNone(hooks)) {
    const diagnostics = Option.isSome(fieldOf(source.json, 'modules')) ? [] : [failure('hooks_root_missing', source.file, 'a hooks file must have hooks (the hook matchers) or modules, or both')];

    return {
      diagnostics,
      events: {},
    };
  }

  return Option.match(objectOf(hooks.value), {
    onNone: () => {
      return {
        diagnostics: [failure('hooks_wrong_type', source.file, `hooks must be an object of events; received ${typeName(hooks.value)}`)],
        events: {},
      };
    },
    onSome: (events) => {
      return {
        diagnostics: [],
        events,
      };
    },
  });
};

/**
 * The events of a source: a hooks file wraps them in `hooks`, the manifest writes them inline as they are.
 */
const sourceEvents = (source: ConfigSource): SourceEvents => {
  if (source.origin !== 'inline') {
    return fileEvents(source);
  }

  return {
    diagnostics: [],
    events: source.json,
  };
};

/**
 * One event of a source with the checks of its matchers, and the source's own problems under no event.
 */
interface SourceCheck extends EventCheck {
  readonly event: Option.Option<string>;
}

/**
 * Checks every event of a source.
 */
const checkSource = (source: ConfigSource): readonly SourceCheck[] => {
  const events = sourceEvents(source);

  return [
    {
      diagnostics: events.diagnostics,
      event: Option.none<string>(),
      handlers: [],
    },
    ...Array.map(entriesOf(events.events), ([event, value]) => {
      return {
        ...checkEvent(source.file, event, value),
        event: Option.some(event),
      };
    }),
  ];
};

/**
 * The events with at least one hook that runs and no error.
 */
const eventsRun = (checks: readonly SourceCheck[]): readonly string[] => {
  return pipe(
    checks,
    Array.filter((check) => {
      return Array.isReadonlyArrayNonEmpty(check.handlers) && !Array.some(check.diagnostics, isFailure);
    }),
    Array.flatMap((check) => {
      return Option.toArray(check.event);
    }),
    Array.dedupe,
  );
};

/**
 * Checks every hook of a plugin: the default hooks file, the files the manifest's `hooks` names and the hooks it writes
 * inline. An entry Claude Code skips is a warning; one that keeps the file from loading is an error.
 */
export const checkHooks = (snapshot: PluginSnapshot, json: Schema.JsonObject): HooksCheck => {
  const read = configSources(snapshot, json, {
    code: 'hooks',
    field: 'hooks',
    file: 'hooks/hooks.json',
  });

  const checks = Array.flatMap(read.sources, checkSource);

  return {
    diagnostics: [
      ...read.diagnostics,
      ...Array.flatMap(checks, (check) => {
        return check.diagnostics;
      }),
    ],
    events: eventsRun(checks),
    remote: Array.some(
      Array.flatMap(checks, (check) => {
        return check.handlers;
      }),
      (handler) => {
        return handler.remote;
      },
    ),
  };
};
