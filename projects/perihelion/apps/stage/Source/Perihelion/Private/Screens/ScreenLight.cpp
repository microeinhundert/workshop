#include "Screens/ScreenLight.h"

namespace Perihelion::ScreenText
{
// The numbers of the text are HLSL's floats, which C++ reads as doubles.
#pragma clang diagnostic push
#pragma clang diagnostic ignored "-Wimplicit-float-conversion"
#pragma clang diagnostic ignored "-Wshorten-64-to-32"
#include "StageCrossing.ush"
#include "StageLayer.ush"
// The layers' text stands on every generator's, and those on the layer's.
#include "StageGeneratorsBars.ush"
#include "StageGeneratorsFlashes.ush"
#include "StageGeneratorsGlitches.ush"
#include "StageGeneratorsGradients.ush"
#include "StageGeneratorsLines.ush"
#include "StageGeneratorsOrganic.ush"
#include "StageGeneratorsParticles.ush"
#include "StageGeneratorsPatterns.ush"
#include "StageGeneratorsTunnels.ush"
#include "StageGeneratorsWaves.ush"
#include "StageScreenGenerators.ush"
#include "StageScreenLayer.ush"
#pragma clang diagnostic pop
}

namespace Perihelion::ScreenLight
{
	using namespace ScreenText;

	FLinearColor ColorAt(const TConstArrayView<FStageScreenLayer> Layers, const FStageFaceMap& Face, const FVector2D& Within)
	{
		const FStagePicturePoint Point = StageFacePoint(Face, float2(Within.X, Within.Y));
		float3 Color;

		for (const FStageScreenLayer& Layer : Layers)
		{
			if (Layer.Level > 0.0f)
			{
				Color = StageBlended(Color, StageLayerColour(Point, Layer, Face.Phase), Layer.Blend, Layer.Level);
			}
		}

		return FLinearColor(Color.x, Color.y, Color.z);
	}

	FLinearColor ColorAt(const FScreenUseDrawing& Use, const FStageFaceMap& Face, const FVector2D& Within)
	{
		FLinearColor Color = ColorAt(Use.Layers, Face, Within);

		if (Use.Crossed > 0.0f)
		{
			const float2 Place = StageFacePoint(Face, float2(Within.X, Within.Y)).Place;
			const FStageCrossing Shares = StageCrossingAt(Use.Crossing, Use.Crossed, Place, Face.Aspect);
			Color = Color * Shares.From + ColorAt(Use.NextLayers, Face, Within) * Shares.To;
		}

		return FLinearColor(FMath::Clamp(Color.R, 0.0f, 1.0f), FMath::Clamp(Color.G, 0.0f, 1.0f), FMath::Clamp(Color.B, 0.0f, 1.0f));
	}
}
