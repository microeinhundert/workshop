#pragma once

#include "CoreMinimal.h"

#include "PerihelionFixtureParameters.generated.h"

/**
 * A moving head's channels to program, mirroring the show model's `FFixtureState` (`ShowFrame.h`) field for field. Every field is optional: a field left out keeps what the programmer held before,
 * and a channel the programmer never held follows playback until it does. Remote Control refuses a command with a value outside its range.
 */
USTRUCT(BlueprintType)
struct PERIHELION_API FPerihelionFixtureParameters
{
	GENERATED_BODY()

	/** The pan, degrees about the base's axis, -180 to 180: 0 faces the audience, positive turns toward the base's +x. */
	UPROPERTY()
	TOptional<double> Pan;

	/** The tilt, degrees from the base's axis, 0 to 180: 0 points straight out of the base (up when upright, down when hung), 90 level. */
	UPROPERTY()
	TOptional<double> Tilt;

	/** The dimmer, 0 (dark) to 1 of the head's full output. */
	UPROPERTY()
	TOptional<double> Dimmer;

	/** The colour, linear, each channel 0 to 1; alpha is ignored. */
	UPROPERTY()
	TOptional<FLinearColor> Color;

	/** The zoom: the beam's full angle, degrees, 0 to 90. */
	UPROPERTY()
	TOptional<double> Zoom;

	/** The shutter, 0 (closed) to 1 (open). */
	UPROPERTY()
	TOptional<double> Shutter;
};
