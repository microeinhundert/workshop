#pragma once

#include "CoreMinimal.h"
#include "Templates/ValueOrError.h"

#include "Kernel/MaterialGraph.h"

class UTexture;

namespace Perihelion
{
	class FGeneratorContext;
}

/**
 * Wires the smoke machines' smoke (`Shaders/StageSmoke.ush`) into the material of anything that shines in the air, so
 * its HLSL knows whether there is any (`bHasSmoke`), what of it stands before the camera along the pixel's ray
 * (`InSight`) and what it lets through of every light's rays (`SmokeOnLights`):
 *
 *     Inputs.Append(SmokeExpressions::Inputs(Graph, Targets));
 *     Graph.Custom(TEXT("Shaft"), CMOT_Float3, FString(SmokeExpressions::Prologue) + Body, Inputs, {TEXT("StageBeam.ush")});
 *
 * The step that writes the material names `SmokeTargets` among the steps it needs.
 */
namespace Perihelion::SmokeExpressions
{
	/**
	 * The textures the smoke's pass writes and these materials read.
	 */
	struct FTargets
	{
		/**
		 * What the smoke lets through of every light's rays.
		 */
		UTexture* OnLights = nullptr;

		/**
		 * What it lets the camera see along each pixel's ray.
		 */
		UTexture* InView = nullptr;
	};

	/**
	 * The targets as the Generator wrote them; fails, naming them, where it has not.
	 */
	TValueOrError<FTargets, FString> Find(FGeneratorContext& Context);

	/**
	 * What the prologue reads: the show's word that there is smoke, and both textures.
	 */
	TArray<TPair<FName, FGraphValue>> Inputs(FMaterialGraph& Graph, const FTargets& Targets);

	/**
	 * The HLSL that stands before the expression's own.
	 */
	inline constexpr const TCHAR* Prologue = TEXT(R"hlsl(
		const bool bHasSmoke = HasSmoke > 0.5;
		const FStageSmokeRun InSight = StageSmokeInView(bHasSmoke, SmokeInView, int2(Parameters.SvPosition.xy) - int2(ResolvedView.ViewRectMin.xy));
	)hlsl");

	/**
	 * The share of a surface's own light that the smoke before it lets through to the camera, for a material that glows
	 * where it stands: a flame, a spark.
	 */
	FGraphValue Clear(FMaterialGraph& Graph, const FTargets& Targets);
}
