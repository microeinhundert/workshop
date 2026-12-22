#include "Engine/Texture2D.h"
#include "MaterialEditingLibrary.h"
#include "Materials/Material.h"
#include "Materials/MaterialExpressionSceneDepth.h"
#include "Materials/MaterialExpressionTextureObjectParameter.h"

#include "DynamicMesh/DynamicMesh3.h"
#include "Kernel/DynamicMeshAssetWriter.h"
#include "Kernel/GeneratorContext.h"
#include "Kernel/GeneratorStep.h"
#include "Kernel/MaterialAssetWriter.h"
#include "Kernel/MeshAssetWriter.h"
#include "LaserBeams.h"
#include "ShowParameters.h"
#include "StageHaze.h"
#include "Surfaces/PeriodicNoise.h"
#include "Surfaces/TextureBaker.h"

namespace Perihelion::LaserBeamAssets
{
	namespace
	{
		/**
		 * How much of a beam's light the hall and the rig throw back where it lands: dark paint and powder-coated steel.
		 */
		constexpr float SurfaceReflectance = 0.08f;

		/**
		 * The projector's window as a watcher sees it glow: its radius (metres), the share of the beam its dusty glass scatters and how far
		 * forward (the anisotropy of its phase function). Estimates: a clean window scatters a few thousandths, a touring one about a
		 * hundredth, most of it within some tens of degrees of the beam; a luminance meter beside a running projector would settle them.
		 */
		const FLinearColor Window(0.012f, 0.01f, 0.8f);

		/**
		 * The size of the baked smoke's tile, metres: a texel is 4 mm, under what a pixel spans of a sheet a few metres off.
		 */
		constexpr double SmokeMetres = 4.0;

		/**
		 * How dense smoke is at a point of its tile: noise carried three times along swirls of its own, each finer than the last, as moving
		 * air folds smoke into threads and curls. Every part of it repeats with the tile, so the folded field does too.
		 */
		float SmokeAt(const FVector2D& Point)
		{
			const auto Swirled = [](const FVector2D& At, const int32 Period, const uint32 Seed, const double Reach) {
				return At + Reach * FVector2D(PeriodicNoise::Fractal(At, {Period, Period}, 2, Seed) - 0.5, PeriodicNoise::Fractal(At, {Period, Period}, 2, Seed + 50) - 0.5);
			};

			const FVector2D Folded = Swirled(Swirled(Swirled(Point, 3, 503, 0.4), 6, 521, 0.18), 13, 547, 0.06);
			const float Body = PeriodicNoise::Fractal(Folded, {4, 4}, 6, 541);
			// A thread runs where a field crosses its middle: a thin bright line, folded with the air.
			const float Thread = FMath::Exp(-FMath::Square(PeriodicNoise::Fractal(Folded, {11, 11}, 4, 563) - 0.5f) / 0.006f);

			return 1.1f * Body + 0.16f * Thread;
		}

		/**
		 * The smoke a sheet of laser light cuts through, one mask of 4 mm texels, moved to a mean of a half so the light it varies keeps
		 * its amount.
		 */
		FTexturePattern SmokePattern()
		{
			constexpr int32 Samples = 96;
			float Sum = 0.0f;

			for (int32 Row = 0; Row < Samples; ++Row)
			{
				for (int32 Column = 0; Column < Samples; ++Column)
				{
					Sum += SmokeAt(FVector2D(Column + 0.5, Row + 0.5) / Samples);
				}
			}

			return {.Name = TEXT("T_LaserSmoke"), .Width = 1024, .Height = 1024, .Content = ETextureContent::Mask, .Supersampling = 1, .Value = [Shift = 0.5f - Sum / (Samples * Samples)](const FVector2D Point) {
				return FLinearColor(FMath::Clamp(SmokeAt(Point) + Shift, 0.0f, 1.0f), 0.0f, 0.0f);
			}};
		}

		/**
		 * Where a corner of the unit box goes, as an offset from where the instance puts it (centimetres), so the box holds its stretch of
		 * light and little else (`StageLaserCorner`).
		 */
		const TCHAR* CornerOffset = TEXT(R"(
			const float3 World = GetTranslatedWorldPosition(Parameters);
			const float3 Camera = (ResolvedView.TranslatedWorldCameraOrigin - World + Point - Aperture) * 0.01;
			const float PixelAngle = 2.0 / (ResolvedView.ViewToClip[1][1] * ResolvedView.ViewSizeAndInvSize.y);
			const float3 Corner = float3(sign(Local.y), sign(Local.z), Local.x < -50.0 ? 1.0 : 0.0);
			const FStageLaserStretch Stretch = StageLaserStretch(normalize(From), normalize(To), Hall, Run, 0.0);
			return Aperture + StageLaserCorner(Stretch, Reaches, Corner, Camera, Beam, PixelAngle) * 100.0 - Point;
		)");

		/**
		 * The luminance a stretch of light shows, nits (`StageLaserLight`). The view ray runs from the camera through the pixel to the first
		 * opaque surface, whose distance the scene's depth gives along the view's axis and whose slant the change of its position across a
		 * pixel; the camera's world position is the pixel's less the ray to it, so every position is in the world the instance's data is in.
		 */
		const TCHAR* Luminance = TEXT(R"(
			const float3 ToPixel = GetTranslatedWorldPosition(Parameters) - ResolvedView.TranslatedWorldCameraOrigin;
			FStageLaserSight Sight;
			Sight.Aperture = Aperture;
			Sight.Camera = (Point - ToPixel - Aperture) * 0.01;
			Sight.Direction = normalize(ToPixel);
			Sight.SceneDistance = SceneDepth * 0.01 / max(dot(Sight.Direction, ResolvedView.ViewForward), 1e-3);
			Sight.PixelAngle = 2.0 / (ResolvedView.ViewToClip[1][1] * ResolvedView.ViewSizeAndInvSize.y);
			Sight.Seconds = Time;
			Sight.HazeDensities = Densities;
			Sight.Anisotropy = Air.x;
			Sight.BeamExtinction = Air.y;
			Sight.SmokeTile = SmokeTile;

			const float3 Surface = Sight.Camera + Sight.Direction * Sight.SceneDistance;
			const float3 Facing = cross(ddx(Surface), ddy(Surface));
			const float Slant = abs(dot(Facing, normalize(Surface))) / max(length(Facing), 1e-9);
			const FStageLaserStretch Stretch = StageLaserStretch(normalize(From), normalize(To), Hall, Run, Points);
			return Flux * StageLaserLight(Stretch, Reaches, Sight, Beam, Slant, Air.z, Window, Smoke, SmokeSampler);
		)");

		/**
		 * The material: light added over the scene, drawn whatever stands in front of the box's faces, since the light
		 * itself stops at the first opaque surface, and fogged at each pixel, since the box is metres long with corners
		 * only at its ends. The texture of the lights' reaches is the lasers' to set (`LaserBeams::ReachesParameter`);
		 * until they do, the smoke stands for it.
		 */
		TValueOrError<void, FString> BuildBeam(FMaterialGraph& Graph, UTexture& Smoke)
		{
			UMaterial& Material = Graph.GetMaterial();
			Material.bDisableDepthTest = true;
			Material.bComputeFogPerPixel = true;

			UMaterialExpression* const SceneDepth = UMaterialEditingLibrary::CreateMaterialExpression(&Material, UMaterialExpressionSceneDepth::StaticClass());
			UMaterialExpressionTextureObjectParameter* const Reaches = CastChecked<UMaterialExpressionTextureObjectParameter>(UMaterialEditingLibrary::CreateMaterialExpression(&Material, UMaterialExpressionTextureObjectParameter::StaticClass()));
			Reaches->ParameterName = LaserBeams::ReachesParameter;
			Reaches->Texture = &Smoke;
			Reaches->AutoSetSampleType();

			TArray<TPair<FName, FGraphValue>> Stretch = {
				{TEXT("Aperture"), Graph.PerInstanceCustomData3(0, FLinearColor::Black)},
				{TEXT("From"), Graph.PerInstanceCustomData3(3, FLinearColor(1.0f, 0.0f, 0.0f))},
				{TEXT("To"), Graph.PerInstanceCustomData3(6, FLinearColor(1.0f, 0.0f, 0.0f))},
				{TEXT("Hall"), Graph.Append(Graph.PerInstanceCustomData(9, 1.0f), Graph.PerInstanceCustomData(10, 1.0f))},
				{TEXT("Run"), Graph.Append(Graph.PerInstanceCustomData(16, 0.0f), Graph.PerInstanceCustomData(17, 0.0f))},
				{TEXT("Reaches"), FGraphValue{.Graph = &Graph, .Expression = Reaches}},
				{TEXT("Beam"), Graph.Constant(FVector2D(LaserBeams::Personality.BeamDiameterMetres, LaserBeams::Personality.DivergenceRadians))},
				{TEXT("Point"), Graph.WorldPosition()},
			};

			TArray<TPair<FName, FGraphValue>> Corner = Stretch;
			Corner.Add({TEXT("Local"), Graph.LocalPosition()});
			Graph.Connect(MP_WorldPositionOffset, Graph.Custom(TEXT("CornerOffset"), CMOT_Float3, CornerOffset, Corner, {TEXT("StageLaser.ush")}));

			const FGraphValue Haze = Graph.ShowScalar(ShowParameters::Haze);
			Stretch.Append({
				{TEXT("Flux"), Graph.PerInstanceCustomData3(11, FLinearColor::Black)},
				{TEXT("SceneDepth"), FGraphValue{.Graph = &Graph, .Expression = SceneDepth}},
				{TEXT("Time"), Graph.ShowScalar(ShowParameters::Time)},
				{TEXT("Densities"), Graph.Constant(StageHaze::Densities) * Haze},
				{TEXT("Air"), Graph.Append(Graph.Append(Graph.Constant(static_cast<float>(StageHaze::ForwardScattering)), Haze * StageHaze::BeamExtinction), Graph.Constant(SurfaceReflectance))},
				{TEXT("Window"), Graph.Constant(Window)},
				{TEXT("Points"), Graph.Append(Graph.PerInstanceCustomData(14, 0.0f), Graph.PerInstanceCustomData(15, 0.0f))},
				{TEXT("Smoke"), Graph.TextureObject(Smoke)},
				{TEXT("SmokeTile"), Graph.Constant(SmokeMetres)},
			});
			Graph.Connect(MP_EmissiveColor, Graph.Custom(TEXT("Luminance"), CMOT_Float3, Luminance, Stretch, {TEXT("StageLaser.ush")}));

			return MakeValue();
		}

		/**
		 * The mesh, as `LaserBeams::BeamMesh` describes it. The material sends every vertex to the corner of its side, so the bevel every
		 * block has folds away and the box is drawn sharp.
		 */
		FPlanModel BeamBox()
		{
			FPlanModel Model = FPlanModel::ForStructure();
			Model.Block(FVector(0.0, 0.0, 0.5), FVector(2.0, 2.0, 1.0), 0.0, 0);
			Model.Reshape([](UE::Geometry::FDynamicMesh3& Editable) {
				Editable.ReverseOrientation(true);
			});
			return Model;
		}

		TValueOrError<void, FString> Write(FGeneratorContext& Context)
		{
			const TValueOrError<UTexture2D*, FString> Smoke = TextureBaker::Bake(Context, SmokePattern());

			if (Smoke.HasError())
			{
				return MakeError(Smoke.GetError());
			}

			const FMaterialSettings Settings = {.Blend = BLEND_Additive, .ShadingModel = MSM_Unlit, .Usages = {MATUSAGE_InstancedStaticMeshes}};
			const TValueOrError<UMaterial*, FString> Material = MaterialAssetWriter::WriteGraphMaterial(Context, LaserBeams::BeamMaterial, Settings, [&Smoke](FMaterialGraph& Graph) {
				return BuildBeam(Graph, *Smoke.GetValue());
			});

			if (Material.HasError())
			{
				return MakeError(Material.GetError());
			}

			if (TValueOrError<void, FString> Compiled = MaterialAssetWriter::Compile(TArray<UMaterialInterface*>{Material.GetValue()}); Compiled.HasError())
			{
				return Compiled;
			}

			const FPlanMesh Beam = {.Name = LaserBeams::BeamMesh, .Slots = {MeshAssetWriter::MaterialSlot(LaserBeams::BeamMaterial)}, .Settings = MeshAssetWriter::NotNanite, .Model = &BeamBox};
			return DynamicMeshAssetWriter::WriteCatalogue(Context, TEXT("Laser beams"), MakeArrayView(&Beam, 1));
		}
	}
}

// The lasers' light: the smoke it shows, its material and the box it is drawn with.
PERIHELION_GENERATOR_STEP(LaserBeams, Perihelion::StepOrder::Meshes, ShowCollection)
{
	return Perihelion::LaserBeamAssets::Write(Context);
}
