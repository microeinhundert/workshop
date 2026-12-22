#include "Materials/Material.h"

#include "Kernel/DynamicMeshAssetWriter.h"
#include "Kernel/GeneratorContext.h"
#include "Kernel/GeneratorStep.h"
#include "Kernel/MaterialAssetWriter.h"
#include "Kernel/MeshAssetWriter.h"
#include "LaserBeams.h"
#include "ShowParameters.h"
#include "StageHaze.h"
#include "StageSpace.h"

namespace Perihelion::LaserBeamAssets
{
	namespace
	{
		/** The sides of the beam's rod: on screen a beam is a pixel or two wide, so six sides round it. */
		constexpr int32 BeamSides = 6;

		/** The narrowest a beam is drawn, its radius in pixels: a hair under one pixel across, which the temporal upscaler's jitter still draws as an unbroken line. */
		constexpr float NarrowestRadiusInPixels = 0.35f;

		/** How much of a landing spot's light the hall's dark paint throws back. */
		constexpr float SurfaceReflectance = 0.08f;

		/** The radius an instance is drawn with where it lies at a distance from the camera, centimetres: its own, or the narrowest on screen where that is thinner. */
		const TCHAR* DrawnRadius = TEXT(R"(
			const float Distance = length(GetTranslatedWorldPosition(Parameters) - ResolvedView.TranslatedWorldCameraOrigin);
			return max(Radius, NarrowestRadiusInPixels * 2.0 * Distance / (View.ViewToClip[1][1] * View.ViewSizeAndInvSize.y));
		)");

		/**
		 * The luminance an instance shows, nits. A beam: the light the haze scatters out of it toward the camera, its flux times the haze's scattering coefficient where it passes
		 * (`StageHazeExtinction`, the same haze the moving heads' shafts cross) times the Henyey-Greenstein phase at the angle between the beam and the view, over the width it is drawn with. A
		 * pencil of laser light crosses so few droplets that it glints where one drifts through it: fine, fast flecks along it, stronger in the denser sheets of haze. A landing spot: the flux the
		 * paint throws back, spread over the spot as drawn.
		 */
		const TCHAR* Luminance = TEXT(R"(
			const float3 ToCamera = normalize(ResolvedView.TranslatedWorldCameraOrigin - GetTranslatedWorldPosition(Parameters));
			const float CosAngle = dot(Along, ToCamera);
			const float G2 = Anisotropy * Anisotropy;
			const float Phase = (1.0 - G2) / (4.0 * PI * pow(1.0 + G2 - 2.0 * Anisotropy * CosAngle, 1.5));
			const float DrawnMetres = Drawn * 0.01;
			const float Position = dot(Point, Along) * 0.01;
			const float Scattering = StageHazeExtinction(StageHazePlanFromWorld(Point), Time, Densities);
			const float Fleck = StageHazeNoise(float2(Position * 9.0, Time * 11.0)) * StageHazeNoise(float2(Position * 23.0 + 5.0, -Time * 17.0));
			const float Glint = 0.4 + 6.0 * Fleck * Fleck;
			const float3 Beam = Flux * Scattering * Phase * Glint / (2.0 * DrawnMetres);
			const float3 Spot = Flux * Reflectance / (PI * PI * DrawnMetres * DrawnMetres);
			return lerp(Beam, Spot, Kind);
		)");

		/** The beam's material: light added over the scene, as `LaserBeams::BeamMaterial` describes it. */
		TValueOrError<void, FString> BuildBeam(FMaterialGraph& Graph)
		{
			const FGraphValue Flux = Graph.PerInstanceCustomData3(0, FLinearColor::Black);
			const FGraphValue Along = Graph.PerInstanceCustomData3(3, FLinearColor::Black);
			const FGraphValue Kind = Graph.Mask(Graph.PerInstanceCustomData3(4, FLinearColor::Black), false, false, true);
			const float Beam = static_cast<float>(LaserBeams::BeamRadius * StageSpace::CentimetresPerMetre);
			const float Spot = static_cast<float>(LaserBeams::SpotRadius * StageSpace::CentimetresPerMetre);
			const FGraphValue Radius = Graph.Lerp(Graph.Constant(Beam), Graph.Constant(Spot), Kind);
			const FGraphValue Drawn = Graph.Custom(TEXT("DrawnRadius"), CMOT_Float1, DrawnRadius, {{TEXT("Radius"), Radius}, {TEXT("NarrowestRadiusInPixels"), Graph.Constant(NarrowestRadiusInPixels)}}, {});

			// The rod's sides face away from its axis, so each vertex moves out along its normal to the radius it is drawn with.
			const FGraphValue Outward = Graph.Custom(TEXT("Outward"), CMOT_Float3, TEXT("return normalize(Parameters.TangentToWorld[2]);"), {}, {});
			Graph.Connect(MP_WorldPositionOffset, Outward * (Drawn - Radius));

			const TArray<TPair<FName, FGraphValue>> Inputs = {
				{TEXT("Flux"), Flux},
				{TEXT("Along"), Along},
				{TEXT("Kind"), Kind},
				{TEXT("Drawn"), Drawn},
				{TEXT("Point"), Graph.WorldPosition()},
				{TEXT("Time"), Graph.ShowScalar(ShowParameters::Time)},
				{TEXT("Densities"), Graph.Constant(StageHaze::Densities)},
				{TEXT("Anisotropy"), Graph.Constant(static_cast<float>(StageHaze::ForwardScattering))},
				{TEXT("Reflectance"), Graph.Constant(SurfaceReflectance)},
			};
			Graph.Connect(MP_EmissiveColor, Graph.Custom(TEXT("Luminance"), CMOT_Float3, Luminance, Inputs, {TEXT("StageHaze.ush")}));

			return MakeValue();
		}

		/** The beam's mesh: a rod a metre long and a metre round from the plan's origin along +z, drawn with the beam's material. */
		FPlanModel BeamRod()
		{
			FPlanModel Model = FPlanModel::ForStructure();
			Model.Rod(FVector::ZeroVector, FVector(0.0, 0.0, 1.0), 1.0, 0, BeamSides);
			return Model;
		}

		TValueOrError<void, FString> Write(FGeneratorContext& Context)
		{
			const FMaterialSettings Settings = {.Blend = BLEND_Additive, .ShadingModel = MSM_Unlit, .Usages = {MATUSAGE_InstancedStaticMeshes}};
			const TValueOrError<UMaterial*, FString> Material = MaterialAssetWriter::WriteGraphMaterial(Context, LaserBeams::BeamMaterial, Settings, &BuildBeam);

			if (Material.HasError())
			{
				return MakeError(Material.GetError());
			}

			if (TValueOrError<void, FString> Compiled = MaterialAssetWriter::Compile(TArray<UMaterialInterface*>{Material.GetValue()}); Compiled.HasError())
			{
				return Compiled;
			}

			const FPlanMesh Beam = {.Name = LaserBeams::BeamMesh, .Slots = {MeshAssetWriter::MaterialSlot(LaserBeams::BeamMaterial)}, .Settings = MeshAssetWriter::NotNanite, .Model = &BeamRod};
			return DynamicMeshAssetWriter::WriteCatalogue(Context, TEXT("Laser beams"), MakeArrayView(&Beam, 1));
		}
	}
}

// The lasers' beam: its material and its rod.
PERIHELION_GENERATOR_STEP(LaserBeams, Perihelion::StepOrder::Meshes, ShowCollection)
{
	return Perihelion::LaserBeamAssets::Write(Context);
}
