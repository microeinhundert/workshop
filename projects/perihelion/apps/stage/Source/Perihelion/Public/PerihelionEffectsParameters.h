#pragma once

#include "CoreMinimal.h"

#include "PerihelionEffectCueParameters.h"

#include "PerihelionEffectsParameters.generated.h"

/**
 * The special effects: `FEffectsState`.
 */
USTRUCT(BlueprintType)
struct PERIHELION_API FPerihelionEffectsParameters
{
	GENERATED_BODY()

	/**
	 * The flame units' burst: all ten fire together.
	 */
	UPROPERTY()
	FPerihelionEffectCueParameters Flames;

	/**
	 * The sparks the flame units throw.
	 */
	UPROPERTY()
	FPerihelionEffectCueParameters Sparks;

	/**
	 * The fireballs' brightness, 0 to 1, which lights the stage and dims the heads.
	 */
	UPROPERTY()
	TOptional<double> FlameLevel;

	/**
	 * The CO2 jets' blast.
	 */
	UPROPERTY()
	FPerihelionEffectCueParameters Jets;

	/**
	 * Which jets blast, bit j for jet j, 0 to 63: 0 to 2 on the audience's left from the centre out, 3 to 5 on the
	 * right.
	 */
	UPROPERTY()
	TOptional<uint8> JetMask;
};
