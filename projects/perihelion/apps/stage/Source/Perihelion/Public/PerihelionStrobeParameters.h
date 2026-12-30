#pragma once

#include "CoreMinimal.h"

#include "PerihelionColor.h"
#include "PerihelionStrobeMode.h"

#include "PerihelionStrobeParameters.generated.h"

/**
 * What to program on a strobe, mirroring the show model's `FStrobeState` (`ShowFrame.h`) field for field.
 * Every field is optional: a field left out keeps what the programmer held before, and a field the
 * programmer never held follows playback until it does. Remote Control refuses a command with a value
 * outside its range. However often the strobes are asked to flash, the limit on flicker plays at most three
 * flashes of the room in any second and eleven in any five (`FPerihelionStageState::MostFlashesASecond`).
 */
USTRUCT(BlueprintType)
struct PERIHELION_API FPerihelionStrobeParameters
{
	GENERATED_BODY()

	/**
	 * The dimmer of its white bar, 0 to 1; the light goes by its square, as a head's does.
	 */
	UPROPERTY()
	TOptional<double> Intensity;

	/**
	 * The dimmer of the two plates of colour beside the bar, 0 to 1, by the same curve.
	 */
	UPROPERTY()
	TOptional<double> Plates;

	/**
	 * The plates' colour. The bar is white.
	 */
	UPROPERTY()
	TOptional<FPerihelionColor> Color;

	/**
	 * Which of the bar's twelve segments are lit, a bit each, 0 to 4095, the lowest bit its house left end's.
	 */
	UPROPERTY()
	TOptional<int32> Segments;

	/**
	 * What it does with its light. A command that sets the mode starts the flashes at the moment it arrives, also where
	 * the mode is the one it had: setting `Flash` again with a rate of 0 strikes another.
	 */
	UPROPERTY()
	TOptional<EPerihelionStrobeMode> Mode;

	/**
	 * How often it flashes, flashes a second, 0 to 3; 0 flashes once.
	 */
	UPROPERTY()
	TOptional<double> Rate;

	/**
	 * How long a flash holds its full light, seconds, 0.007 to 0.65.
	 */
	UPROPERTY()
	TOptional<double> FlashSeconds;

	/**
	 * How long the light then takes to die away, seconds, 0 to 1.
	 */
	UPROPERTY()
	TOptional<double> TailSeconds;

	/**
	 * How much later the last row flashes than the first, beats, -4 to 4: a chase
	 * from the stage to the back of the hall, and under 0 from the back to the stage.
	 */
	UPROPERTY()
	TOptional<double> SpreadAlong;

	/**
	 * How much later the last column flashes than the first, beats, -4 to
	 * 4: a chase from house left to house right, and under 0 the other way.
	 */
	UPROPERTY()
	TOptional<double> SpreadAcross;

	/**
	 * The share of the field a sparkle lights at once, 0 to 0.05.
	 */
	UPROPERTY()
	TOptional<double> Density;
};
