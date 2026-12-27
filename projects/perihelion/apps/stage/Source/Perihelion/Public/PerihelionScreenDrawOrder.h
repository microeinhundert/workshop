#pragma once

#include "CoreMinimal.h"

#include "PerihelionScreenDrawOrder.generated.h"

/**
 * In which order the lines of a drawing on the screens are drawn: `EScreenDrawOrder`.
 */
UENUM(BlueprintType)
enum class EPerihelionScreenDrawOrder : uint8
{
	/**
	 * All at once.
	 */
	Together,

	/**
	 * One after the other, as the file has them.
	 */
	InTurn UMETA(DisplayName = "InTurn"),
};
