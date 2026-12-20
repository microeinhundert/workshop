#include "Surfaces/SurfaceGraph.h"

#include "Engine/Texture.h"

#include "Kernel/GeneratorContext.h"
#include "StageAssets.h"

namespace Perihelion::SurfaceGraph
{
	FMaterialValue PlanPoint(FMaterialGraph& Graph)
	{
		// The world's centimetres along x, y and z are the plan's toward the stage, across and up: the plan's metres are (y, z, -x) / 100.
		const FMaterialValue World = Graph.WorldPosition();
		const FMaterialValue AcrossUp = Graph.Mask(World, false, true, true);
		const FMaterialValue Toward = Graph.Multiply(Graph.Mask(World, true, false), Graph.Constant(-1.0f));

		return Graph.Multiply(Graph.Append(AcrossUp, Toward), Graph.Constant(0.01f));
	}

	FMaterialValue PlanFacingAudience(FMaterialGraph& Graph)
	{
		return Graph.Mask(PlanPoint(Graph), true, true);
	}

	TValueOrError<UTexture*, FString> FindTexture(FGeneratorContext& Context, const TCHAR* Name)
	{
		UTexture* const Texture = Context.Find<UTexture>(StageAssets::TexturePath(Name));

		if (!Texture)
		{
			return MakeError(FString::Printf(TEXT("The material needs the texture %s, which the SurfaceTextures step bakes and the run has not."), Name));
		}

		return MakeValue(Texture);
	}
}
