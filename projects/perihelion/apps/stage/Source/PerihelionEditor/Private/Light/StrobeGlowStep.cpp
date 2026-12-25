#include "MaterialEditingLibrary.h"
#include "Materials/Material.h"
#include "Materials/MaterialExpressionSceneDepth.h"

#include "DynamicMesh/DynamicMesh3.h"
#include "Kernel/DynamicMeshAssetWriter.h"
#include "Kernel/GeneratorContext.h"
#include "Kernel/GeneratorStep.h"
#include "Kernel/MaterialAssetWriter.h"
#include "Kernel/MeshAssetWriter.h"
#include "Light/SmokeExpressions.h"
#include "ShowParameters.h"
#include "StageHaze.h"
#include "StrobeField.h"

namespace Perihelion::StrobeGlowAssets
{
	namespace
	{
		/**
		 * The luminance of the glow, nits (`StageStrobeGlow`), and of the lens's line of the bar in it
		 * (`StageStrobeFlare`). The view ray runs from the camera through the pixel to
		 * the first opaque surface, whose distance the scene's depth gives along the view's axis; the camera's world
		 * position is the pixel's less the ray to it, as the instance's data is in the world.
		 */
		const TCHAR* Luminance = TEXT(R"hlsl(
			const float3 ToPixel = GetTranslatedWorldPosition(Parameters) - ResolvedView.TranslatedWorldCameraOrigin;
			const float3 Ray = normalize(ToPixel);
			const float3 Camera = Point - ToPixel;
			FStageStrobeSight Sight;
			Sight.Camera = StageHazePlanFromWorld(Camera);
			Sight.Direction = StageHazePlanFromWorld(100.0 * Ray);
			Sight.SceneDistance = SceneDepth * 0.01 / max(dot(Ray, ResolvedView.ViewForward), 1e-3);
			Sight.FogCell = StageStrobeFogCell(dot(Face - Camera, ResolvedView.ViewForward));
			Sight.Densities = Densities;
			Sight.Jitter = PerihelionHash(Parameters.SvPosition.xy + 37.0 * float(View.StateFrameIndexMod8));
			Sight.SmokeInView = InSight;
			const float3 Lamp = StageHazePlanFromWorld(Face);
			return StageStrobeGlow(Lamp, Bar, Plates, Sight) + StageStrobeFlare(Lamp, Bar, BarSize, Sight);
		)hlsl");

		/**
		 * The material: light added over the scene, drawn whatever stands in front of the box's faces, since the light
		 * itself stops at the first opaque surface.
		 */
		TValueOrError<void, FString> BuildGlow(FMaterialGraph& Graph, const SmokeExpressions::FTargets& Smoke)
		{
			UMaterial& Material = Graph.GetMaterial();
			Material.bDisableDepthTest = true;
			// The light dims itself by the haze in front of it.
			Material.bUseTranslucencyVertexFog = false;

			UMaterialExpression* const SceneDepth = UMaterialEditingLibrary::CreateMaterialExpression(&Material, UMaterialExpressionSceneDepth::StaticClass());
			TArray<TPair<FName, FGraphValue>> Inputs = {
				{TEXT("Face"), Graph.PerInstanceCustomData3(StrobeField::GlowFaceData, FLinearColor::Black)},
				{TEXT("Bar"), Graph.PerInstanceCustomData3(StrobeField::GlowBarData, FLinearColor::Black)},
				{TEXT("Plates"), Graph.PerInstanceCustomData3(StrobeField::GlowPlatesData, FLinearColor::Black)},
				{TEXT("BarSize"), Graph.Append(Graph.Constant(StrobeField::BarWidth), Graph.Constant(StrobeField::BarDepth))},
				{TEXT("Point"), Graph.WorldPosition()},
				{TEXT("SceneDepth"), FGraphValue{.Graph = &Graph, .Expression = SceneDepth}},
				{TEXT("Densities"), Graph.Constant(StageHaze::Densities) * Graph.ShowScalar(ShowParameters::Haze)},
			};
			Inputs.Append(SmokeExpressions::Inputs(Graph, Smoke));
			Graph.Connect(MP_EmissiveColor, Graph.Custom(TEXT("Luminance"), CMOT_Float3, FString(SmokeExpressions::Prologue) + Luminance, Inputs, {TEXT("PerihelionCommon.ush"), TEXT("StageStrobeGlow.ush")}));

			return MakeValue();
		}

		/**
		 * The mesh, as `StrobeField::GlowMesh` describes it: a little wider than the glow, so its bevels cut none off.
		 */
		FPlanModel GlowBox()
		{
			const double Width = 2.02 * StrobeLayout::StrobeGlowReach;
			FPlanModel Model = FPlanModel::ForStructure();
			Model.Block(FVector::ZeroVector, FVector(Width), 0.0, 0);
			Model.Reshape([](UE::Geometry::FDynamicMesh3& Editable) {
				Editable.ReverseOrientation(true);
			});

			return Model;
		}

		/**
		 * Writes both.
		 */
		TValueOrError<void, FString> Write(FGeneratorContext& Context)
		{
			const TValueOrError<SmokeExpressions::FTargets, FString> Smoke = SmokeExpressions::Find(Context);

			if (Smoke.HasError())
			{
				return MakeError(Smoke.GetError());
			}

			const FMaterialSettings Settings = {.Blend = BLEND_Additive, .ShadingModel = MSM_Unlit, .Usages = {MATUSAGE_InstancedStaticMeshes}};
			const TValueOrError<UMaterial*, FString> Material = MaterialAssetWriter::WriteGraphMaterial(Context, StrobeField::GlowMaterial, Settings, [&Smoke](FMaterialGraph& Graph) {
				return BuildGlow(Graph, Smoke.GetValue());
			});

			if (Material.HasError())
			{
				return MakeError(Material.GetError());
			}

			if (TValueOrError<void, FString> Compiled = MaterialAssetWriter::Compile(TArray<UMaterialInterface*>{Material.GetValue()}); Compiled.HasError())
			{
				return Compiled;
			}

			const FPlanMesh Glow = {.Name = StrobeField::GlowMesh, .Slots = {MeshAssetWriter::MaterialSlot(StrobeField::GlowMaterial)}, .Settings = MeshAssetWriter::NotNanite, .Model = &GlowBox};

			return DynamicMeshAssetWriter::WriteCatalogue(Context, TEXT("Strobe glow"), MakeArrayView(&Glow, 1));
		}
	}
}

/**
 * The glow of the haze right before the roof's strobes: its material and the box it is drawn with.
 */
PERIHELION_GENERATOR_STEP(StrobeGlow, Perihelion::StepOrder::Meshes, ShowCollection, SmokeTargets)
{
	return Perihelion::StrobeGlowAssets::Write(Context);
}
