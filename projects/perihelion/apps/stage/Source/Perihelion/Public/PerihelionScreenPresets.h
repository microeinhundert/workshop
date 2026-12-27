#pragma once

#include "CoreMinimal.h"

#include "PerihelionScreenPreset.h"

#include "PerihelionScreenPresets.generated.h"

/**
 * Which screen presets to store: the command of `APerihelionStage::SetScreenPresets`. A name the desk holds already
 * takes the new layers, and every use of it shows them from the next frame on, each layer that keeps its name and its
 * generator carrying on from where its cycle is. Presets belong to no channel: they stay until they are removed. Remote
 * Control refuses more than the desk holds, 64, and a stack that draws more pictures a texel than one may
 * (`FPerihelionScreens`), by itself or in a use that shows it. An empty list or name counts as left out, so a preset as
 * the state reports it can be sent back.
 */
USTRUCT(BlueprintType)
struct PERIHELION_API FPerihelionScreenPresets
{
	GENERATED_BODY()

	/**
	 * The presets, stored in order, so a later one wins where two have the same name.
	 */
	UPROPERTY()
	TArray<FPerihelionScreenPreset> Presets;
};
