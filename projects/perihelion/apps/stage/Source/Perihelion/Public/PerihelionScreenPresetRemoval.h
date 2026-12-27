#pragma once

#include "CoreMinimal.h"

#include "PerihelionScreenPresetRemoval.generated.h"

/**
 * Which screen presets to remove: the command of `APerihelionStage::RemoveScreenPresets`. What showed one keeps the
 * layers it had last, as its own, so nothing on the stage changes with the removal.
 */
USTRUCT(BlueprintType)
struct PERIHELION_API FPerihelionScreenPresetRemoval
{
	GENERATED_BODY()

	/**
	 * The presets' names, each one the desk holds.
	 */
	UPROPERTY()
	TArray<FString> Names;
};
