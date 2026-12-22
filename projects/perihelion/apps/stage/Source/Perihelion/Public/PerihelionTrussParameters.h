#pragma once

#include "CoreMinimal.h"

#include "PerihelionTrussParameters.generated.h"

/**
 * Where a motorised rail or a flown batten hangs, to program: mirroring the show model's `FTrussState` (`ShowFrame.h`)
 * field for field. Every field is optional: a field left out keeps what the programmer held before, and a field the
 * programmer never held follows playback until it does. Remote Control refuses a command with a value outside its
 * range. The heads a truss carries move with it.
 */
USTRUCT(BlueprintType)
struct PERIHELION_API FPerihelionTrussParameters
{
	GENERATED_BODY()

	/**
	 * The height of its centre above the hall floor, metres, 0 to 30.
	 */
	UPROPERTY()
	TOptional<double> Height;

	/**
	 * Its tilt, degrees, -45 to 45, about the stage plan's z axis (toward the audience): positive raises its end on the
	 * audience's right.
	 */
	UPROPERTY()
	TOptional<double> Tilt;

	/**
	 * How far a flown batten has travelled down toward the audience, 0 (flown out) to 1 (at its low trim); Remote
	 * Control refuses it for a rail, which travels nowhere.
	 */
	UPROPERTY()
	TOptional<double> Travel;
};
