#include "Engine/Texture.h"
#include "Materials/Material.h"

#include "Kernel/GeneratorContext.h"
#include "Kernel/GeneratorStep.h"
#include "Kernel/MaterialAssetWriter.h"
#include "ShowParameters.h"
#include "StageAssets.h"
#include "StageHaze.h"
#include "VenueLayout.h"

namespace Perihelion::StageHazeAssets
{
	namespace
	{
		/**
		 * The haze's extinction at the voxel's point of the stage plan and the show's time, per metre: the haze there
		 * (`StageHazeMean`) times the folds in it (`StageHazeFolds`), scaled by the share of the design's haze in the
		 * air. A cell of the fog is taken as half a metre across, about its size where the hall is seen from the floor.
		 */
		const TCHAR* Extinction = TEXT(R"hlsl(
			const float3 Plan = StageHazePlanFromWorld(Point);
			return StageHazeMean(Plan, Densities) * StageHazeFolds(Air, AirSampler, Plan, Time, 0.5, Mist) * Amount;
		)hlsl");

		/**
		 * What the haze gives of its own at that point: the light
		 * of the screens beside it, by how dense it hangs there.
		 */
		const TCHAR* Glow = TEXT(R"hlsl(
			const float3 Plan = StageHazePlanFromWorld(Point);
			const float3 OutThere = float3(abs(Plan.x), Plan.yz);
			const float OnWall = StageHazeBeside(Plan, WallFrom, WallTo, WallHeight, WallReach);
			const float OnWings = StageHazeBeside(OutThere, WingsFrom, WingsTo, WingHeight, WingReach) * (Plan.x < 0.0 ? LeftShare : 1.0);
			return Density * (OnWall * WallGlow + OnWings * WingGlow);
		)hlsl");

		/**
		 * The middle of a panel's foot in the stage plan.
		 */
		FVector FootOf(const VenueLayout::FPanel& Panel)
		{
			return Panel.Centre - FVector(0.0, Panel.Height / 2.0, 0.0);
		}

		/**
		 * A place in the stage plan as a constant of the graph.
		 */
		FGraphValue Place(FMaterialGraph& Graph, const FVector& At)
		{
			return Graph.Constant(FLinearColor(At));
		}

		/**
		 * The haze's material, as `StageHaze::HazeMaterial` describes it: white droplets
		 * whose extinction feeds the volume's extinction input (its subsurface colour).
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

			const VenueLayout::FPanel Wall = VenueLayout::LedWall();
			const FVector HalfWall(Wall.Width / 2.0, 0.0, 0.0);
			// The right wings, inside out, which the left ones mirror.
			const TConstArrayView<VenueLayout::FPanel> Right = VenueLayout::Wings().Right(VenueLayout::Wings().Num() / 2);
			const TArray<TPair<FName, FGraphValue>> GlowInputs = {
				{TEXT("Point"), Graph.WorldPosition()},
				{TEXT("Density"), Density},
				{TEXT("WallFrom"), Place(Graph, FootOf(Wall) - HalfWall)},
				{TEXT("WallTo"), Place(Graph, FootOf(Wall) + HalfWall)},
				{TEXT("WallHeight"), Graph.Constant(Wall.Height)},
				{TEXT("WallReach"), Graph.Constant(StageHaze::WallGlowReach)},
				{TEXT("WallGlow"), Graph.Colour(StageHaze::WallGlowParameter, FLinearColor::Black)},
				{TEXT("WingsFrom"), Place(Graph, FootOf(Right[0]))},
				{TEXT("WingsTo"), Place(Graph, FootOf(Right.Last()))},
				{TEXT("WingHeight"), Graph.Constant(Right.Last().Height)},
				{TEXT("WingReach"), Graph.Constant(StageHaze::WingGlowReach)},
				{TEXT("WingGlow"), Graph.Colour(StageHaze::WingGlowParameter, FLinearColor::Black)},
				{TEXT("LeftShare"), Graph.Scalar(StageHaze::LeftGlowParameter, 1.0f)},
			};
			Graph.Connect(MP_EmissiveColor, Graph.Custom(TEXT("Glow"), CMOT_Float3, Glow, GlowInputs, {TEXT("StageHaze.ush")}));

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
