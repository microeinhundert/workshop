# C++

## Types and ownership

- **No raw `new` or `delete`.** A `UObject` comes from `NewObject` or `CreateDefaultSubobject` and lives under the garbage collector; anything else is a value, a `TUniquePtr` or a `TSharedPtr`. Ownership is then visible in the type.
- **`TObjectPtr` for every `UObject` member**, always as a `UPROPERTY`, so the garbage collector sees the reference and the editor can resolve it lazily; a raw `UObject*` member is a dangling pointer waiting for a collection.
- **Keep the asset, never its instance alone.** A `UMaterialParameterCollectionInstance` holds its collection only weakly, so an instance kept without the collection stops the game at the first write after a garbage collection, a minute into a run: hold the `UMaterialParameterCollection` in the `UPROPERTY` and ask the world for its instance at each write (`UWorld::GetParameterCollectionInstance`).
- **Engine containers and strings** (`TArray`, `TMap`, `FString`, `FName`, `FText`) over the standard library's, since reflection and Remote Control only understand those.

## Includes

- **Include what you use**, in this order with a blank line between groups: the file's own header first (it proves the header stands alone), then the engine's, then the project's, each sorted, with the `.generated.h` last in a header (UHT requires it). The lint sees a missing one only where the precompiled header brought it, as a `clang-diagnostic-error`; UnrealBuildTool's `-Mode=IWYU` finds the rest.
- **`CoreMinimal.h` only in a public header** that needs its basic types; a `.cpp` includes the exact headers it uses, which keeps builds fast under the engine's include-order version (`Unreal5_9`).

## Failures and logs

- **A failure the caller can meet is a return value**: a `bool` with an out parameter, a `TOptional`, or a `TValueOrError` carrying what went wrong, never a silently empty result. `check` and `ensure` are for broken invariants only, the C++ form of a defect.
- **A commandlet returns its exit code**, 0 once everything it writes is saved and 1 otherwise, so `npm run unreal:generate` fails when the Generator does (`UseCommandletResultAsExitCode`).
- **A log category per concern**, `LogPerihelion<Concern>` (`LogPerihelionGenerate`), so a log can be filtered to it.
- **Logs are structured** with `UE_LOGFMT` and named fields (`UE_LOGFMT(LogPerihelionGenerate, Display, "Saved {Package}", PackageName)`), so the engine's log digest and an agent read them as data.
