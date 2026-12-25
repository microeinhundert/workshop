#pragma once

#include "CoreMinimal.h"

#include "PerihelionColor.h"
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
	TOptional<double> Insertion;

	/**
	 * Its angle against its own edge of the gate, degrees, -30 to 30.
	 */
	UPROPERTY()
	TOptional<double> Angle;
};

/**
 * A moving head's channels to program, mirroring the show model's `FFixtureState` (`ShowFrame.h`) field for field, with
 * a desk's shorthand for the flags. Every field is optional: a field left out keeps what the programmer held
 * before, and a channel the programmer never held follows playback until it does. Remote Control refuses a command with
 * a value outside its range.
 */
USTRUCT(BlueprintType)
struct PERIHELION_API FPerihelionFixtureParameters
{
	GENERATED_BODY()

	/**
	 * The pan, degrees about the base's axis, -270 to 270: 0 faces the audience, positive turns toward the base's +x.
	 */
	UPROPERTY()
	TOptional<double> Pan;

	/**
	 * The tilt, degrees from the base's axis, 0 to 180: 0 points straight out of the base (up when upright, down when
	 * hung), 90 level; the head stops at 135.
	 */
	UPROPERTY()
	TOptional<double> Tilt;

	/**
	 * How fast pan and tilt move to their targets, 0 to 1 of the head's fastest.
	 */
	UPROPERTY()
	TOptional<double> MoveSpeed;

	/**
	 * The dimmer, 0 (dark) to 1 (full); the light goes by its square.
	 */
	UPROPERTY()
	TOptional<double> Dimmer;

	/**
	 * The shutter's opening, 0 (closed) to 1 (open).
	 */
	UPROPERTY()
	TOptional<double> Shutter;

	/**
	 * How the shutter runs.
	 */
	UPROPERTY()
	TOptional<EPerihelionShutterMode> ShutterMode;

	/**
	 * The strobe rate, flashes a second, 0 to the head's fastest (20).
	 */
	UPROPERTY()
	TOptional<double> StrobeRate;

	/**
	 * The cyan flag, 0 (out of the beam) to 1 (fully in).
	 */
	UPROPERTY()
	TOptional<double> Cyan;

	/**
	 * The magenta flag, 0 (out of the beam) to 1 (fully in).
	 */
	UPROPERTY()
	TOptional<double> Magenta;

	/**
	 * The yellow flag, 0 (out of the beam) to 1 (fully in).
	 */
	UPROPERTY()
	TOptional<double> Yellow;

	/**
	 * A desk's shorthand for the flags: a colour, which sets the three to what makes its hue and saturation
	 * (`FixtureColor::FiltersFor`). It takes the place of flags programmed before it, and a flag set in the same
	 * command or a later one wins over it.
	 */
	UPROPERTY()
	TOptional<FPerihelionColor> Color;

	/**
	 * The colour temperature correction, 0 (the source's white) to 1 (the warmest the head reaches).
	 */
	UPROPERTY()
	TOptional<double> Cto;

	/**
	 * The colour wheel's position in slots, 0 (open) to 5: a whole number a filter, a fraction a split of two
	 * neighbours.
	 */
	UPROPERTY()
	TOptional<double> ColorWheel;

	/**
	 * The zoom: the beam's full angle, degrees, 5 to 55.
	 */
	UPROPERTY()
	TOptional<double> Zoom;

	/**
	 * The distance at which the projected image is sharp, metres, 2 to 100.
	 */
	UPROPERTY()
	TOptional<double> FocusDistance;

	/**
	 * The iris, 0 (closed to its smallest) to 1 (open).
	 */
	UPROPERTY()
	TOptional<double> Iris;

	/**
	 * The light frost, 0 (out of the beam) to 1 (fully in).
	 */
	UPROPERTY()
	TOptional<double> LightFrost;

	/**
	 * The heavy frost, 0 (out of the beam) to 1 (fully in).
	 */
	UPROPERTY()
	TOptional<double> HeavyFrost;

	/**
	 * The rotating gobo wheel's slot, 0 (open) to 6.
	 */
	UPROPERTY()
	TOptional<int32> RotatingGobo;

	/**
	 * The rotating gobo's index angle, degrees, any finite number (a turn is 360).
	 */
	UPROPERTY()
	TOptional<double> RotatingGoboAngle;

	/**
	 * The rotating gobo's rotation, degrees a second, -600 to 600; 0 holds the index.
	 */
	UPROPERTY()
	TOptional<double> RotatingGoboSpeed;

	/**
	 * The static gobo wheel's position in slots, 0 (open) to 6, a fraction between two gobos.
	 */
	UPROPERTY()
	TOptional<double> StaticGobo;

	/**
	 * The static gobo wheel's own rotation, slots a second, -10 to 10; 0 holds the position.
	 */
	UPROPERTY()
	TOptional<double> StaticGoboSpeed;

	/**
	 * How far the animation wheel is in the beam, 0 to 1.
	 */
	UPROPERTY()
	TOptional<double> AnimationWheel;

	/**
	 * The animation wheel's rotation, degrees a second, -360 to 360.
	 */
	UPROPERTY()
	TOptional<double> AnimationWheelSpeed;

	/**
	 * The prism in the beam.
	 */
	UPROPERTY()
	TOptional<EPerihelionPrism> Prism;

	/**
	 * The prism's index angle, degrees, any finite number (a turn is 360).
	 */
	UPROPERTY()
	TOptional<double> PrismAngle;

	/**
	 * The prism's rotation, degrees a second, -600 to 600; 0 holds the index.
	 */
	UPROPERTY()
	TOptional<double> PrismSpeed;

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
	TOptional<double> FramingRotation;
};
