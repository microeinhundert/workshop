# Perihelion conventions

The conventions of the stage's C++, C# and HLSL. They carry the repository's [code conventions](../../docs/conventions.md) over to Unreal Engine, which forces some of its own; where the two differ, this file says which wins and why. The TypeScript of the workspace's command line follows the repository's conventions unchanged.

## Naming

- **Whole words.** A name is unabbreviated and names the concept (`CentimetresPerMetre`, `ShaderDirectory`, never `CmPerM` or `Dir`), as everywhere in the repository; the engine's own abbreviations (`FVector`, `UE_LOG`) stay as the engine spells them.
- **PascalCase for every name**, types, functions, variables and constants alike, where the repository uses camelCase and `SCREAMING_SNAKE_CASE`: Unreal's code, its reflection and the editor's property panels are PascalCase, and a mix would break the editor's display names. Macros keep `SCREAMING_SNAKE_CASE`.
- **The engine's type prefixes**, which the reflection tool (UHT) requires: `A` for an actor, `U` for any other `UObject`, `F` for a struct or plain class, `E` for an enum, `I` for an interface and `T` for a template.
- **Booleans start with `b`, then `Is`, `Has` or `Should`** (`bIsDimmed`, `bShouldFollowBeat`): Unreal's `b` keeps the editor's checkbox names, and the repository's verb keeps the meaning.
- **The project's name on every reflected type** (`APerihelionStage`, `UPerihelionGenerateCommandlet`): UHT allows no namespace on a `UCLASS`, `USTRUCT` or `UENUM`, and their names are global across every module and plugin. Everything else sits in `namespace Perihelion` (`Perihelion::StageSpace`), with no prefix.
- **A log category per concern**, `LogPerihelion<Concern>` (`LogPerihelionGenerate`), so a log can be filtered to it.

## Layout

- **clang-format decides it.** `npm run fmt` lays out every `.cpp`, `.h` and `.cs` below `Source/` with the workspace's [`.clang-format`](apps/stage/.clang-format) and `npm run fmt:check` fails on a file it would change, as oxfmt does for the TypeScript. No one formats by hand against it.
- **The engine's layout, the repository's width**: tabs, each brace on its own line (Allman), namespaces indented, as in the engine headers the code sits among; lines up to 260 columns, the repository's width, so a call stays on one line.
- **A lambda opens on the line of the call it is passed to** (`It(TEXT("…"), [this]() {`) and its body is indented one step from that line, so a Spec's `Describe` and `It` read as a nested outline rather than a staircase.
- **HLSL is laid out by hand**, since clang-format does not parse it (`.ush`, `.usf`): the same tabs, braces and width as the C++, one function per concern, and the file named in PascalCase after what it computes (`StageBeam.ush`).

## Where code goes

- **Runtime module `Perihelion`** (`Source/Perihelion/`): what the game needs, the stage actor and its components, the space conversion and the shader folder's mapping. A header that another module includes goes in `Public/`, everything else in `Private/`.
- **Editor module `PerihelionEditor`** (`Source/PerihelionEditor/`): what only the editor runs, the Generator above all. It depends on the runtime module, never the other way round, so a game build carries no editor code.
- **One type per file**, the file named after the type without its prefix (`PerihelionGenerateCommandlet.h` for `UPerihelionGenerateCommandlet`, `StageSpace.h` for `Perihelion::StageSpace`), as the repository keeps one concern per module.
- **Shaders** in `Shaders/`, included by materials as `/Project/Perihelion/<File>.ush`, the virtual folder the runtime module maps at startup.
- **Values of the original** stay in its units and axes and pass through `Perihelion::StageSpace` (ADR 0035).

## Types and ownership

- **`const` wherever nothing changes**: parameters taken by `const&` unless copied, locals `const` unless reassigned, member functions `const` unless they write. It is the repository's immutability rule in the form C++ checks.
- **No raw `new` or `delete`.** A `UObject` comes from `NewObject` or `CreateDefaultSubobject` and lives under the garbage collector; anything else is a value, a `TUniquePtr` or a `TSharedPtr`. Ownership is then visible in the type.
- **`TObjectPtr` for every `UObject` member**, always as a `UPROPERTY`, so the garbage collector sees the reference and the editor can resolve it lazily; a raw `UObject*` member is a dangling pointer waiting for a collection.
- **Engine containers and strings** (`TArray`, `TMap`, `FString`, `FName`, `FText`) over the standard library's, since reflection and Remote Control only understand those.

## Includes

- **Include what you use**, in this order with a blank line between groups: the file's own header first (it proves the header stands alone), then the engine's, then the project's, each sorted, with the `.generated.h` last in a header (UHT requires it).
- **`CoreMinimal.h` only in a public header** that needs its basic types; a `.cpp` includes the exact headers it uses, which keeps builds fast under the engine's include-order version (`Unreal5_9`).

## Reflection and Remote Control

- **The stage's API is `APerihelionStage`'s functions.** Remote Control reaches only that class (ADR 0037), so every operation the browser may call is a public `UFUNCTION(BlueprintCallable)` on it, taking one `USTRUCT` per command and sending a whole frame's values in one call.
- **A property the browser reads** is a `UPROPERTY(BlueprintReadOnly)` with a `Category`, and one it writes gets a setter named `Set<Property>`, the name Remote Control finds in a packaged game. Nothing is `BlueprintReadWrite` without a reason in its comment.
- **Reflection only where something reads it** (the editor, Remote Control, the garbage collector): a type no one reflects is a plain C++ type in `namespace Perihelion`.

## Comments

- **A doc comment on every type, function and constant of a header**, `/** … */` on the line before it, saying what it is or does, as the repository's JSDoc does; the editor shows it as the tooltip.
- **An inline comment only for a reason** that the code cannot show: the source of a number, a trap in the engine. A function that needs a comment to say what it does needs a better name.
- **A section is cited as a path with its anchor** (`projects/perihelion/CONVENTIONS.md#layout`), as in the rest of the repository.

## Failures and logs

- **A failure the caller can meet is a return value**: a `bool` with an out parameter, a `TOptional`, or a `TValueOrError` carrying what went wrong, never a silently empty result. `check` and `ensure` are for broken invariants only, the C++ form of a defect.
- **A commandlet returns its exit code**, 0 once everything it writes is saved and 1 otherwise, so `npm run unreal:generate` fails when the Generator does (`UseCommandletResultAsExitCode`).
- **Logs are structured** with `UE_LOGFMT` and named fields (`UE_LOGFMT(LogPerihelionGenerate, Display, "Saved {Package}", PackageName)`), so the engine's log digest and an agent read them as data.

## Assets

- **No Blueprints and no hand-edited assets.** Everything under `Content/` is written by the Generator from C++ (ADR 0034), so a change is a reviewable diff and a fresh checkout rebuilds the same stage. A Blueprint subclass, a material graph drawn in the editor or a level saved by hand is a review finding.
- **The Generator is reproducible**: the same source writes the same assets, with stable GUIDs, so regenerating is never a change.

## Tests

- **Automation Specs** (`BEGIN_DEFINE_SPEC`) in `Private/Tests/` of the module they test, one per type, named `<Type>Spec.cpp`, with the test path `Perihelion.<Type>`. `npm run unreal:test` runs every test below `Perihelion`.
- **Names state behaviour** in the third-person present tense (`"keeps a direction's length"`), as the repository's tests do, and each case reads arrange, act, assert.
- **Values from the original**: a Spec checks the stage against the original's numbers (the LED wall at 16.9 m upstage), not against numbers recomputed by the code under test.
