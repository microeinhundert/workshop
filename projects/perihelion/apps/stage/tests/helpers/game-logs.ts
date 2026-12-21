import { Array, Effect, Schema } from 'effect';

/**
 * The View a capture's run holds where the test names none.
 */
const FLOOR = 'Floor';

/**
 * The command line of a run of the game that captures the View under the name, as the engine logs it and its result
 * file repeats it: the switches after the project, with those agent mode adds.
 */
const commandLineOf = (capture: string, view: string) => {
  return `-notraceserver -culture=en -game -windowed -PerihelionView=${view} -AgentMode -AgentCapture=${capture} -AgentCaptureFrames=30 -AgentCaptureExit -unattended -nosplash`;
};

/**
 * A run of the game as its log shows it: the capture it names, the View it holds (the floor's where none is given),
 * the seed it drew and what it logged after.
 */
interface LoggedRun {
  readonly capture: string;
  readonly lines: readonly string[];
  readonly seed: number;
  readonly view?: string;
}

/**
 * The log a run of the game writes, as the engine writes it: its command line early, its seed once the engine is up.
 */
export const logOf = ({ capture, lines, seed, view = FLOOR }: LoggedRun) => {
  return Array.join(
    [
      'Log file open, 12/21/26 10:14:02',
      `LogInit: Command Line: ${commandLineOf(capture, view)}`,
      `[2026.12.21-09.14.04:779][  0]LogRun: Display: UE_RUN SEED ${seed} t=8834`,
      ...lines,
      '[2026.12.21-09.14.31:540][412]LogAgentCapture: Display: Wrote the capture',
    ],
    '\n',
  );
};

/**
 * Encodes a JSON value as the text of a file.
 */
const encodeJson = Schema.encodeEffect(Schema.fromJsonString(Schema.Json));

/**
 * The result file of the run of the capture `front` of the floor's View that drew the seed 7, clean, as the engine
 * writes it for a run of the game: with its command line and its markers.
 */
export const OWN_RESULT_TEXT = encodeJson({
  command_line: commandLineOf('front', FLOOR),
  exe: 'UnrealEditor',
  log: {
    errors: 0,
    errors_by_category: {},
    first_errors: [],
    warnings: 0,
    warnings_by_category: {},
  },
  markers: [
    {
      kind: 'SEED',
      rest: '7',
      t_ms: 8834,
    },
    {
      kind: 'DONE',
      rest: '0',
      t_ms: 31_540,
    },
  ],
  pid: 1,
  reason: 'ok',
}).pipe(Effect.orDie);
