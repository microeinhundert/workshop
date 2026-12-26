#pragma once

#include "CoreMinimal.h"

#include "PerihelionScreenCrossingStart.generated.h"

/**
 * When a crossing begins, on the show's clock.
 */
UENUM(BlueprintType)
enum class EPerihelionScreenCrossingStart : uint8
{
	/**
	 * With the command.
	 */
	Now,

	/**
	 * On the next beat.
	 */
	Beat,

	/**
	 * On the next bar, four beats.
	 */
	Bar,

	/**
	 * On the next phrase, four bars.
	 */
	Phrase,
};
