import { allPipelines, type Command, commandWords, type Invocation, type Pipeline, type Script, type Span, wordScripts } from '@microeinhundert/harness-kit-shell-syntax';
import { Array, Boolean, Function, Option, Predicate, Result } from 'effect';

/**
 * Every command of the given scripts, at any depth: those of groups, branches, loops, function bodies and substitutions.
 */
export const lineCommands = (scripts: readonly Script[]) => {
  return Array.flatMap(scripts, (script) => {
    return Array.flatMap(allPipelines(script), ({ commands }) => {
      return commands;
    });
  });
};

/**
 * Whether two spans are the same.
 */
const sameSpan = (left: Span, right: Span) => {
  return left.start === right.start && left.end === right.end;
};

/**
 * Whether a span lies inside another.
 */
const within = (inner: Span, outer: Span) => {
  return outer.start <= inner.start && inner.end <= outer.end;
};

/**
 * Whether a span lies inside one of the others.
 */
const withinAny = (inner: Span, outers: readonly Span[]) => {
  return Array.some(outers, (outer) => {
    return within(inner, outer);
  });
};

/**
 * Whether a span holds one of the others.
 */
const holds = (outer: Span, inners: readonly Span[]) => {
  return Array.some(inners, (inner) => {
    return within(inner, outer);
  });
};

/**
 * Where commands may feed an interpreter that reads its code from its input: the `regions` of the text they lie in, and the
 * spans of the `pipelines` that hold one.
 */
export interface FeedingPlaces {
  readonly pipelines: readonly Span[];
  readonly regions: readonly Span[];
}

/**
 * The spans of the bodies of the functions a line defines, whose commands run wherever the line calls the function.
 */
const functionSpans = (commands: readonly Command[]) => {
  return Array.filterMap(commands, (command) => {
    if (!Predicate.isTagged(command, 'FunctionDefinition')) {
      return Result.failVoid;
    }

    return Result.succeed(command.span);
  });
};

/**
 * The spans of the scripts of the substitutions of a line's commands (`$(…)`, a backtick, `<(…)`).
 */
const substitutionSpans = (commands: readonly Command[]) => {
  return Array.flatMap(commands, (command) => {
    return Array.map(Array.flatMap(commandWords(command), wordScripts), ({ span }) => {
      return span;
    });
  });
};

/**
 * The spans of the stages of a pipeline that may feed an interpreter of it (`readers` are the segments of the commands
 * that run one): all of them when an interpreter is a simple command of the pipeline, which the walk gives the segment of
 * the whole pipeline, else those before the last stage that holds one.
 */
const stageSpans = ({ commands: stages, span: pipeline }: Pipeline, readers: readonly Span[]) => {
  const spans = Array.map(stages, ({ span }) => {
    return span;
  });

  if (
    Array.some(readers, (reader) => {
      return sameSpan(reader, pipeline);
    })
  ) {
    return spans;
  }

  return Option.match(
    Array.findLastIndex(spans, (span) => {
      return holds(span, readers);
    }),
    {
      onNone: Function.constant([]),
      onSome: (index) => {
        return Array.take(spans, index);
      },
    },
  );
};

/**
 * Where in the text of the top-level script a command may feed an interpreter that reads its code from its input, though
 * the tree does not say it does: the stages before a stage that holds such an interpreter (`readers` are the segments of
 * the commands that run one), at any depth (`{ cat x.py; } | (python3)`), the substitutions of the line (`python3 <<<
 * "$(cat x.py)"`, `< <(cat x.py)`, `X=$(cat x.py)`) and the bodies of the functions it defines.
 */
export const feedingPlaces = (script: Script, readers: readonly Span[]): FeedingPlaces => {
  const commands = lineCommands([script]);
  const pipelines = allPipelines(script);

  return {
    pipelines: Array.filterMap(pipelines, ({ span }) => {
      if (!holds(span, readers)) {
        return Result.failVoid;
      }

      return Result.succeed(span);
    }),
    regions: [
      ...functionSpans(commands),
      ...substitutionSpans(commands),
      ...Array.flatMap(pipelines, (pipeline) => {
        return stageSpans(pipeline, readers);
      }),
    ],
  };
};

/**
 * Whether a command of the walk runs in a script a wrapper derives from text (`sh -c`, `eval`, a heredoc into a shell),
 * whose place in the line the walk does not keep.
 */
const isDerived = ({ wrappers }: Invocation) => {
  return Array.some(wrappers, ({ runs }) => {
    return runs !== 'command';
  });
};

/**
 * Whether a command of the walk may feed an interpreter that reads its code from its input: it is derived from text, it
 * lies in a place that may (`feedingPlaces`), or it is a stage of a pipeline that holds such an interpreter, which the
 * walk gives the segment of the whole pipeline when the stage is a simple command beside a compound one.
 */
export const mayFeed = ({ pipelines, regions }: FeedingPlaces, invocation: Invocation) => {
  return Boolean.some([
    isDerived(invocation),
    withinAny(invocation.segment, regions),
    Array.some(pipelines, (pipeline) => {
      return sameSpan(invocation.segment, pipeline);
    }),
  ]);
};
