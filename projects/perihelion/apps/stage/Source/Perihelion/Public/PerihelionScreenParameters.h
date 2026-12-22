#pragma once

#include "CoreMinimal.h"

#include "PerihelionScreenLook.h"
#include "PerihelionScreenMotif.h"

#include "PerihelionScreenParameters.generated.h"

/**
 * What the LED wall and the screens show: `FScreenState`.
 */
USTRUCT(BlueprintType)
struct PERIHELION_API FPerihelionScreenParameters
{
	GENERATED_BODY()

	/**
	 * The act's look.
	 */
	UPROPERTY()
	TOptional<EPerihelionScreenLook> Look;

	/**
	 * The cue's graphic.
	 */
	UPROPERTY()
	TOptional<EPerihelionScreenMotif> Motif;

	/**
	 * How strongly the cue's graphic shows, 0 to 1.
	 */
	UPROPERTY()
	TOptional<double> MotifLevel;

	/**
	 * The level the look falls to under the motif, 0 to 1.
	 */
	UPROPERTY()
	TOptional<double> BackdropLevel;

	/**
	 * The LED walls' master level, 0 to 1 of their panels' rated full white (5,000 nits); the show runs at
	 * `WallLevelIndoors`, 0.035.
	 */
	UPROPERTY()
	TOptional<double> WallLevel;
};
