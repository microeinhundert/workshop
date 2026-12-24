#pragma once

#include "CoreMinimal.h"

#include "PerihelionPixelLineSource.h"

#include "PerihelionPixelLineParameters.generated.h"

/**
 * What to program on a stretch of a pixel line, mirroring the show model's `FPixelTubeState` (`ShowFrame.h`) field for
 * field. Every field is optional: a field left out keeps what the programmer held before, and a field the programmer
 * never held follows playback until it does. Remote Control refuses a command with a value outside its range.
 */
USTRUCT(BlueprintType)
struct PERIHELION_API FPerihelionPixelLineParameters
{
	GENERATED_BODY()

	/**
	 * How bright it is, 0 to 1 of the pixels' full light.
	 */
	UPROPERTY()
	TOptional<double> Level;

	/**
	 * Its colour, linear, each channel 0 to 1 of what the pixels give.
	 */
	UPROPERTY()
	TOptional<FLinearColor> Color;

	/**
	 * The colour of a wave's troughs and of what lies between two runners, linear, each channel 0 to 1.
	 */
	UPROPERTY()
	TOptional<FLinearColor> SecondColor;

	/**
	 * What it draws. A command that sets the source starts its movement at the moment it arrives, also where the source
	 * is the one it had: setting `Runner` again sends another.
	 */
	UPROPERTY()
	TOptional<EPerihelionPixelLineSource> Source;

	/**
	 * How long a runner is, or a wave from crest to crest, metres, 0.1 to 87.
	 */
	UPROPERTY()
	TOptional<double> Length;

	/**
	 * How far behind a runner the next one follows, head to head, metres, 0 to 87; 0 sends one alone.
	 */
	UPROPERTY()
	TOptional<double> Spacing;

	/**
	 * How fast a runner or a wave travels, metres a second, -60 to 60: from the stage to the back of the hall, and
	 * under 0 from the back to the stage.
	 */
	UPROPERTY()
	TOptional<double> Speed;

	/**
	 * The share of a runner that fades out behind its head, 0 to 1.
	 */
	UPROPERTY()
	TOptional<double> Tail;
};
