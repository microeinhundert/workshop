#pragma once

#include "CoreMinimal.h"

#include "PerihelionScreenDrawing.generated.h"

/**
 * An SVG under a name, which every layer of the generator `Drawing` that names it shows.
 */
USTRUCT(BlueprintType)
struct PERIHELION_API FPerihelionScreenDrawing
{
	GENERATED_BODY()

	/**
	 * The name: a letter, then letters, digits, spaces, `-` and `_`, 32 characters at most. Two names that differ only
	 * in their capitals are one.
	 */
	UPROPERTY()
	FString Name;

	/**
	 * The SVG's text, 262,144 characters at most.
	 */
	UPROPERTY()
	FString Svg;
};
