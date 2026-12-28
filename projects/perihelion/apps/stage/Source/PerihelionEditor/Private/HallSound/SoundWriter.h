#pragma once

#include "CoreMinimal.h"

namespace Perihelion
{
	class FGeneratorContext;

	/**
	 * Writes a sound asset from samples, -1 to 1, those of a frame's channels side by side. It holds them as they are
	 * (16-bit PCM, whole in memory), so the stage lays them out sample for sample.
	 */
	void WriteSound(FGeneratorContext& Context, const FString& Package, TConstArrayView<float> Samples, int32 Channels, int32 SampleRate);
}
