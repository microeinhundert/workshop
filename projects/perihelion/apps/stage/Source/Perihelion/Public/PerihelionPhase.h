#pragma once

#include "CoreMinimal.h"

#include "PerihelionPhase.generated.h"

/**
 * What the stage plays.
 */
UENUM(BlueprintType)
enum class EPerihelionPhase : uint8
{
	/**
	 * The show, on its timeline.
	 */
	Show,

	/**
	 * The opening before it, which runs on a clock of its own and ends on the show's first beat.
	 */
	Opening,
};
