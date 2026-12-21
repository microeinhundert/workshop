#pragma once

#include "CoreMinimal.h"

#include "PerihelionLaserCue.h"
#include "PerihelionLaserPattern.h"

#include "PerihelionLaserParameters.generated.h"

/**
 * A laser projector's look to program, mirroring the show model's `FLaserState` (`ShowFrame.h`) field for field. Every field is optional: a field left out keeps what the programmer held before,
 * and a field the programmer never held follows playback until it does. Remote Control refuses a command with a value outside its range; the phases take any finite value. The projector's beams follow its look.
 */
USTRUCT(BlueprintType)
struct PERIHELION_API FPerihelionLaserParameters
{
	GENERATED_BODY()

	/** The fan it draws. */
	UPROPERTY()
	TOptional<EPerihelionLaserPattern> Pattern;

	/** The pattern's movement, degrees: playback turns it once every 16 beats. */
	UPROPERTY()
	TOptional<double> Phase;

	/** The colour: each channel the modulation of the projector's red, green or blue diode line, 0 to 1; alpha is ignored. */
	UPROPERTY()
	TOptional<FLinearColor> Color;

	/** The output, 0 to 1. */
	UPROPERTY()
	TOptional<double> Level;

	/** Whether the answer cue's laser look runs on this projector. */
	UPROPERTY()
	TOptional<bool> bIsCued;

	/** How far the cue's look has taken over the beams, 0 to 1. */
	UPROPERTY()
	TOptional<double> CueLevel;

	/** The cue's laser look. */
	UPROPERTY()
	TOptional<EPerihelionLaserCue> Cue;

	/** The cue look's movement, degrees: playback turns it once every 8 beats. */
	UPROPERTY()
	TOptional<double> CuePhase;
};
