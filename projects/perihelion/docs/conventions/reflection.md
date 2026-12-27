# Reflection and Remote Control

- **The stage's API is `APerihelionStage`'s functions.** Remote Control reaches only that class (ADR 0037), so every operation the Director may call is a public `UFUNCTION(BlueprintCallable)` on it, taking one `USTRUCT` per command and sending a whole frame's values in one call; the struct speaks the desk's words, in the stage plan's metres and degrees.
- **A property the Director reads** is a `UPROPERTY(BlueprintReadOnly)` with a `Category`, and one it writes gets a setter named `Set<Property>`, the name Remote Control finds in a packaged game. Nothing is `BlueprintReadWrite` without a reason in its comment.
- **Reflection only where something reads it** (the editor, Remote Control, the garbage collector): a type no one reflects is a plain C++ type in `namespace Perihelion`.
