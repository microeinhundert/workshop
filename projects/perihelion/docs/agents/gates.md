# Gates

`<Engine>` and `<Stage>` are the folders [`AGENTS.md`](../../AGENTS.md) names.

The gates of the stage (`fmt:check`) and of its command line (`packages/stage-cli`: `fmt:check`, `lint`, `typecheck` and [the test tasks](../../../../docs/conventions/tests.md#running-tests)) need no engine and run in CI. The stage has no `build` script, so that the root's `npm run build` never asks for the engine. CI has no engine, so the pull request gives the last lines of each check below as the proof that it passed, with the system it ran on and how long it ran, which every `unreal:*` command and `compare:reaches` print last on standard error (such as `unreal:lint ran for 13m 54s.`).

## What to run

For a change to `Source/`, `Shaders/` or `Config/` ([Work tracking](../../../../docs/agents/work-tracking.md)), with `<base>` the commit or branch your work started from:

- **A ticket's checks:**
  - `npm run unreal:build`;
  - `npm run unreal:lint -- --since <base>`;
  - `npm run unreal:global-shaders` where `Shaders/`, or C++ that registers a global shader or sets how it is compiled, changed;
  - `npm run unreal:generate -- --only <its steps>` where the Generator, or HLSL a material includes, changed;
  - `npm run unreal:test -- --filter Perihelion.<Spec> --filter Perihelion.<Spec>`, every affected Spec in this one command and never one command for each, after [the generate it needs](engine-runs.md#what-needs-a-generate);
  - `npm run -s comments -- --since <base>` and `npm run fmt:source:check`;
  - its pictures.
- **Many groups of Specs go in one run, never one after another.** Each `unreal:test -- --filter` starts the engine anew, about 25 s before its first test: thirty groups in a row took 20 to 35 minutes, the whole suite on its several engines 14m 27s.
  - **Where `--filter` takes several prefixes** (`unreal:test -- --help` says "repeatable"), give them all in one call.
  - **Where it takes one**, up to about five short groups take a call each. For more, or with `Perihelion.StageShow` (7m 40s) or `Perihelion.Opening` (4m 47s, most of it `OpeningVoice`) among them, run the whole `unreal:test` in their place.
- **The lint beside the tests.** `unreal:lint -- --since <base>` over a few units runs beside `unreal:test -- --filter`, within [the load a machine carries](../../../../docs/agents/environments.md#local-sessions). The whole lint and the whole `unreal:test` run one after the other: each takes as many processes as the machine's memory holds for it alone.
- **On which system.** One is enough for a change that says nothing of either. What is under `#if PLATFORM_…`, in a section of `Config/` for one system, or in `engine-platform.ts` is run on the system it is for, and a change to HLSL compiled on both before a pull request into `main`, since Metal and Vulkan refuse different things. Say in the pull request what was run on one alone.
- **While `unreal:test` runs, edit nothing in `Shaders/`**: the binary is built, but the engine reads the shaders from the checkout as it runs, so Specs fail that the change has nothing to do with.
- **The wide checks** run once each, after the review and beside CI, as [Work tracking](../../../../docs/agents/work-tracking.md#the-steps-of-a-tickets-session) says:
  - **For a pull request into a spec's branch**, of one ticket or a group: the whole `unreal:test`, beside the ticket's checks. Its lint stays `--since <base>`.
  - **The whole stage's checks**, for a pull request into `main`; for a spec its last ticket runs them: `unreal:build`, `unreal:global-shaders`, `unreal:generate -- --twice` where the Generator changed, `unreal:test`, the whole `unreal:lint`, and `compare:reaches` where a light, a mesh or the ray-traced scene changed.

## What the harness does

- **It lays out** each `.cpp`, `.h`, `.cs`, `.ush` and `.usf` you write below `Source/` and `Shaders/`, in the cases [Commands and permissions](../../../../docs/agents/commands-and-permissions.md) gives. Where `fmt:source` would refuse, the file stays as you wrote it and nothing says so: `npm run fmt:source:check` names the reason.
- **It checks at a session's stop** what changed in them since the session began: the layout, `shaders`, `comments --since`, and `unreal:lint --since` where the checkout holds a built stage. A change that reaches more than 100 translation units blocks the stop with the command to run by hand.
- **A subagent's end checks nothing**, so the ticket's checks stay its own to run.

## What each does not see

- **HLSL.** `shaders`, `fmt:source` and the Specs, which run it as C++, compile none: what HLSL alone refuses, such as a `?:` between two structs, passes them all.
  - `unreal:global-shaders` compiles the `.usf` files and what they include; the materials' HLSL and the `.ush` files they include are compiled by `unreal:generate -- --only <the steps that build them>`, and the vertex factory of the confetti (`ConfettiVertexFactory.ush`) by `--only Confetti`. A `.ush` file that both include passes both.
  - Neither sees an error in a function nothing calls: the engine takes unused code out before it compiles. Nor does `unreal:global-shaders` name a permutation that `ShouldCompilePermutation` leaves out.
- **Comments.** `comments --since` does not see a comment you removed from above a line you left alone.
- **The lint.** `--since` does not see a change outside `<Stage>`, such as another version of the engine or of clang-tidy: the whole lint does.

## The C++ lint

- **Build first.** `--since` reads what a unit includes from the dependency file the build wrote; a unit whose file is missing or stale is checked too, up to every one in a checkout that is not built.
- **After `--fix`**, run `npm run fmt:source`, then build: that proves a fixed header in the other units that include it. A lint interrupted in a fix may leave the generated headers stale, and one ended with `SIGKILL` says nothing of it: `npm run unreal:build` generates them again.
- **One file by hand.** After an `unreal:lint` has written its database, `<clang-tidy> -p <Stage>/Intermediate/Lint/Analysis --quiet <file>` checks one `.cpp` (on macOS `<Homebrew>/opt/llvm/bin/clang-tidy`, or below `opt/llvm@<major>` where that is installed). `Intermediate/Lint` itself is the build tool's database, whose precompiled header clang-tidy cannot read.
  - **A `clang-diagnostic-error`** means that it did not read the whole file, so the result is never clean. Where the error is a name of the engine's that is not declared, the file leans on the precompiled header, which this database leaves out: give it the include.
  - **After an edit to a header**, run `npm run unreal:build` before it. The generated header names the lines `GENERATED_BODY`, `UENUM` and their like are on, so once those have moved, clang-tidy reports errors that are none (`a type specifier is required for all declarations`, `unknown type name 'FID_…'`).
  - **Its findings are not the lint's.** It also reports what the engine's and the reflection tool's macros expand to: a finding whose first note is `expanded from macro '…'` of a file outside `Source/` is not yours.
- **What is missing on the machine** (Homebrew's LLVM or Xcode's Metal toolchain on macOS, clang-tidy, ffmpeg or the engine on Linux) is the owner's to install: [a step that gets an issue](../../../../docs/agents/commands-and-permissions.md#what-is-refused).
