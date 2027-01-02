#pragma once

#include "CoreMinimal.h"

#include "PerihelionFlashForecast.h"

#include "PerihelionAnswer.generated.h"

/**
 * What the stage answers to a command that programs lights which can flash the room: whether it plays them as asked.
 */
USTRUCT(BlueprintType)
struct PERIHELION_API FPerihelionAnswer
{
	GENERATED_BODY()

	/**
	 * The forecast for the whole room with the command in it. It is final where no picture the programmer has on the
	 * LED panels moves and no loaded score plays, and `Looking` otherwise: the state then tells what the stage finds.
	 */
	UPROPERTY()
	EPerihelionFlashForecast FlashForecast = EPerihelionFlashForecast::NoneHeldBack;
};
