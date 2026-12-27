#pragma once

#include "CoreMinimal.h"

#include "PerihelionColorPreset.h"

#include "PerihelionColorPresets.generated.h"

/**
 * Which colour presets to store: the command of `APerihelionStage::SetColorPresets`. A name the desk holds already
 * takes the new colour, and whatever follows it shows that from the next frame on. Presets belong to no channel: they
 * stay until they are removed. Remote Control refuses playback's own names, `Key` and `Accent`, and more presets than
 * the desk holds, 64.
 */
USTRUCT(BlueprintType)
struct PERIHELION_API FPerihelionColorPresets
{
	GENERATED_BODY()

	/**
	 * The presets, stored in order, so a later one wins where two have the same name.
	 */
	UPROPERTY()
	TArray<FPerihelionColorPreset> Presets;
};
