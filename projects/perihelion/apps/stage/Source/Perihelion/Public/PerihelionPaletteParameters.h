#pragma once

#include "CoreMinimal.h"

#include "PerihelionPaletteParameters.generated.h"

/**
 * The act's two colours, which the fixtures, the screens and the ribbons share: `FShowPalette`. Linear, each channel 0
 * to 1; alpha is ignored.
 */
USTRUCT(BlueprintType)
struct PERIHELION_API FPerihelionPaletteParameters
{
	GENERATED_BODY()

	/**
	 * The key colour: the apron, the rails and the screens' highlights.
	 */
	UPROPERTY()
	TOptional<FLinearColor> Primary;

	/**
	 * The accent colour: the rear truss, the ladders, the back row and the screens' depths.
	 */
	UPROPERTY()
	TOptional<FLinearColor> Secondary;
};
