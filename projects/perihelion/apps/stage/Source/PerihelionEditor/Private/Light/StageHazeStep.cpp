#include "Engine/Texture.h"
#include "Materials/Material.h"

#include "Kernel/GeneratorContext.h"
#include "Kernel/GeneratorStep.h"
#include "Kernel/MaterialAssetWriter.h"
#include "ShowParameters.h"
#include "StageAssets.h"
#include "StageHaze.h"

namespace Perihelion::StageHazeAssets
{
	namespace
	{
		/**
		 * The haze's extinction at the voxel's point of the stage plan and the show's time, per metre: the haze there
		 * (`StageHazeExtinction`) times the mist in it (`StageHazeMist`), scaled by the share of the design's haze in
		 * the air. A cell of the fog is taken as half a metre across, about its size where the hall is seen from the
		 * floor.
		 */
		const TCHAR* Extinction = TEXT(R"(
			const float3 Plan = StageHazePlanFromWorld(Point);
			return StageHazeExtinction(Plan, Time, Densities) * StageHazeMist(Air, AirSampler, Plan, Time, 0.5, Mist) * Amount;
		)");

		/**
		 * The haze's material, as `StageHaze::HazeMaterial` describes it: white droplets whose extinction feeds the
		 * volume's extinction input (its subsurface colour).
		 */
		TValueOrError<void, FString> BuildHaze(FMaterialGraph& Graph, UTexture& Air)
		{
			const TArray<TPair<FName, FGraphValue>> Inputs = {
				{TEXT("Point"), Graph.WorldPosition()},
				{TEXT("Time"), Graph.ShowScalar(ShowParameters::Time)},
				{TEXT("Mist"), Graph.ShowScalar(ShowParameters::Mist)},
				{TEXT("Air"), Graph.TextureObject(Air)},
				{TEXT("Densities"), Graph.Constant(StageHaze::Densities)},
				{TEXT("Amount"), Graph.Scalar(StageHaze::AmountParameter, 1.0f)},
			};
			const FGraphValue Density = Graph.Custom(TEXT("Haze"), CMOT_Float1, Extinction, Inputs, {TEXT("StageHaze.ush")});

			Graph.Connect(MP_BaseColor, Graph.Constant(FLinearColor::White));
			Graph.Connect(MP_SubsurfaceColor, Density);

			return MakeValue();
		}

		/**
		 * Writes and compiles the haze's material.
		 */
		TValueOrError<void, FString> Write(FGeneratorContext& Context)
		{
			UTexture* const Air = Context.Find<UTexture>(StageAssets::TexturePath(StageHaze::AirTexture));

			if (!Air)
			{
				return MakeError(FString::Printf(TEXT("The haze needs the hall's air %s, which the air's step writes."), StageHaze::AirTexture));
			}

			const FMaterialSettings Settings = {.Domain = MD_Volume, .Blend = BLEND_Additive, .ShadingModel = MSM_DefaultLit};
			const TValueOrError<UMaterial*, FString> Material = MaterialAssetWriter::WriteGraphMaterial(Context, StageHaze::HazeMaterial, Settings, [Air](FMaterialGraph& Graph) {
				return BuildHaze(Graph, *Air);
			});

			if (Material.HasError())
			{
				return MakeError(Material.GetError());
			}

			return MaterialAssetWriter::Compile(TArray<UMaterialInterface*>{Material.GetValue()});
		}
	}
}

/**
 * The hall's haze: its volume material.
 */
PERIHELION_GENERATOR_STEP(StageHaze, Perihelion::StepOrder::Materials, ShowCollection, StageAir)
{
	return Perihelion::StageHazeAssets::Write(Context);
}
