#pragma once

#include "CoreMinimal.h"

#include "PerihelionColors.h"
#include "PerihelionCounts.h"
#include "PerihelionNumbers.h"
#include "PerihelionPrism.h"
#include "PerihelionShutterMode.h"

#include "PerihelionFixtureParameters.generated.h"

/**
 * One framing blade to program, mirroring `FFramingBlade` (`ShowFrame.h`); a field left out keeps what the programmer
 * held before.
 */
USTRUCT(BlueprintType)
struct PERIHELION_API FPerihelionFramingBlade
{
	GENERATED_BODY()

	/**
	 * How far it is pushed into the beam, 0 (out) to 1 (past the centre).
	 */
	UPROPERTY()
	FPerihelionNumbers Insertion;

	/**
	 * Its angle against its own edge of the gate, degrees, -30 to 30.
	 */
	UPROPERTY()
	FPerihelionNumbers Angle;
};

/**
 * A moving head's channels to program, mirroring the show model's `FFixtureState` (`ShowFrame.h`) field for field, with
 * a desk's shorthand for the flags. A channel takes a value, a spread of values or a phaser. Every field is optional: a
 * field left out keeps what the programmer held before, and a channel the programmer never held follows playback until
 * it does. Remote Control refuses a command with a value outside its range.
 */
USTRUCT(BlueprintType)
struct PERIHELION_API FPerihelionFixtureParameters
{
	GENERATED_BODY()

	/**
	 * The pan, degrees about the base's axis, -270 to 270: 0 faces the audience, positive turns toward the base's +x.
	 */
	UPROPERTY()
	FPerihelionNumbers Pan;

	/**
	 * The tilt, degrees from the base's axis, 0 to 180: 0 points straight out of the base (up when upright, down when
	 * hung), 90 level; the head stops at 135.
	 */
	UPROPERTY()
	FPerihelionNumbers Tilt;

	/**
	 * How fast pan and tilt move to their targets, 0 to 1 of the head's fastest.
	 */
	UPROPERTY()
	FPerihelionNumbers MoveSpeed;

	/**
	 * The dimmer, 0 (dark) to 1 (full); the light goes by its square.
	 */
	UPROPERTY()
	FPerihelionNumbers Dimmer;

	/**
	 * The shutter's opening, 0 (closed) to 1 (open).
	 */
	UPROPERTY()
	FPerihelionNumbers Shutter;

	/**
	 * How the shutter runs.
	 */
	UPROPERTY()
	TOptional<EPerihelionShutterMode> ShutterMode;

	/**
	 * The strobe rate, flashes a second, 0 to the head's fastest (20).
	 */
	UPROPERTY()
	FPerihelionNumbers StrobeRate;

	/**
	 * The cyan flag, 0 (out of the beam) to 1 (fully in).
	 */
	UPROPERTY()
	FPerihelionNumbers Cyan;

	/**
	 * The magenta flag, 0 (out of the beam) to 1 (fully in).
	 */
	UPROPERTY()
	FPerihelionNumbers Magenta;

	/**
	 * The yellow flag, 0 (out of the beam) to 1 (fully in).
	 */
	UPROPERTY()
	FPerihelionNumbers Yellow;

	/**
	 * A desk's shorthand for the flags: a colour, which sets the three to what makes its hue and saturation
	 * (`FixtureColor::FiltersFor`). It takes the place of flags programmed before it, and a flag set in the same
	 * command or a later one wins over it.
	 */
	UPROPERTY()
	FPerihelionColors Color;

	/**
	 * The colour temperature correction, 0 (the source's white) to 1 (the warmest the head reaches).
	 */
	UPROPERTY()
	FPerihelionNumbers Cto;

	/**
	 * The colour wheel's position in slots, 0 (open) to 5: a whole number a filter, a fraction a split of two
	 * neighbours.
	 */
	UPROPERTY()
	FPerihelionNumbers ColorWheel;

	/**
	 * The zoom: the beam's full angle, degrees, 5 to 55.
	 */
	UPROPERTY()
	FPerihelionNumbers Zoom;

	/**
	 * The distance at which the projected image is sharp, metres, 2 to 100.
	 */
	UPROPERTY()
	FPerihelionNumbers FocusDistance;

	/**
	 * The iris, 0 (closed to its smallest) to 1 (open).
	 */
	UPROPERTY()
	FPerihelionNumbers Iris;

	/**
	 * The light frost, 0 (out of the beam) to 1 (fully in).
	 */
	UPROPERTY()
	FPerihelionNumbers LightFrost;

	/**
	 * The heavy frost, 0 (out of the beam) to 1 (fully in).
	 */
	UPROPERTY()
	FPerihelionNumbers HeavyFrost;

	/**
	 * The rotating gobo wheel's slot, 0 (open) to 6.
	 */
	UPROPERTY()
	FPerihelionCounts RotatingGobo;

	/**
	 * The rotating gobo's index angle, degrees, any finite number (a turn is 360).
	 */
	UPROPERTY()
	FPerihelionNumbers RotatingGoboAngle;

	/**
	 * The rotating gobo's rotation, degrees a second, -600 to 600; 0 holds the index.
	 */
	UPROPERTY()
	FPerihelionNumbers RotatingGoboSpeed;

	/**
	 * The static gobo wheel's position in slots, 0 (open) to 6, a fraction between two gobos.
	 */
	UPROPERTY()
	FPerihelionNumbers StaticGobo;

	/**
	 * The static gobo wheel's own rotation, slots a second, -10 to 10; 0 holds the position.
	 */
	UPROPERTY()
	FPerihelionNumbers StaticGoboSpeed;

	/**
	 * How far the animation wheel is in the beam, 0 to 1.
	 */
	UPROPERTY()
	FPerihelionNumbers AnimationWheel;

	/**
	 * The animation wheel's rotation, degrees a second, -360 to 360.
	 */
	UPROPERTY()
	FPerihelionNumbers AnimationWheelSpeed;

	/**
	 * The prism in the beam.
	 */
	UPROPERTY()
	TOptional<EPerihelionPrism> Prism;

	/**
	 * The prism's index angle, degrees, any finite number (a turn is 360).
	 */
	UPROPERTY()
	FPerihelionNumbers PrismAngle;

	/**
	 * The prism's rotation, degrees a second, -600 to 600; 0 holds the index.
	 */
	UPROPERTY()
	FPerihelionNumbers PrismSpeed;

	/**
	 * The framing blades, clockwise from the top as the head looks down its beam: at most four, the first entry the top
	 * blade; an empty list keeps them all.
	 */
	UPROPERTY()
	TArray<FPerihelionFramingBlade> Framing;

	/**
	 * The whole framing module's rotation, degrees, -60 to 60.
	 */
	UPROPERTY()
	FPerihelionNumbers FramingRotation;
};
