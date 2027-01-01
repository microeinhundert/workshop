#pragma once

#include "CoreMinimal.h"

#include "PerihelionEffectCueParameters.generated.h"

/**
 * One firing of a special effect to program, mirroring `FEffectCue` (`ShowFrame.h`). Programming its start fires it:
 * from then on what it does follows the show time, except in a field that is programmed too.
 */
USTRUCT(BlueprintType)
struct PERIHELION_API FPerihelionEffectCueParameters
{
	GENERATED_BODY()

	/**
	 * Whether the effect runs now; left out where a start is programmed, it runs from the start for the duration.
	 */
	UPROPERTY()
	TOptional<bool> bIsRunning;

	/**
	 * The show time it fires at, seconds, 0 up to 900.
	 */
	UPROPERTY()
	TOptional<double> StartSeconds;

	/**
	 * How long it runs, seconds, 0 or more, where the length of the built-in show's does not suit.
	 */
	UPROPERTY()
	TOptional<double> DurationSeconds;

	/**
	 * The seconds since it fired, 0 or more; left out where a start is programmed, they are counted from the start.
	 */
	UPROPERTY()
	TOptional<double> Elapsed;
};
