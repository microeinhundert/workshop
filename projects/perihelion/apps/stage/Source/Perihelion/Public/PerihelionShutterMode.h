#pragma once

#include "CoreMinimal.h"

#include "PerihelionShutterMode.generated.h"

/**
 * How a moving head's shutter runs: `EShutterMode` (`ShowFrame.h`).
 */
UENUM(BlueprintType)
enum class EPerihelionShutterMode : uint8
{
	/**
	 * The shutter stands at its opening.
	 */
	Steady UMETA(DisplayName = "Steady"),

	/**
	 * It flashes at the strobe rate, even flashes.
	 */
	Strobe UMETA(DisplayName = "Strobe"),

	/**
	 * It flashes at random intervals around the strobe rate.
	 */
	RandomStrobe UMETA(DisplayName = "Random strobe"),

	/**
	 * It snaps open and closes slowly, at the strobe rate.
	 */
	PulseClose UMETA(DisplayName = "Pulse close"),

	/**
	 * It opens slowly and snaps closed, at the strobe rate.
	 */
	PulseOpen UMETA(DisplayName = "Pulse open"),
};
