#pragma once

#include "CoreMinimal.h"

#include "PerihelionAnswer.generated.h"

/**
 * What the stage answers to a command that programs lights which can flash the room: whether it plays them as asked.
 */
USTRUCT(BlueprintType)
struct PERIHELION_API FPerihelionAnswer
{
	GENERATED_BODY()

	/**
	 * Whether the limit on flicker leaves out a flash of what the stage is asked for now, looked ahead over the next
	 * five seconds as if nothing else changed: it plays at most three flashes of the room in any second and five in any
	 * five, and holds a light that was switched on too soon until the room may brighten again.
	 */
	UPROPERTY()
	bool bIsFlickerLimited = false;
};
