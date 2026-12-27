#pragma once

#include "CoreMinimal.h"

#include "PerihelionScreenDrawingRemoval.generated.h"

/**
 * Which drawings to remove: the command of `APerihelionStage::RemoveScreenDrawings`. No later command can name one, but
 * the presets and the uses that do keep it, so nothing on the stage changes with the removal.
 */
USTRUCT(BlueprintType)
struct PERIHELION_API FPerihelionScreenDrawingRemoval
{
	GENERATED_BODY()

	/**
	 * The drawings' names, each one the desk holds.
	 */
	UPROPERTY()
	TArray<FString> Names;
};
