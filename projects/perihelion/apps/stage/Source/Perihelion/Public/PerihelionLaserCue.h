#pragma once

#include "CoreMinimal.h"

#include "PerihelionLaserCue.generated.h"

/**
 * The laser look an answer cue calls: `ELaserCue`.
 */
UENUM(BlueprintType)
enum class EPerihelionLaserCue : uint8
{
	/**
	 * A ceiling of flat sheets over the audience.
	 */
	Sheet UMETA(DisplayName = "Sheet"),

	/**
	 * Fans of beams that part from the centre line to either side.
	 */
	Split UMETA(DisplayName = "Split"),

	/**
	 * No laser look: the lasers fade out under the cue.
	 */
	Off UMETA(DisplayName = "Off"),

	/**
	 * Tunnels toward the audience.
	 */
	Orbit UMETA(DisplayName = "Orbit"),
};
