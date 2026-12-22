#include "Materials/Material.h"

#include "Kernel/GeneratorContext.h"
#include "Kernel/GeneratorStep.h"
#include "Kernel/MaterialAssetWriter.h"
#include "ShowParameters.h"
#include "StageHaze.h"

namespace Perihelion::StageHazeAssets
{
	namespace
	{
		/** The haze's extinction at the voxel's point of the stage plan and the show's time, per metre (`StageHazeExtinction`), scaled by the share of the design's haze in the air. */
		const TCHAR* Extinction = TEXT(R"(
			return StageHazeExtinction(StageHazePlanFromWorld(Point), Time, Densities) * Amount;
		)");

		/** The haze's material, as `StageHaze::HazeMaterial` describes it: white droplets whose extinction feeds the volume's extinction input (its subsurface colour). */
		TValueOrError<void, FString> BuildHaze(FMaterialGraph& Graph)
		{
			const TArray<TPair<FName, FGraphValue>> Inputs = {
				{TEXT("Point"), Graph.WorldPosition()},
				{TEXT("Time"), Graph.ShowScalar(ShowParameters::Time)},
				{TEXT("Densities"), Graph.Constant(StageHaze::Densities)},
				{TEXT("Amount"), Graph.Scalar(StageHaze::AmountParameter, 1.0f)},
			};
			const FGraphValue Density = Graph.Custom(TEXT("Haze"), CMOT_Float1, Extinction, Inputs, {TEXT("StageHaze.ush")});

			Graph.Connect(MP_BaseColor, Graph.Constant(FLinearColor::White));
			Graph.Connect(MP_SubsurfaceColor, Density);

			return MakeValue();
		}
	}
}

// The hall's haze: its volume material.
PERIHELION_GENERATOR_STEP(StageHaze, Perihelion::StepOrder::Materials, ShowCollection)
{
	const Perihelion::FMaterialSettings Settings = {.Domain = MD_Volume, .Blend = BLEND_Additive, .ShadingModel = MSM_DefaultLit};
	const TValueOrError<UMaterial*, FString> Material = Perihelion::MaterialAssetWriter::WriteGraphMaterial(Context, Perihelion::StageHaze::HazeMaterial, Settings, &Perihelion::StageHazeAssets::BuildHaze);

	if (Material.HasError())
	{
		return MakeError(Material.GetError());
	}

	return Perihelion::MaterialAssetWriter::Compile(TArray<UMaterialInterface*>{Material.GetValue()});
}
