#pragma once

#include "CoreMinimal.h"

#include "PerihelionScreenDrawingState.generated.h"

/**
 * A drawing the desk holds, as the state reports it: without its text.
 */
USTRUCT(BlueprintType)
struct PERIHELION_API FPerihelionScreenDrawingState
{
	GENERATED_BODY()

	/**
	 * The name it is stored under.
	 */
	UPROPERTY()
	FString Name;

	/**
	 * The `id` of each of its elements that a layer can change (`FPerihelionScreenDrawingElement`), an element before
	 * those within it.
	 */
	UPROPERTY()
	TArray<FString> Elements;

	/**
	 * Whether two are the same, field for field.
	 */
	bool operator==(const FPerihelionScreenDrawingState& Other) const = default;
};
