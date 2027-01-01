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
	 * How much of their full light the fireballs give, 0 to 1, and so how high they
	 * burn; left out where the flames' start is programmed, they burn at their full.
	 */
	UPROPERTY()
	TOptional<double> FlameLevel;

	/**
	 * The CO2 jets' blast.
	 */
	UPROPERTY()
	FPerihelionEffectCueParameters Jets;

	/**
	 * Which jets blast, bit j for jet j, 0 to 63: 0 to 2 on the audience's left from the centre
	 * out, 3 to 5 on the right; left out where the jets' start is programmed, all six do.
	 */
	UPROPERTY()
	TOptional<uint8> JetMask;

	/**
	 * The columns of smoke the six vertical foggers throw along the stage lip. A burst runs at most as long as the
	 * machines hold it, 15 s, and its smoke hangs for most of a minute.
	 */
	UPROPERTY()
	FPerihelionEffectCueParameters SmokeColumns;

	/**
	 * The bed of smoke from the four generators upstage and the fog machine in each wing, at most 30 s of it.
	 */
	UPROPERTY()
	FPerihelionEffectCueParameters SmokeBed;

	/**
	 * The shot of the twelve confetti cannons under the roof. Its pieces take a
	 * minute and more to come down and lie until another shot's come down on them.
	 */
	UPROPERTY()
	FPerihelionEffectCueParameters Confetti;

	/**
	 * How many pieces of confetti the cannons throw together, 0 to 1,000,000.
	 */
	UPROPERTY()
	TOptional<int32> ConfettiPieces;
};
