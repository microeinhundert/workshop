#pragma once

#include "CoreMinimal.h"

#include "PerihelionColors.h"
#include "PerihelionCounts.h"
#include "PerihelionLaserPattern.h"
#include "PerihelionNumbers.h"

#include "PerihelionLaserParameters.generated.h"

/**
 * A laser projector's look to program, mirroring the show model's `FLaserState` (`ShowFrame.h`) field for field. A
 * channel takes a value, a spread of values or a phaser. Every field is optional: a field left out keeps what the
 * programmer held before, and a field the programmer never held follows playback until it does. Remote Control refuses
 * a command with a value outside its range; the turn and the phase take any finite value.
 */
USTRUCT(BlueprintType)
struct PERIHELION_API FPerihelionLaserParameters
{
	GENERATED_BODY()

	/**
	 * The figure it draws.
	 */
	UPROPERTY()
	TOptional<EPerihelionLaserPattern> Pattern;

	/**
	 * How many separate beams the figure is drawn as, 1 to 48; 0 scans it whole.
	 */
	UPROPERTY()
	FPerihelionCounts Beams;

	/**
	 * Where the figure's centre lies across the scan field, degrees off the projector's axis, -25 to 25: positive to
	 * the audience's right.
	 */
	UPROPERTY()
	FPerihelionNumbers Pan;

	/**
	 * Where the figure's centre lies up the scan field, degrees off the projector's axis, -25 to 25: positive up.
	 */
	UPROPERTY()
	FPerihelionNumbers Tilt;

	/**
	 * The figure's width, degrees, 0 to 50.
	 */
	UPROPERTY()
	FPerihelionNumbers Width;

	/**
	 * The figure's height, degrees, 0 to 50.
	 */
	UPROPERTY()
	FPerihelionNumbers Height;

	/**
	 * The figure's turn about its centre, degrees: positive raises its end on the audience's right.
	 */
	UPROPERTY()
	FPerihelionNumbers Roll;

	/**
	 * The share of the figure that is lit at once, 0 to 1: under 1, a lit stretch runs along it with the phase.
	 */
	UPROPERTY()
	FPerihelionNumbers Fill;

	/**
	 * The figure's movement, degrees: a turn sends a wave on by its length, a circle round once and a lit stretch once
	 * along the figure.
	 */
	UPROPERTY()
	FPerihelionNumbers Phase;

	/**
	 * The colour: each channel the modulation of the projector's red, green or blue diode line, 0 to 1.
	 */
	UPROPERTY()
	FPerihelionColors Color;

	/**
	 * The output, 0 to 1.
	 */
	UPROPERTY()
	FPerihelionNumbers Level;
};
