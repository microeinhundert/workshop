#pragma once

#include "CoreMinimal.h"

#include "PerihelionColorPresetRemoval.generated.h"

/**
 * Which colour presets to remove: the command of `APerihelionStage::RemoveColorPresets`. What followed one keeps the
 * colour it had last, as its own, so nothing on the stage changes with the removal.
 */
USTRUCT(BlueprintType)
struct PERIHELION_API FPerihelionColorPresetRemoval
{
	GENERATED_BODY()

	/**
	 * The presets' names, each one the desk stored. Playback's `Key` and `Accent` are never removed.
	 */
	UPROPERTY()
	TArray<FString> Names;
};
