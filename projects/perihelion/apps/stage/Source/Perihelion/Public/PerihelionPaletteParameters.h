#pragma once

#include "CoreMinimal.h"

#include "PerihelionColor.h"

#include "PerihelionPaletteParameters.generated.h"

/**
 * The act's two colours, which the fixtures, the screens and the ribbons share: `FShowPalette`. The presets `Key`
 * and `Accent` follow them, and a colour here that names one of the two takes playback's own.
 */
USTRUCT(BlueprintType)
struct PERIHELION_API FPerihelionPaletteParameters
{
	GENERATED_BODY()

	/**
	 * The key colour: the apron, the rails and the screens' highlights.
	 */
	UPROPERTY()
	TOptional<FPerihelionColor> Primary;

	/**
	 * The accent colour: the rear truss, the ladders, the back row and the screens' depths.
	 */
	UPROPERTY()
	TOptional<FPerihelionColor> Secondary;
};
