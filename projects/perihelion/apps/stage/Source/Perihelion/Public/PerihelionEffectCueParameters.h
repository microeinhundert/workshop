#pragma once

#include "CoreMinimal.h"

#include "PerihelionEffectCueParameters.generated.h"

/**
 * One firing of a special effect: `FEffectCue`. To fire one, program its `StartSeconds`, the show time it fires at (and
 * its `DurationSeconds` where playback's length does not suit): from then on its `Elapsed` and `bIsRunning` follow the
 * show time, unless they are programmed too.
 */
USTRUCT(BlueprintType)
struct PERIHELION_API FPerihelionEffectCueParameters
{
	GENERATED_BODY()

	/**
	 * Whether the effect runs now.
	 */
	UPROPERTY()
	TOptional<bool> bIsRunning;

	/**
	 * The show time it fired at, seconds, 0 up to 90.
	 */
	UPROPERTY()
	TOptional<double> StartSeconds;

	/**
	 * How long it runs, seconds, 0 or more.
	 */
	UPROPERTY()
	TOptional<double> DurationSeconds;

	/**
	 * The seconds since it fired, 0 or more.
	 */
	UPROPERTY()
	TOptional<double> Elapsed;
};
