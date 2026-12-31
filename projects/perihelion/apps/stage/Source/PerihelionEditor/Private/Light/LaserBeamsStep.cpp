#include "Engine/Texture.h"
#include "MaterialEditingLibrary.h"
#include "Materials/Material.h"
#include "Materials/MaterialExpressionSceneDepth.h"
#include "Materials/MaterialExpressionTextureObjectParameter.h"

#include "DynamicMesh/DynamicMesh3.h"
#include "FixtureOptics.h"
#include "Kernel/DynamicMeshAssetWriter.h"
#include "Kernel/GeneratorContext.h"
#include "Kernel/GeneratorStep.h"
#include "Kernel/MaterialAssetWriter.h"
#include "Kernel/MeshAssetWriter.h"
#include "LaserBeams.h"
#include "Light/SmokeExpressions.h"
#include "ShowParameters.h"
#include "StageAssets.h"
#include "StageHaze.h"

namespace Perihelion::LaserBeamAssets
{
	namespace
	{
		/**
		 * How much of a beam's light the hall and the rig throw
		 * back where it lands: dark paint and powder-coated steel.
		 */
		constexpr float SurfaceReflectance = 0.08f;

		/**
		 * How much of the haze's folds a laser shows, 1 for all of them: its slice of the air is so thin that nothing
		 * evens them out, and at their full contrast they drown the fine rays a scanned sheet stands in
		 * (`StageLaserStreaks`). An estimate, chosen by eye on captures.
		 */
		constexpr double FoldsShown = 0.6;

		/**
		 * The projector's window as a watcher sees it glow: its radius (metres), the share of the beam its
		 * dusty glass scatters and how far forward (the anisotropy of its phase function). Estimates: a
		 * clean window scatters a few thousandths, a touring one about a hundredth, most of it within some
		 * tens of degrees of the beam; a luminance meter beside a running projector would settle them.
		 */
		const FLinearColor Window(0.012f, 0.01f, 0.8f);

		/**
		 * Where a corner of the unit box goes, as an offset from where the instance puts it
		 * (centimetres), so the box holds its stretch of light and little else (`StageLaserCorner`).
		 */
		const TCHAR* CornerOffset = TEXT(R"hlsl(
			const float3 World = GetTranslatedWorldPosition(Parameters);
			const float3 Camera = (ResolvedView.TranslatedWorldCameraOrigin - World + Point - Aperture) * 0.01;
			const float PixelAngle = 2.0 / (ResolvedView.ViewToClip[1][1] * ResolvedView.ViewSizeAndInvSize.y);
			const float3 Corner = float3(sign(Local.y), sign(Local.z), Local.x < -50.0 ? 1.0 : 0.0);
			const FStageLaserStretch Stretch = StageLaserStretch(normalize(From), normalize(To), Hall, Run, 0.0);
			return Aperture + StageLaserCorner(Stretch, Reaches, Corner, Camera, Beam, PixelAngle) * 100.0 - Point;
		)hlsl");

		/**
		 * The luminance a stretch of light shows, nits (`StageLaserLight`). The view ray runs from the camera
		 * through the pixel to the first opaque surface, whose distance the scene's depth gives along the
		 * view's axis and whose slant the change of its position across a pixel; the camera's world position
		 * is the pixel's less the ray to it, so every position is in the world the instance's data is in.
		 */
		const TCHAR* Luminance = TEXT(R"hlsl(
			const float3 ToPixel = GetTranslatedWorldPosition(Parameters) - ResolvedView.TranslatedWorldCameraOrigin;
			FStageLaserSight Sight;
			Sight.Aperture = Aperture;
			Sight.Camera = (Point - ToPixel - Aperture) * 0.01;
			Sight.Direction = normalize(ToPixel);
			Sight.SceneDistance = SceneDepth * 0.01 / max(dot(Sight.Direction, ResolvedView.ViewForward), 1e-3);
			Sight.PixelAngle = 2.0 / (ResolvedView.ViewToClip[1][1] * ResolvedView.ViewSizeAndInvSize.y);
			Sight.Seconds = Time;
			Sight.HazeDensities = Densities;
			Sight.Mist = Mist;
			Sight.BeamExtinction = BeamExtinction;
			Sight.bHasSmoke = bHasSmoke;
			Sight.SmokeInView = InSight;

			const float3 Surface = Sight.Camera + Sight.Direction * Sight.SceneDistance;
			const float3 Facing = cross(ddx(Surface), ddy(Surface));
			const float Slant = abs(dot(Facing, normalize(Surface))) / max(length(Facing), 1e-9);
			const FStageLaserStretch Stretch = StageLaserStretch(normalize(From), normalize(To), Hall, Run, Points);
			return Flux * StageLaserLight(Stretch, Reaches, SmokeOnLights, Sight, Beam, Slant, Reflectance, Window, Air, AirSampler);
		)hlsl");

		/**
		 * The material: light added over the scene, drawn whatever stands in front of the box's faces, since the light
		 * itself stops at the first opaque surface. The texture of the lights' reaches is the lasers' to set
		 * (`LaserBeams::ReachesParameter`); until they do, a blank stands for it.
		 */
		TValueOrError<void, FString> BuildBeam(FMaterialGraph& Graph, UTexture& Blank, UTexture& Air, const SmokeExpressions::FTargets& Smoke)
		{
			UMaterial& Material = Graph.GetMaterial();
			Material.bDisableDepthTest = true;
			// The light dims itself by the haze in front of it (`StageLaserClear`).
			Material.bUseTranslucencyVertexFog = false;

			UMaterialExpression* const SceneDepth = UMaterialEditingLibrary::CreateMaterialExpression(&Material, UMaterialExpressionSceneDepth::StaticClass());
			UMaterialExpressionTextureObjectParameter* const Reaches = CastChecked<UMaterialExpressionTextureObjectParameter>(UMaterialEditingLibrary::CreateMaterialExpression(&Material, UMaterialExpressionTextureObjectParameter::StaticClass()));
			Reaches->ParameterName = LaserBeams::ReachesParameter;
			Reaches->Texture = &Blank;
			Reaches->AutoSetSampleType();

			TArray<TPair<FName, FGraphValue>> Stretch = {
				{TEXT("Aperture"), Graph.PerInstanceCustomData3(LaserBeams::ApertureData, FLinearColor::Black)},
				{TEXT("From"), Graph.PerInstanceCustomData3(LaserBeams::FromData, FLinearColor(1.0f, 0.0f, 0.0f))},
				{TEXT("To"), Graph.PerInstanceCustomData3(LaserBeams::ToData, FLinearColor(1.0f, 0.0f, 0.0f))},
				{TEXT("Hall"), Graph.Append(Graph.PerInstanceCustomData(LaserBeams::FromReachData, 1.0f), Graph.PerInstanceCustomData(LaserBeams::ToReachData, 1.0f))},
				{TEXT("Run"), Graph.Append(Graph.PerInstanceCustomData(LaserBeams::RunData, 0.0f), Graph.PerInstanceCustomData(LaserBeams::RunData + 1, 0.0f))},
				{TEXT("Reaches"), FGraphValue{.Graph = &Graph, .Expression = Reaches}},
				{TEXT("Beam"), Graph.Constant(FVector2D(LaserBeams::Personality.BeamDiameterMetres, LaserBeams::Personality.DivergenceRadians))},
				{TEXT("Point"), Graph.WorldPosition()},
			};

			TArray<TPair<FName, FGraphValue>> Corner = Stretch;
			Corner.Add({TEXT("Local"), Graph.LocalPosition()});
			Graph.Connect(MP_WorldPositionOffset, Graph.Custom(TEXT("CornerOffset"), CMOT_Float3, CornerOffset, Corner, {TEXT("StageLaser.ush")}));

			const FGraphValue Haze = Graph.ShowScalar(ShowParameters::Haze);
			Stretch.Append({
				{TEXT("Flux"), Graph.PerInstanceCustomData3(LaserBeams::FluxData, FLinearColor::Black)},
				{TEXT("SceneDepth"), FGraphValue{.Graph = &Graph, .Expression = SceneDepth}},
				{TEXT("Time"), Graph.ShowScalar(ShowParameters::Time)},
				{TEXT("Densities"), Graph.Constant(StageHaze::Densities) * Haze},
				{TEXT("Mist"), Graph.ShowScalar(ShowParameters::Mist) * FoldsShown},
				{TEXT("BeamExtinction"), Haze * StageHaze::BeamExtinction},
				{TEXT("Reflectance"), Graph.Constant(SurfaceReflectance)},
				{TEXT("Window"), Graph.Constant(Window)},
				{TEXT("Points"), Graph.Append(Graph.PerInstanceCustomData(LaserBeams::FirstPointData, 0.0f), Graph.PerInstanceCustomData(LaserBeams::LastPointData, 0.0f))},
				{TEXT("Air"), Graph.TextureObject(Air)},
			});
			Stretch.Append(SmokeExpressions::Inputs(Graph, Smoke));
			Graph.Connect(MP_EmissiveColor, Graph.Custom(TEXT("Luminance"), CMOT_Float3, FString(SmokeExpressions::Prologue) + Luminance, Stretch, {TEXT("StageLaser.ush")}));

			return MakeValue();
		}

		/**
		 * The mesh, as `LaserBeams::BeamMesh` describes it. The material sends every vertex to the
		 * corner of its side, so the bevel every block has folds away and the box is drawn sharp.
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
			UTexture* const Blank = Context.Find<UTexture>(StageAssets::TexturePath(FixtureOptics::BlankImages));
			UTexture* const Air = Context.Find<UTexture>(StageAssets::TexturePath(StageHaze::AirTexture));

			if (!Blank || !Air)
			{
				return MakeError(FString::Printf(TEXT("The lasers need the hall's air %s and the blank %s, which the textures' steps write."), StageHaze::AirTexture, FixtureOptics::BlankImages));
			}

			const FMaterialSettings Settings = {.Blend = BLEND_Additive, .ShadingModel = MSM_Unlit, .Usages = {MATUSAGE_InstancedStaticMeshes}};
			const TValueOrError<SmokeExpressions::FTargets, FString> Smoke = SmokeExpressions::Find(Context);

			if (Smoke.HasError())
			{
				return MakeError(Smoke.GetError());
			}

			const TValueOrError<UMaterial*, FString> Material = MaterialAssetWriter::WriteGraphMaterial(Context, LaserBeams::BeamMaterial, Settings, [Blank, Air, &Smoke](FMaterialGraph& Graph) {
				return BuildBeam(Graph, *Blank, *Air, Smoke.GetValue());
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

/**
 * The lasers' light: its material and the box it is drawn with.
 */
PERIHELION_GENERATOR_STEP(LaserBeams, Perihelion::StepOrder::Meshes, ShowCollection, FixtureOptics, SmokeTargets, StageAir)
{
	return Perihelion::LaserBeamAssets::Write(Context);
}
