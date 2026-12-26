#pragma once

#include "CoreMinimal.h"

#include "PerihelionScreenGenerator.h"
#include "PerihelionScreenLayerParameters.h"

#include "PerihelionScreenLayer.generated.h"

/**
 * One layer of the screens' content: a generator under a name. A parameter left out takes the generator's own default
 * (`ScreenDefaults::LayerOf`).
 */
USTRUCT(BlueprintType)
struct PERIHELION_API FPerihelionScreenLayer : public FPerihelionScreenLayerParameters
{
	GENERATED_BODY()

	/**
	 * The name an override reaches it by, which no other layer of its stack has: a letter, then letters, digits,
	 * spaces, `-` and `_`, 32 characters at most. Two names that differ only in their capitals are one.
	 */
	UPROPERTY()
	FString Name;

	/**
	 * What draws it, which every command gives.
	 */
	UPROPERTY()
	EPerihelionScreenGenerator Generator = EPerihelionScreenGenerator::Lines;

	/**
	 * Whether two layers are the same, field for field.
	 */
	bool operator==(const FPerihelionScreenLayer& Other) const = default;
};
