# Perihelion conventions

The conventions of the stage's C++, C# and HLSL. They carry the repository's [code conventions](../../docs/conventions.md) over to Unreal Engine, which forces some of its own; where the two differ, this file and its references say which wins and why. The TypeScript of the workspace's command line follows the repository's conventions unchanged.

## What always holds

- **Whole words.** A name is unabbreviated and names the concept (`CentimetresPerMetre`, `ShaderDirectory`, never `CmPerM` or `Dir`), as everywhere in the repository; the engine's own abbreviations (`FVector`, `UE_LOG`) stay as the engine spells them.
- **PascalCase for every name**, types, functions, variables and constants alike, where the repository uses camelCase and `SCREAMING_SNAKE_CASE`: Unreal's code, its reflection and the editor's property panels are PascalCase, and a mix would break the editor's display names. Macros keep `SCREAMING_SNAKE_CASE`.
- **The engine's type prefixes**, which the reflection tool (UHT) requires: `A` for an actor, `U` for any other `UObject`, `F` for a struct or plain class, `E` for an enum, `I` for an interface and `T` for a template; and, as Epic's coding standard asks, `S` for a Slate widget.
- **Booleans start with `b`, then `Is`, `Has` or `Should`** (`bIsDimmed`, `bShouldFollowBeat`): Unreal's `b` keeps the editor's checkbox names, and the repository's verb keeps the meaning.
- **The project's name on every reflected type** (`APerihelionStage`, `UPerihelionGenerateCommandlet`): UHT allows no namespace on a `UCLASS`, `USTRUCT` or `UENUM`, and their names are global across every module and plugin. Everything else sits in `namespace Perihelion` (`Perihelion::StageSpace`), with no prefix.
- **Names say what a thing is**, in the design's words: a fixture's level is `Dimmer`, never `Power`. No name says where a number or a shape came from.
- **`const` wherever nothing changes**: parameters taken by `const&` unless copied, locals `const` unless reassigned, member functions `const` unless they write. It is the repository's immutability rule in the form C++ checks.

## Read before you write

Each topic has one reference in [`docs/conventions/`](docs/conventions/), which holds its rules in full; the line says when it is due. Read the reference before the first line of the change it covers.

- **A declaration or a comment in C++, C# or HLSL, so nearly every change**: [Comments](docs/conventions/comments.md).
- **A new file or type, or the question which module or folder code belongs in**: [Where code goes](docs/conventions/where-code-goes.md).
- **A mesh, a material, a light, an effect, a measurement or anything the Generator writes**: [Building with the engine](docs/conventions/building.md), which also holds the test for HLSL and the desk's words.
- **A shader, or HLSL in a string of the C++**: [HLSL](docs/conventions/hlsl.md).
- **A `UObject`, a pointer, a container, an include, a failure or a log in C++**: [C++](docs/conventions/cpp.md).
- **A `UFUNCTION`, a `UPROPERTY`, or a command Remote Control reaches**: [Reflection and Remote Control](docs/conventions/reflection.md).
- **A new or changed Spec**: [Tests](docs/conventions/tests.md).
- **A layout clang-format writes that surprises you, or a change to `.clang-format`**: [Layout](docs/conventions/layout.md).
- **A finding of clang-tidy, a `NOLINT`, or a change to `.clang-tidy`**: [The lint](docs/conventions/lint.md).
- **A new check, a finding whose rule you look for, or a review**: [What checks which rule](docs/conventions/checks.md).
