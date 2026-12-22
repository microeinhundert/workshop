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
- **HLSL is laid out by hand**, since clang-format does not parse it (`.ush`, `.usf`): the same tabs, braces and width as the C++, one function per concern, and the file named in PascalCase after what it computes (`StageLed.ush`).

## Where code goes

- **Runtime module `Perihelion`** (`Source/Perihelion/`): what the game needs, the stage actor and its components, the space conversion and the shader folder's mapping. A header that another module includes goes in `Public/`, everything else in `Private/`.
- **Editor module `PerihelionEditor`** (`Source/PerihelionEditor/`): what only the editor runs, the Generator above all. It depends on the runtime module, never the other way round, so a game build carries no editor code.
- **One type per file**, the file named after the type without its prefix (`PerihelionGenerateCommandlet.h` for `UPerihelionGenerateCommandlet`, `StageSpace.h` for `Perihelion::StageSpace`), as the repository keeps one concern per module.
- **Shaders** in `Shaders/`, the generative screen content only ([Building with the engine](#building-with-the-engine)), included by materials as `/Project/Perihelion/<File>.ush`, the virtual folder the runtime module maps at startup.
- **Design measurements** are written in the stage plan's frame (metres; across the stage, up, toward the audience), as the design sheet of [`docs/rebuild-plan.md`](docs/rebuild-plan.md) gives them, and pass through `Perihelion::StageSpace` once (ADR 0035); angles are degrees.

## Building with the engine

The stage is rebuilt with the engine's own system for each job (ADR 0038); the design reference says what a thing is, never how the code computes it.

- **Names say what a thing is.** No name begins with or contains `Three`, `Original` or `Port`, and nothing is named after a function, variable or uniform of the design reference: a fixture's level is `Dimmer`, not the reference's `power`.
- **Geometry Script first.** A mesh is built from its design dimensions with the Geometry Script library on a `UDynamicMesh` (`UGeometryScriptLibrary_MeshPrimitiveFunctions` and its siblings), then GeometryCore's operators where the library lacks something, and saved through `MeshAssetWriter`; hand-written vertex and index arrays are a review finding.
- **Material graphs first.** A surface is a material expression graph or a material function built in code, with an instance per finish and a texture baked by the Generator where a pattern is a texture. Custom HLSL is only for what a graph cannot say, the generative content of a screen; a material never computes its own lighting.
- **The engine's types and systems.** Vectors, rotations and colours are `FVector`, `FRotator`, `FQuat` and `FLinearColor`, maths is `FMath`; light is a light component, haze and particles are fog and Niagara, a lens is a cine camera's.
- **Fixed seeds.** Variety comes from an `FRandomStream` with a fixed seed, so every run builds and plays the same; no sequence of the design reference is reproduced.
- **The show in a desk's words.** A fixture has pan and tilt (degrees), dimmer (0 to 1), colour (linear), zoom (beam angle, degrees) and strobe; a rail and a flown batten have a height and a roll; a laser bank has a pattern.

## Types and ownership

- **`const` wherever nothing changes**: parameters taken by `const&` unless copied, locals `const` unless reassigned, member functions `const` unless they write. It is the repository's immutability rule in the form C++ checks.
- **No raw `new` or `delete`.** A `UObject` comes from `NewObject` or `CreateDefaultSubobject` and lives under the garbage collector; anything else is a value, a `TUniquePtr` or a `TSharedPtr`. Ownership is then visible in the type.
- **`TObjectPtr` for every `UObject` member**, always as a `UPROPERTY`, so the garbage collector sees the reference and the editor can resolve it lazily; a raw `UObject*` member is a dangling pointer waiting for a collection.
- **Keep the asset, never its instance alone.** A `UMaterialParameterCollectionInstance` holds its collection only weakly, so an instance kept without the collection stops the game at the first write after a garbage collection, a minute into a run: hold the `UMaterialParameterCollection` in the `UPROPERTY` and ask the world for its instance at each write (`UWorld::GetParameterCollectionInstance`).
- **Engine containers and strings** (`TArray`, `TMap`, `FString`, `FName`, `FText`) over the standard library's, since reflection and Remote Control only understand those.

## Includes

- **Include what you use**, in this order with a blank line between groups: the file's own header first (it proves the header stands alone), then the engine's, then the project's, each sorted, with the `.generated.h` last in a header (UHT requires it).
- **`CoreMinimal.h` only in a public header** that needs its basic types; a `.cpp` includes the exact headers it uses, which keeps builds fast under the engine's include-order version (`Unreal5_9`).

## Reflection and Remote Control

- **The stage's API is `APerihelionStage`'s functions.** Remote Control reaches only that class (ADR 0037), so every operation the browser may call is a public `UFUNCTION(BlueprintCallable)` on it, taking one `USTRUCT` per command and sending a whole frame's values in one call; the struct speaks the desk's words, in the stage plan's metres and degrees.
- **A property the browser reads** is a `UPROPERTY(BlueprintReadOnly)` with a `Category`, and one it writes gets a setter named `Set<Property>`, the name Remote Control finds in a packaged game. Nothing is `BlueprintReadWrite` without a reason in its comment.
- **Reflection only where something reads it** (the editor, Remote Control, the garbage collector): a type no one reflects is a plain C++ type in `namespace Perihelion`.

## Comments

The comments of the C++, C# and HLSL follow the rules of the repository's TypeScript. `npm run comments -- --since <commit>` holds the lines changed since a commit to what a tool can see of them, `npm run comments -- <files>` whole files, `--fix` lays the comments of C++ and HLSL out (those of C# are written by hand), and [The lint](#the-lint) names the rule each finding carries:

- **A doc comment on every declaration**, in headers, `.cpp` files, shaders and build files alike: every type, function, method, member, constant, enumerator, alias and macro, a private or file-local one, a specification with its helpers and a lambda held in a named variable included. It stands right above the declaration, above its `UPROPERTY`, `UCLASS` or `template` line where it has one, and the editor shows it as the tooltip. A definition of what a header declares (`FDesk::Advance`, a function of a named namespace in a `.cpp`), a type declared ahead and a friend carry none, since their declaration does.
- **Always the block form**, with each comment line within 120 columns, a tab of its indentation counted as four:

  ```cpp
  /**
   * The LED wall, 26 by 17 m.
   */
  ```

- **A member is documented on the member**: the comment of a class, struct, enum or specification says what the type is as a whole and names none of its own members in backticks.
- **A comment says what the thing is now**, never what it was or is yet to be, and is not labelled with an issue's number.
- **A section is cited as a path with its anchor** (`projects/perihelion/CONVENTIONS.md#layout`), the path from the repository's root and in one piece; a document cited as a whole is written the same way, without an anchor.

No tool can judge what a comment says, so a reader holds these:

- **The design's words.** A doc comment says what the thing is or does as the design sheet would (`the LED wall, 26 by 17 m`), and does not repeat its name; where a measurement comes from is written once, in the design sheet.
- **An inline `//` comment gives a reason the code cannot show**: a trap in the engine, a measured figure's source. The tool finds the plain cases of any other (a label such as `// The booth set.`, a comment that only spells the names of the line below, a comment that heads a group of declarations); one that tells in its own words what the next lines do also goes, and a function that needs one to say what it does needs a better name.
- **History in plain words.** `now`, `new`, `was` and `no longer` also tell of the show as it is (the new prism swings in, a file a run no longer writes), so the tool leaves them; a comment that means the code by them is rewritten, and an issue's number stands only behind a reason that comes from it.
- **A comment shared by several declarations**, which documents the first alone: each of the others gets its own.

## Failures and logs

- **A failure the caller can meet is a return value**: a `bool` with an out parameter, a `TOptional`, or a `TValueOrError` carrying what went wrong, never a silently empty result. `check` and `ensure` are for broken invariants only, the C++ form of a defect.
- **A commandlet returns its exit code**, 0 once everything it writes is saved and 1 otherwise, so `npm run unreal:generate` fails when the Generator does (`UseCommandletResultAsExitCode`).
- **Logs are structured** with `UE_LOGFMT` and named fields (`UE_LOGFMT(LogPerihelionGenerate, Display, "Saved {Package}", PackageName)`), so the engine's log digest and an agent read them as data.

## Assets

- **No Blueprints and no hand-edited assets.** Everything under `Content/` is written by the Generator from C++ (ADR 0034), so a change is a reviewable diff and a fresh checkout rebuilds the same stage. A Blueprint subclass, a material graph drawn in the editor or a level saved by hand is a review finding.
- **The Generator is reproducible**: the same source writes the same assets, with stable GUIDs, so regenerating is never a change.

## Tests

- **Automation Specs** (`BEGIN_DEFINE_SPEC`) in `Private/Tests/` of the module they test, one per type, named `<Type>Spec.cpp`, with the test path `Perihelion.<Type>`. `npm run unreal:test` runs every test below `Perihelion`.
- **Names state behaviour** in the third-person present tense (`"keeps a direction's length"`), as the repository's tests do, with no issue's number in it, and each case reads arrange, act, assert.
- **Design facts**: a Spec checks the stage against the design sheet's numbers (the LED wall at 16.9 m upstage, 384 fixtures), not against numbers recomputed by the code under test, with a tolerance a viewer could see: millimetres, a tenth of a degree, 1/255 of a colour. No Spec compares vertex counts, index order or bits with the design reference's output.

## The lint

- **The gate decides what it can check.** `npm run unreal:lint` holds the C++ below `Source/` to the checks of [`.clang-tidy`](apps/stage/.clang-tidy), Homebrew's clang-tidy at the pinned clang-format's major version, and fails on any finding; what it reports is fixed, never argued with in review, and a rule it can check is not left to review. A rule it cannot check stays in this file for review, until a check of the project's own takes it over (below).
- **clang-tidy alone, its static analyzer included.** UnrealBuildTool's own analyzer (`-StaticAnalyzer=Clang`) runs the same Clang Static Analyzer through Xcode's older clang, with fourteen of its default checkers (null dereference, division by zero, uninitialised reads, use after move, leaks, dead stores) turned off for the engine's sake and only a `.Build.cs` able to turn them on again; clang-tidy's `clang-analyzer-*` runs them all, newer, beside the style and bug checks, in one pass over one compile database.
- **A finding the code must keep** is silenced on its line, never in `.clang-tidy`: `// NOLINT(<check>): <reason>`, or `// NOLINTNEXTLINE(<check>): <reason>` on the line before, naming the check and why the code is right as it is. A check that is wrong for the whole project is turned off in `.clang-tidy`, with its reason beside it.
- **`--fix` applies only fixes that rewrite in place** (`nullptr`, `override`, `= default`, braces, a redundant `else`; the list is [`lint-fixes.ts`](apps/stage/src/shared/model/lint-fixes.ts)): a fix that renames, moves into a namespace or changes a type changes what other files see, and is the author's to make. `npm run fmt:source` lays out what the fixes wrote.

What checks which rule of this file:

| Rule                                                                                       | Checked by                                                                                                                                                                                                                                                                           |
| ------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| [PascalCase](#naming), `F` before a struct, `E` before an enum, a boolean's `b`            | `readability-identifier-naming`                                                                                                                                                                                                                                                      |
| [`A`, `U`, `I` and `T` prefixes](#naming)                                                  | UHT for a reflected type; elsewhere a proposed check of the project's own, a clang-query matcher (`cxxRecordDecl(isDerivedFrom("AActor"), unless(matchesName("::A[A-Z]")))` and its siblings)                                                                                        |
| [`b` then `Is`, `Has` or `Should`](#naming)                                                | Proposed: a clang-query matcher on a `bool` variable, field or parameter whose name does not match `^b(Is\|Has\|Should)[A-Z]`                                                                                                                                                        |
| [The project's name on every reflected type, `namespace Perihelion` for the rest](#naming) | Proposed: a clang-query matcher on a class that declares `StaticClass` without `Perihelion` in its name, and one on a declaration at global scope; `misc-use-internal-linkage` meanwhile                                                                                             |
| [Whole words](#naming), a log category per concern                                         | Review; a proposed matcher could hold a list of refused abbreviations (`Dir`, `Num`, `Cm`)                                                                                                                                                                                           |
| [Layout](#layout)                                                                          | clang-format (`fmt:source`); HLSL by review                                                                                                                                                                                                                                          |
| [One type per file](#where-code-goes), named after it                                      | Proposed: a script over the syntax tree that counts the top-level types of a file and compares the first with the file's name                                                                                                                                                        |
| [No name with `Three`, `Original` or `Port`](#building-with-the-engine)                    | Proposed: a clang-query matcher, `namedDecl(matchesName("Three\|Original\|Port"))`                                                                                                                                                                                                   |
| [Fixed seeds](#building-with-the-engine)                                                   | Proposed: a clang-query matcher on a call of `FMath::Rand`, `FMath::FRand`, `FMath::RandRange` or `rand`                                                                                                                                                                             |
| [Geometry Script and material graphs first](#building-with-the-engine), the desk's words   | Review                                                                                                                                                                                                                                                                               |
| [`const` wherever nothing changes](#types-and-ownership)                                   | `misc-const-correctness`, `readability-make-member-function-const`, `performance-unnecessary-value-param`, `readability-avoid-const-params-in-decls`                                                                                                                                 |
| [No raw `new` or `delete`](#types-and-ownership)                                           | `cppcoreguidelines-owning-memory` would report every one; proposed instead: a clang-query matcher on `cxxNewExpr` and `cxxDeleteExpr`                                                                                                                                                |
| [`TObjectPtr` and `UPROPERTY` for every `UObject` member](#types-and-ownership)            | Proposed: a clang-query matcher on a field whose type is a raw pointer to a class derived from `UObject`                                                                                                                                                                             |
| [The asset, never its instance alone](#types-and-ownership)                                | `Perihelion.StageCollections` for the two collections there are; proposed: a clang-query matcher on a field whose type names `UMaterialParameterCollectionInstance`                                                                                                                  |
| [Engine containers, strings and maths](#types-and-ownership)                               | Proposed: a clang-query matcher on a use of a type or function of `std` (`isInStdNamespace`)                                                                                                                                                                                         |
| [Include what you use](#includes), in order                                                | The lint in part, since its compile database has no precompiled header: a file that uses a header only the precompiled header brought fails as `clang-diagnostic-error`; UnrealBuildTool's `-Mode=IWYU` for the rest; the order within a block by clang-format, the blocks by review |
| [`CoreMinimal.h` only in a public header](#includes)                                       | Proposed: a script over the sources                                                                                                                                                                                                                                                  |
| [Reflection and Remote Control](#reflection-and-remote-control)                            | Review; a proposed script could refuse a `BlueprintReadWrite` without a comment above it                                                                                                                                                                                             |
| [A doc comment on every declaration, in the block form](#comments)                         | `npm run comments` (`missing-doc`, `doc-form`, `comment-width`), a reader of the source text without a compiler; it says where the brackets of an `#if` keep it from reading on (`unreadable`)                                                                                       |
| [Members on the member, no labels, no history, anchored sections](#comments)               | `npm run comments` (`member-doc`, `inline-comment`, `history`, `section-citation`, and `document-path` for a document the repository does not hold at the path) as far as the words show it; that a cited anchor exists, the `section-citations` Check of `npm run workspace:check`  |
| [What a comment says](#comments)                                                           | Review                                                                                                                                                                                                                                                                               |
| [Failures are return values](#failures-and-logs); `check` for invariants                   | `bugprone-assert-side-effect` for what `check` may hold; the rest by review                                                                                                                                                                                                          |
| [`UE_LOGFMT`](#failures-and-logs), not `UE_LOG`                                            | Proposed: a script over the sources (a macro is gone from the syntax tree)                                                                                                                                                                                                           |
| [Assets](#assets) and [Tests](#tests)                                                      | `npm run comments` (`spec-name`) for an issue's number in a Spec's names; the rest by review; a proposed script could check a Spec's file name and test path                                                                                                                         |

A clang-query matcher becomes a check through `.clang-tidy`'s `CustomChecks` (experimental in LLVM 23, `--experimental-custom-checks`), so it runs in the same pass and prints the same findings.
