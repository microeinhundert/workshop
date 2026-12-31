#include "Engine/Texture.h"
#include "MaterialEditingLibrary.h"
#include "Materials/Material.h"
#include "Materials/MaterialExpressionSceneDepth.h"
#include "Materials/MaterialExpressionTextureObjectParameter.h"

#include "DynamicMesh/DynamicMesh3.h"
#include "FixtureOptics.h"
#include "FixturePersonality.h"
#include "Kernel/DynamicMeshAssetWriter.h"
#include "Kernel/GeneratorContext.h"
#include "Kernel/GeneratorStep.h"
#include "Kernel/MaterialAssetWriter.h"
#include "Kernel/MeshAssetWriter.h"
#include "Light/SmokeExpressions.h"
#include "RigLights.h"
#include "ShowParameters.h"
#include "StageAssets.h"
#include "StageHaze.h"
#include "StageSpace.h"

namespace Perihelion::FixtureBeamAssets
{
	namespace
	{
		/**
		 * The fewest sides the beam's cone is turned with: its silhouette only bounds the pixels the material
		 * integrates, so a coarse one serves. A tolerance of 0.0085 of the cone's unit radius gives at least this
		 * many (`FPlanModel::SidesFor`); the rim is sized for this count, so any finer cone holds the true one too.
		 */
		constexpr int32 BeamSides = 24;

		/**
		 * How far the cone's facets may stray from the true cone, as a share of its radius: about `BeamSides` sides.
		 */
		constexpr double BeamTolerance = 0.0085;

		/**
		 * The light the haze scatters out of the beam toward the camera and the light leaving its front lens, nits
		 * (`StageBeamInScattering`, `StageBeamLens`), each as the head's image passes it (`FixtureOptics`). The
		 * view ray runs from the camera through the pixel to the first opaque surface, whose distance the scene's
		 * depth gives along the view's axis; the camera's world position is the pixel's less the ray to it, so
		 * every position here is in the absolute world the instance's data is in. Each pixel offsets its samples
		 * by a hash of its position and the frame, which the temporal upscaler averages into a quiet shaft.
		 */
		const TCHAR* InScattering = TEXT(R"hlsl(
			const float3 ToPixel = GetTranslatedWorldPosition(Parameters) - ResolvedView.TranslatedWorldCameraOrigin;
			const float3 Direction = normalize(ToPixel);
			const float3 Camera = Point - ToPixel;
			const float SceneDistance = SceneDepth / max(dot(Direction, ResolvedView.ViewForward), 1e-3);
			const float2 Pixel = Parameters.SvPosition.xy + 37.0 * float(View.StateFrameIndexMod8);
			const float Jitter = PerihelionHash(Pixel);
			const float2 BlurPoint = float2(PerihelionHash(Pixel + 113.0), PerihelionHash(Pixel.yx + 271.0));
			const float3 BeamAxis = normalize(Axis);
			FStageBeamImage Image;
			Image.Right = normalize(Right - dot(Right, BeamAxis) * BeamAxis);
			Image.Tile = Shape.x;
			Image.FlatShare = Shape.y;
			Image.Focus = Shape.z;
			Image.FrostShare = FrostShare;
			Image.FrostSpread = FrostSpread;
			Image.LensRadius = LensRadius;
			const float PixelAngle = 2.0 / (ResolvedView.ViewToClip[1][1] * ResolvedView.ViewSizeAndInvSize.y);
			const float3 Shaft = StageBeamInScattering(Images, ImagesSampler, Reaches, int(Head + 0.5), Air, AirSampler, Camera, Direction, SceneDistance, Apex, BeamAxis, Gate.x, Gate.y, Gate.z, Image, Time, Jitter, BlurPoint, Densities, Mist, PixelAngle,
				BeamExtinction, Cut, bHasSmoke, SmokeOnLights, InSight);
			return Intensity * (Shaft + StageBeamLens(Images, ImagesSampler, Camera, Direction, SceneDistance, Apex, BeamAxis, Gate.x, Gate.y, Image, Densities, InSight));
		)hlsl");

		/**
		 * The beams' material: light added over the scene, drawn whatever stands in front of the cone's
		 * faces, since the integral itself stops at the first opaque surface. The images' atlas and the
		 * texture of the lights' reaches are the rig's to set (`FixtureOptics::ImagesParameter`,
		 * `RigLights::ReachesParameter`); until it does, a blank stands for both.
		 */
		TValueOrError<void, FString> BuildBeam(FMaterialGraph& Graph, UTexture& Blank, UTexture& Air, const SmokeExpressions::FTargets& Smoke)
		{
			UMaterial& Material = Graph.GetMaterial();
			Material.bDisableDepthTest = true;
			// The integral dims each of its samples by the haze in front of it; the engine would dim the light by the
			// haze in front of the cone's face, wherever that stands.
			Material.bUseTranslucencyVertexFog = false;

			UMaterialExpression* const SceneDepth = UMaterialEditingLibrary::CreateMaterialExpression(&Material, UMaterialExpressionSceneDepth::StaticClass());
			UMaterialExpressionTextureObjectParameter* const Images = Cast<UMaterialExpressionTextureObjectParameter>(UMaterialEditingLibrary::CreateMaterialExpression(&Material, UMaterialExpressionTextureObjectParameter::StaticClass()));
			Images->ParameterName = FixtureOptics::ImagesParameter;
			Images->Texture = &Blank;
			Images->SamplerType = SAMPLERTYPE_LinearColor;

			UMaterialExpressionTextureObjectParameter* const Reaches = CastChecked<UMaterialExpressionTextureObjectParameter>(UMaterialEditingLibrary::CreateMaterialExpression(&Material, UMaterialExpressionTextureObjectParameter::StaticClass()));
			Reaches->ParameterName = RigLights::ReachesParameter;
			Reaches->Texture = &Blank;
			Reaches->AutoSetSampleType();

			const FGraphValue Haze = Graph.ShowScalar(ShowParameters::Haze);
			static_assert(RigLights::BeamStartData == RigLights::BeamTanHalfAngleData + 1 && RigLights::BeamEndData == RigLights::BeamTanHalfAngleData + 2, "The gate is read as three floats.");
			static_assert(RigLights::BeamFlatShareData == RigLights::BeamTileData + 1 && RigLights::BeamFocusData == RigLights::BeamTileData + 2, "The image's shape is read as three floats.");
			static_assert(RigLights::BeamCutToData == RigLights::BeamCutFromData + 1 && RigLights::BeamCutPassesData == RigLights::BeamCutFromData + 2, "The cut is read as three floats.");
			TArray<TPair<FName, FGraphValue>> Inputs = {
				{TEXT("Apex"), Graph.PerInstanceCustomData3(RigLights::BeamApexData, FLinearColor::Black)},
				{TEXT("Axis"), Graph.PerInstanceCustomData3(RigLights::BeamAxisData, FLinearColor::Black)},
				{TEXT("Gate"), Graph.PerInstanceCustomData3(RigLights::BeamTanHalfAngleData, FLinearColor::Black)},
				{TEXT("Intensity"), Graph.PerInstanceCustomData3(RigLights::BeamIntensityData, FLinearColor::Black)},
				{TEXT("Right"), Graph.PerInstanceCustomData3(RigLights::BeamImageRightData, FLinearColor(0.0f, 1.0f, 0.0f))},
				{TEXT("Shape"), Graph.PerInstanceCustomData3(RigLights::BeamTileData, FLinearColor(-1.0f, RigLights::FlatShare, 2000.0f))},
				{TEXT("FrostShare"), Graph.PerInstanceCustomData(RigLights::BeamFrostShareData, 0.0f)},
				{TEXT("FrostSpread"), Graph.PerInstanceCustomData(RigLights::BeamFrostSpreadData, 0.0f)},
				{TEXT("Cut"), Graph.PerInstanceCustomData3(RigLights::BeamCutFromData, FLinearColor(0.0f, 1.0f, 1.0f))},
				{TEXT("Head"), Graph.PerInstanceCustomData(RigLights::BeamHeadData, 0.0f)},
				{TEXT("Reaches"), FGraphValue{.Graph = &Graph, .Expression = Reaches}},
				{TEXT("Images"), FGraphValue{.Graph = &Graph, .Expression = Images}},
				{TEXT("LensRadius"), Graph.Constant(Personalities::Profile.LensRadius() * StageSpace::CentimetresPerMetre)},
				{TEXT("Point"), Graph.WorldPosition()},
				{TEXT("SceneDepth"), FGraphValue{.Graph = &Graph, .Expression = SceneDepth}},
				{TEXT("Time"), Graph.ShowScalar(ShowParameters::Time)},
				{TEXT("Mist"), Graph.ShowScalar(ShowParameters::Mist)},
				{TEXT("Air"), Graph.TextureObject(Air)},
				{TEXT("Densities"), Graph.Constant(StageHaze::Densities) * Haze},
				{TEXT("BeamExtinction"), Haze * StageHaze::BeamExtinction},
			};
			Inputs.Append(SmokeExpressions::Inputs(Graph, Smoke));
			Graph.Connect(MP_EmissiveColor, Graph.Custom(TEXT("Shaft"), CMOT_Float3, FString(SmokeExpressions::Prologue) + InScattering, Inputs, {TEXT("StageBeam.ush")}));

			return MakeValue();
		}

		/**
		 * The beams' mesh, as `RigLights::BeamMesh` describes it: a closed cone from its apex at the origin
		 * along +z, a metre long and round enough at its end that its flat sides hold the true cone, its
		 * faces turned inward so that from anywhere, inside or out, each ray through it draws one face.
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
			UTexture* const Blank = Context.Find<UTexture>(StageAssets::TexturePath(FixtureOptics::BlankImages));

			if (!Blank)
			{
				return MakeError(FString::Printf(TEXT("The beams need the blank images %s, which the textures' step writes."), FixtureOptics::BlankImages));
			}

			UTexture* const Air = Context.Find<UTexture>(StageAssets::TexturePath(StageHaze::AirTexture));

			if (!Air)
			{
				return MakeError(FString::Printf(TEXT("The beams need the hall's air %s, which the air's step writes."), StageHaze::AirTexture));
			}

			const FMaterialSettings Settings = {.Blend = BLEND_Additive, .ShadingModel = MSM_Unlit, .Usages = {MATUSAGE_InstancedStaticMeshes}};
			const TValueOrError<SmokeExpressions::FTargets, FString> Smoke = SmokeExpressions::Find(Context);

			if (Smoke.HasError())
			{
				return MakeError(Smoke.GetError());
			}

			const TValueOrError<UMaterial*, FString> Material = MaterialAssetWriter::WriteGraphMaterial(Context, RigLights::BeamMaterial, Settings, [Blank, Air, &Smoke](FMaterialGraph& Graph) {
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

			const FPlanMesh Beam = {.Name = RigLights::BeamMesh, .Slots = {MeshAssetWriter::MaterialSlot(RigLights::BeamMaterial)}, .Settings = MeshAssetWriter::NotNanite, .Model = &BeamCone};
			return DynamicMeshAssetWriter::WriteCatalogue(Context, TEXT("Fixture beams"), MakeArrayView(&Beam, 1));
		}
	}
}

/**
 * The moving heads' beams in the haze: their material and their cone.
 */
PERIHELION_GENERATOR_STEP(FixtureBeams, Perihelion::StepOrder::Meshes, ShowCollection, FixtureOptics, SmokeTargets, StageAir)
{
	return Perihelion::FixtureBeamAssets::Write(Context);
}
