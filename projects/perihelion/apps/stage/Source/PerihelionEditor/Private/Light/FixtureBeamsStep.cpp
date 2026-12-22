#include "MaterialEditingLibrary.h"
#include "Materials/Material.h"
#include "Materials/MaterialExpressionSceneDepth.h"

#include "DynamicMesh/DynamicMesh3.h"
#include "Kernel/DynamicMeshAssetWriter.h"
#include "Kernel/GeneratorContext.h"
#include "Kernel/GeneratorStep.h"
#include "Kernel/MaterialAssetWriter.h"
#include "Kernel/MeshAssetWriter.h"
#include "RigLights.h"
#include "ShowParameters.h"
#include "StageHaze.h"

namespace Perihelion::FixtureBeamAssets
{
	namespace
	{
		/**
		 * The fewest sides the beam's cone is turned with: its silhouette only bounds the pixels the material integrates, so a coarse one serves. A tolerance of 0.0085 of the cone's unit radius
		 * gives at least this many (`FPlanModel::SidesFor`); the rim is sized for this count, so any finer cone holds the true one too.
		 */
		constexpr int32 BeamSides = 24;

		/** How far the cone's facets may stray from the true cone, as a share of its radius: about `BeamSides` sides. */
		constexpr double BeamTolerance = 0.0085;

		/**
		 * The light the haze scatters out of the beam toward the camera, nits (`StageBeamInScattering`). The view ray runs from the camera through the pixel to the first opaque surface, whose
		 * distance the scene's depth gives along the view's axis; the camera's world position is the pixel's less the ray to it, so every position here is in the absolute world the instance's
		 * data is in. Each pixel offsets its samples by a hash of its position and the frame, which the temporal upscaler averages into a quiet shaft.
		 */
		const TCHAR* InScattering = TEXT(R"(
			const float3 ToPixel = GetTranslatedWorldPosition(Parameters) - ResolvedView.TranslatedWorldCameraOrigin;
			const float3 Direction = normalize(ToPixel);
			const float3 Camera = Point - ToPixel;
			const float SceneDistance = SceneDepth / max(dot(Direction, ResolvedView.ViewForward), 1e-3);
			const float Jitter = PerihelionHash(Parameters.SvPosition.xy + 37.0 * float(View.StateFrameIndexMod8));
			return Intensity * StageBeamInScattering(Camera, Direction, SceneDistance, Apex, normalize(Axis), Gate.x, Gate.y, Gate.z, Time, Jitter, Densities, Anisotropy, BeamExtinction, FlatShare);
		)");

		/** The beams' material: light added over the scene, drawn whatever stands in front of the cone's faces, since the integral itself stops at the first opaque surface. */
		TValueOrError<void, FString> BuildBeam(FMaterialGraph& Graph)
		{
			UMaterial& Material = Graph.GetMaterial();
			Material.bDisableDepthTest = true;

			UMaterialExpression* const SceneDepth = UMaterialEditingLibrary::CreateMaterialExpression(&Material, UMaterialExpressionSceneDepth::StaticClass());

			const TArray<TPair<FName, FGraphValue>> Inputs = {
				{TEXT("Apex"), Graph.PerInstanceCustomData3(0, FLinearColor::Black)},
				{TEXT("Axis"), Graph.PerInstanceCustomData3(3, FLinearColor::Black)},
				{TEXT("Gate"), Graph.PerInstanceCustomData3(6, FLinearColor::Black)},
				{TEXT("Intensity"), Graph.PerInstanceCustomData3(9, FLinearColor::Black)},
				{TEXT("Point"), Graph.WorldPosition()},
				{TEXT("SceneDepth"), FGraphValue{.Graph = &Graph, .Expression = SceneDepth}},
				{TEXT("Time"), Graph.ShowScalar(ShowParameters::Time)},
				{TEXT("Densities"), Graph.Constant(StageHaze::Densities)},
				{TEXT("Anisotropy"), Graph.Constant(static_cast<float>(StageHaze::ForwardScattering))},
				{TEXT("BeamExtinction"), Graph.Constant(static_cast<float>(StageHaze::BeamExtinction))},
				{TEXT("FlatShare"), Graph.Constant(RigLights::FlatShare)},
			};
			Graph.Connect(MP_EmissiveColor, Graph.Custom(TEXT("Shaft"), CMOT_Float3, InScattering, Inputs, {TEXT("StageBeam.ush")}));

			return MakeValue();
		}

		/**
		 * The beams' mesh, as `RigLights::BeamMesh` describes it: a closed cone from its apex at the origin along +z, a metre long and round enough at its end that its flat sides hold the true
		 * cone, its faces turned inward so that from anywhere, inside or out, each ray through it draws one face.
		 */
		FPlanModel BeamCone()
		{
			const double Rim = 1.0 / FMath::Cos(UE_DOUBLE_PI / BeamSides);
			const FVector2D Profile[] = {{0.0, 0.0}, {Rim, 1.0}, {0.0, 1.0}};

			FPlanModel Model({.Tolerance = BeamTolerance, .LeastEdgeRadius = 0.003, .SegmentLength = 0.5});
			Model.Turned(FVector::ZeroVector, FVector::ZAxisVector, Profile, 0);
			Model.Reshape([](UE::Geometry::FDynamicMesh3& Editable) {
				Editable.ReverseOrientation(true);
			});
			return Model;
		}

		TValueOrError<void, FString> Write(FGeneratorContext& Context)
		{
			const FMaterialSettings Settings = {.Blend = BLEND_Additive, .ShadingModel = MSM_Unlit, .Usages = {MATUSAGE_InstancedStaticMeshes}};
			const TValueOrError<UMaterial*, FString> Material = MaterialAssetWriter::WriteGraphMaterial(Context, RigLights::BeamMaterial, Settings, &BuildBeam);

			if (Material.HasError())
			{
				return MakeError(Material.GetError());
			}

			if (TValueOrError<void, FString> Compiled = MaterialAssetWriter::Compile(TArray<UMaterialInterface*>{Material.GetValue()}); Compiled.HasError())
			{
				return Compiled;
			}

			const FPlanMesh Beam = {.Name = RigLights::BeamMesh, .Slots = {MeshAssetWriter::MaterialSlot(RigLights::BeamMaterial)}, .Settings = MeshAssetWriter::NotNanite, .Model = &BeamCone};
			return DynamicMeshAssetWriter::WriteCatalogue(Context, TEXT("Fixture beams"), MakeArrayView(&Beam, 1));
		}
	}
}

// The moving heads' beams in the haze: their material and their cone.
PERIHELION_GENERATOR_STEP(FixtureBeams, Perihelion::StepOrder::Meshes, ShowCollection)
{
	return Perihelion::FixtureBeamAssets::Write(Context);
}
