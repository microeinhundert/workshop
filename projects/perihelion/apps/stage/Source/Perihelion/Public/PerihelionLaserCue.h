#pragma once

#include "CoreMinimal.h"

#include "PerihelionLaserCue.generated.h"

/** The laser look an answer cue calls: `ELaserCue`. */
UENUM(BlueprintType)
enum class EPerihelionLaserCue : uint8
{
	/** The wing projectors draw a flat sheet over the audience. */
	Sheet UMETA(DisplayName = "Sheet"),

	/** The upper projectors split into two fans. */
	Split UMETA(DisplayName = "Split"),

	/** No laser look: the lasers fade out under the cue. */
	Off UMETA(DisplayName = "Off"),

	/** The low projectors trace an orbit. */
	Orbit UMETA(DisplayName = "Orbit"),
};
