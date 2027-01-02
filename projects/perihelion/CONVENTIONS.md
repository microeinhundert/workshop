# Perihelion conventions

The conventions of the stage's C++, C# and HLSL. They carry the repository's [code conventions](../../docs/conventions.md) over to Unreal Engine, which forces some of its own; where the two differ, this file and its references say which wins and why. The TypeScript of the stage's command line follows the repository's conventions unchanged.

## What always holds

- **Whole words.** A name is unabbreviated and names the concept (`CentimetresPerMetre`, `ShaderDirectory`, never `CmPerM` or `Dir`), as everywhere in the repository; the engine's own abbreviations (`FVector`, `UE_LOG`) stay as the engine spells them.
- **PascalCase for every name**, types, functions, variables and constants alike, where the repository uses camelCase and `SCREAMING_SNAKE_CASE`: Unreal's code, its reflection and the editor's property panels are PascalCase, and a mix would break the editor's display names. Macros keep `SCREAMING_SNAKE_CASE`.
- **The engine's type prefixes**, which the reflection tool (UHT) requires: `A` for an actor, `U` for any other `UObject`, `F` for a struct or plain class, `E` for an enum, `I` for an interface and `T` for a template; and, as Epic's coding standard asks, `S` for a Slate widget.
- **Booleans start with `b`, then `Is`, `Has` or `Should`** (`bIsDimmed`, `bShouldFollowBeat`): Unreal's `b` keeps the editor's checkbox names, and the repository's verb keeps the meaning.
- **The project's name on every reflected type** (`APerihelionStage`, `UPerihelionGenerateCommandlet`): UHT allows no namespace on a `UCLASS`, `USTRUCT` or `UENUM`, and their names are global across every module and plugin. Everything else sits in `namespace Perihelion` (`Perihelion::StageSpace`), with no prefix.
- **Names say what a thing is**, in the design's words: a fixture's level is `Dimmer`, never `Power`. No name says where a number or a shape came from.
- **`const` wherever nothing changes**: parameters taken by `const&` unless copied, locals `const` unless reassigned, member functions `const` unless they write. It is the repository's immutability rule in the form C++ checks.

## Read before you write

What nearly every change needs is below. Three topics have a file of their own, in [`docs/conventions/`](docs/conventions/); read it before the change it covers.

- **A mesh, a material, a light, an effect, a measurement or anything the Generator writes**: [Building with the engine](docs/conventions/building.md), which also holds the test for HLSL and the desk's words.
- **A shader, or HLSL in a string of the C++**: [HLSL](docs/conventions/hlsl.md).
- **A finding of clang-tidy, a `NOLINT`, or a change to `.clang-tidy`**: [The lint](docs/conventions/lint.md).

## Where code goes

- **Runtime module `Perihelion`** (`Source/Perihelion/`): what the game needs, the stage actor and its components, the space conversion and the shader folder's mapping. A header that another module includes goes in `Public/`, everything else in `Private/`.
- **Editor module `PerihelionEditor`** (`Source/PerihelionEditor/`): what only the editor runs, the Generator above all. It depends on the runtime module, never the other way round, so a game build carries no editor code.
- **One type per file**, the file named after the type without its prefix (`PerihelionGenerateCommandlet.h` for `UPerihelionGenerateCommandlet`, `StageSpace.h` for `Perihelion::StageSpace`), as the repository keeps one concern per module.
- **Shaders** in `Shaders/`: what passes the test for HLSL ([Building with the engine](docs/conventions/building.md#the-engines-system-for-each-job)), a file for each thing it computes, written as [HLSL](docs/conventions/hlsl.md) says and included by materials as `/Project/Perihelion/<File>.ush`, the virtual folder the runtime module maps at startup. Numbers the C++ reads as well stand in a `…Layout.ush`, so the two cannot drift apart.

  An expression of a few lines that one material alone uses stays in the C++ that builds the material, as a raw string.

## C++

### Types and ownership

- **No raw `new` or `delete`.** A `UObject` comes from `NewObject` or `CreateDefaultSubobject` and lives under the garbage collector; anything else is a value, a `TUniquePtr` or a `TSharedPtr`. Ownership is then visible in the type.
- **`TObjectPtr` for every `UObject` member**, always as a `UPROPERTY`, so the garbage collector sees the reference and the editor can resolve it lazily; a raw `UObject*` member is a dangling pointer waiting for a collection.
- **Keep the asset, never its instance alone.** A `UMaterialParameterCollectionInstance` holds its collection only weakly, so an instance kept without the collection stops the game at the first write after a garbage collection, a minute into a run: hold the `UMaterialParameterCollection` in the `UPROPERTY` and ask the world for its instance at each write (`UWorld::GetParameterCollectionInstance`).
- **Engine containers and strings** (`TArray`, `TMap`, `FString`, `FName`, `FText`) over the standard library's, since reflection and Remote Control only understand those.

### Includes

- **Include what you use**, in this order with a blank line between groups: the file's own header first (it proves the header stands alone), then the engine's, then the project's, each sorted, with the `.generated.h` last in a header (UHT requires it). The lint sees a missing one only where the precompiled header brought it, as a `clang-diagnostic-error`; UnrealBuildTool's `-Mode=IWYU` finds the rest.
- **`CoreMinimal.h` only in a public header** that needs its basic types; a `.cpp` includes the exact headers it uses, which keeps builds fast under the engine's include-order version (`Unreal5_9`).

### Failures and logs

- **A failure the caller can meet is a return value**: a `bool` with an out parameter, a `TOptional`, or a `TValueOrError` carrying what went wrong, never a silently empty result. `check` and `ensure` are for broken invariants only, the C++ form of a defect.
- **A commandlet returns its exit code**, 0 once everything it writes is saved and 1 otherwise, so `npm run unreal:generate` fails when the Generator does (`UseCommandletResultAsExitCode`).
- **A log category per concern**, `LogPerihelion<Concern>` (`LogPerihelionGenerate`), so a log can be filtered to it.
- **Logs are structured** with `UE_LOGFMT` and named fields (`UE_LOGFMT(LogPerihelionGenerate, Display, "Saved {Package}", PackageName)`), so the engine's log digest and an agent read them as data.

## Comments

The comments of the C++, C# and HLSL follow the repository's [Comments and citations](../../docs/conventions.md#comments-and-citations): what a comment says, a member documented on the member (of a class, struct, enum or specification) and a section cited by its anchor. Below is what the languages add. `npm run comments -- --since <commit>` holds the lines changed since a commit to what a tool can see of them:

- **A doc comment on every declaration**, in headers, `.cpp` files, shaders and build files alike: every type, function, method, member, constant, enumerator, alias and macro, a private or file-local one, an argument of a Slate widget (`SLATE_ATTRIBUTE`, `SLATE_EVENT`), a specification with its helpers and a lambda held in a named variable included. It stands right above the declaration, above its `UPROPERTY`, `UCLASS` or `template` line where it has one, and the editor shows it as the tooltip.
  - **What carries none**: a definition of what a header declares (`FDesk::Advance`, a function of a named namespace in a `.cpp`), a type declared ahead and a friend, since their declaration does. The check asks for one at the definition of an `extern "C"` function all the same.
- **Always the block form**, with each comment line within 120 columns, a tab of its indentation counted as four, and no paragraph that ends in a stray line (`npm run comments -- --fix` balances them):

  ```cpp
  /**
   * The LED wall, 26 by 17 m.
   */
  ```

- **A document's path is written in one piece**, from the repository's root, with the section's anchor (`projects/perihelion/docs/conventions/hlsl.md#names-constants-and-parameters`) or without one for the whole document.

### What a reader holds

No tool can judge what a comment says, so a reader holds these:

- **The design's words.** A doc comment says what the thing is or does as the design sheet would (`the LED wall, 26 by 17 m`), and does not repeat its name; where a measurement comes from is written once, in the design sheet.
- **An inline `//` comment gives a reason the code cannot show**: a trap in the engine, a measured figure's source. The tool finds the plain cases of any other (a label such as `// The booth set.`, a comment that only spells the names of the line below, a comment that heads a group of declarations); one that tells in its own words what the next lines do also goes, and a function that needs one to say what it does needs a better name.
- **History in plain words.** `now`, `new`, `was` and `no longer` also tell of the show as it is (the new prism swings in, a file a run no longer writes), so the tool leaves them; a comment that means the code by them is rewritten.
- **A comment shared by several declarations**, which documents the first alone: each of the others gets its own.

## Reflection and Remote Control

- **The stage's API is `APerihelionStage`'s functions.** Remote Control reaches only that class (ADR 0037), so every operation the Director may call is a public `UFUNCTION(BlueprintCallable)` on it, taking one `USTRUCT` per command and sending a whole frame's values in one call; the struct speaks the desk's words, in the stage plan's metres and degrees.
- **A property the Director reads** is a `UPROPERTY(BlueprintReadOnly)` with a `Category`, and one it writes gets a setter named `Set<Property>`, the name Remote Control finds in a packaged game. Nothing is `BlueprintReadWrite` without a reason in its comment.
- **Reflection only where something reads it** (the editor, Remote Control, the garbage collector): a type no one reflects is a plain C++ type in `namespace Perihelion`.

## Tests

- **Automation Specs** (`BEGIN_DEFINE_SPEC`) in `Private/Tests/` of the module they test, one per type, named `<Type>Spec.cpp`, with the test path `Perihelion.<Type>`. `npm run unreal:test` runs every test below `Perihelion`, shared out among several engines at once: a Spec writes only under a path of its own, and one that listens takes its port from `TestPart::Number()`. A Spec of many long tests that share no file goes into the list of `Tests/TestPart.cpp`, whose tests are dealt to the engines one by one, so that the parts end together.
- **Names and cases** are the repository's ([The shape of a case](../../docs/conventions/tests.md#the-shape-of-a-case)): behaviour in the third-person present tense (`"keeps a direction's length"`).
- **Design facts**: a Spec checks the stage against the design sheet's numbers (the LED wall at 16.9 m upstage, 384 fixtures), not against numbers recomputed by the code under test, with a tolerance a viewer could see: millimetres, a tenth of a degree, 1/255 of a colour. No Spec holds a mesh to a vertex count, an index order or its bits.

## Layout

- **clang-format decides it.** `npm run fmt` lays out the C++, the C# and the shaders with the pinned WebAssembly clang-format and the workspace's [`.clang-format`](apps/stage/.clang-format), never a system one. No one formats by hand against it.
- **The engine's layout, the repository's width**: tabs, each brace on its own line (Allman), namespaces indented, as in the engine headers the code sits among; lines up to 260 columns, the repository's width, so a call stays on one line.
- **A lambda opens on the line of the call it is passed to** (`It(TEXT("…"), [this]() {`) and its body is indented one step from that line, so a Spec's `Describe` and `It` read as a nested outline rather than a staircase.
- **HLSL is laid out as the C++ is**: clang-format has no language for it and reads it as C++, which holds for all the stage writes. It would only join an attribute (`[numthreads(8, 8, 1)]`) to the function below it and sort the includes of shaders, whose order the compiler reads, so `fmt:source` keeps both as they are, those includes in the C++ too; and it compares a shader token by token before and after, writing nothing where more than white space differs. A table keeps a row to a line by a comma after its last one, as in the C++. The HLSL of a raw string in the C++ is laid out the same way where the string says what it holds, `R"hlsl(…)hlsl"`.
