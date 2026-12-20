#pragma once

#include "CoreMinimal.h"
#include "Templates/ValueOrError.h"

#include "Kernel/MaterialAssetWriter.h"

class UTexture;

namespace Perihelion
{
	class FGeneratorContext;

	/** The graph pieces the surface, finish and screen materials share. */
	namespace SurfaceGraph
	{
		/** The surface's point in the stage plan's metres, float3: across from the centre line, up from the deck, toward the audience. */
		FMaterialValue PlanPoint(FMaterialGraph& Graph);

		/** The plan's across and up, float2: a point of a screen that faces the audience, as the LED wall and its wings do. */
		FMaterialValue PlanFacingAudience(FMaterialGraph& Graph);

		/** The texture the `SurfaceTextures` step baked under a name; fails, saying why, where the run has not baked it. */
		TValueOrError<UTexture*, FString> FindTexture(FGeneratorContext& Context, const TCHAR* Name);
	}
}
