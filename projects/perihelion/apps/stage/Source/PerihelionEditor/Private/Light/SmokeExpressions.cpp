#include "Light/SmokeExpressions.h"

#include "Engine/Texture.h"

#include "Kernel/GeneratorContext.h"
#include "ShowParameters.h"
#include "StageAssets.h"
#include "StageSmoke.h"

namespace Perihelion::SmokeExpressions
{
	TValueOrError<FTargets, FString> Find(FGeneratorContext& Context)
	{
		const FTargets Targets = {.OnLights = Context.Find<UTexture>(StageAssets::TexturePath(StageSmoke::OnLightsTarget)), .InView = Context.Find<UTexture>(StageAssets::TexturePath(StageSmoke::InViewTarget))};

		if (!Targets.OnLights || !Targets.InView)
		{
			return MakeError(FString::Printf(TEXT("What shines in the air needs the smoke's targets %s and %s, which their step writes."), StageSmoke::OnLightsTarget, StageSmoke::InViewTarget));
		}

		return MakeValue(Targets);
	}

	TArray<TPair<FName, FGraphValue>> Inputs(FMaterialGraph& Graph, const FTargets& Targets)
	{
		return {
			{TEXT("HasSmoke"), Graph.ShowScalar(ShowParameters::Smoke)},
			{TEXT("SmokeOnLights"), Graph.TextureObject(*Targets.OnLights)},
			{TEXT("SmokeInView"), Graph.TextureObject(*Targets.InView)},
		};
	}

	FGraphValue Clear(FMaterialGraph& Graph, const FTargets& Targets)
	{
		const FString Body = FString(Prologue) + TEXT("return StageSmokeKept(InSight, 0.01 * length(GetTranslatedWorldPosition(Parameters) - ResolvedView.TranslatedWorldCameraOrigin));");
		return Graph.Custom(TEXT("SmokeBefore"), CMOT_Float1, Body, Inputs(Graph, Targets), {TEXT("StageSmoke.ush")});
	}
}
