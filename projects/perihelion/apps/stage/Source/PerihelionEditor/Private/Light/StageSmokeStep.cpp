#include "DynamicMesh/DynamicMesh3.h"
#include "Engine/TextureRenderTarget2D.h"
#include "Engine/VolumeTexture.h"
#include "Materials/Material.h"

#include "Kernel/DynamicMeshAssetWriter.h"
#include "Kernel/GeneratorContext.h"
#include "Kernel/GeneratorStep.h"
#include "Kernel/MaterialAssetWriter.h"
#include "Kernel/MeshAssetWriter.h"
#include "Light/SmokeLobes.h"
#include "LightReach.h"
#include "StageAssets.h"
#include "StageSmoke.h"

namespace Perihelion::StageSmokeAssets
{
	namespace
	{
		/**
		 * What a pixel shows of the smoke, as the smoke's pass left it: its light, and in alpha how much of what is
		 * behind it hides. The pass has already ended it at the first solid thing.
		 */
		const TCHAR* const Laid = TEXT(R"hlsl(
			return SeenSmoke.Load(int3(int2(Parameters.SvPosition.xy) - int2(ResolvedView.ViewRectMin.xy), 0));
		)hlsl");

		/**
		 * The size a target the picture's own size stands at until a game has a picture.
		 */
		constexpr int32 LeastSide = 16;

		/**
		 * Writes a texture the smoke's pass writes and the stage's materials read, texel by texel.
		 */
		void WriteTarget(FGeneratorContext& Context, const TCHAR* const Name, const FIntPoint& Size)
		{
			UTextureRenderTarget2D& Target = Context.NewAsset<UTextureRenderTarget2D>(StageAssets::TexturePath(Name));
			Target.RenderTargetFormat = RTF_RGBA16f;
			Target.ClearColor = FLinearColor::Transparent;
			Target.bSupportsUAV = true;
			Target.Filter = TF_Nearest;
			Target.InitAutoFormat(Size.X, Size.Y);
			Target.UpdateResourceImmediate(true);
		}

		/**
		 * Writes the block of lobes, uncompressed and kept whole in memory, as the hall's air is.
		 */
		void WriteLobes(FGeneratorContext& Context)
		{
			constexpr int32 Size = StageSmoke::LobesVoxels;
			TArray<uint8> Texels;
			Texels.Reserve(Size * Size * Size);

			for (const float Height : SmokeLobes::Build(Size))
			{
				Texels.Add(static_cast<uint8>(FMath::RoundToInt32(Height * 255.0f)));
			}

			UVolumeTexture& Texture = Context.NewAsset<UVolumeTexture>(StageAssets::TexturePath(StageSmoke::LobesTexture));
			Texture.Source.Init(Size, Size, Size, 1, TSF_G8, Texels.GetData());
			Texture.SRGB = false;
			Texture.CompressionSettings = TC_Grayscale;
			Texture.LODGroup = TEXTUREGROUP_World;
			Texture.MipGenSettings = TMGS_SimpleAverage;
			Texture.AddressMode = TA_Wrap;
			Texture.NeverStream = true;
			Texture.PostEditChange();
		}

		/**
		 * The material: the picture of the smoke laid over what stands behind it.
		 */
		TValueOrError<void, FString> BuildLaid(FMaterialGraph& Graph, UTexture& Seen)
		{
			UMaterial& Material = Graph.GetMaterial();
			Material.bDisableDepthTest = true;
			// The pass dims the smoke by the haze before it.
			Material.bUseTranslucencyVertexFog = false;
			const TPair<FName, FGraphValue> Inputs[] = {{TEXT("SeenSmoke"), Graph.TextureObject(Seen)}};
			const FGraphValue Smoke = Graph.Custom(TEXT("Smoke"), CMOT_Float4, Laid, Inputs, {});
			Graph.Connect(MP_EmissiveColor, Graph.Mask(Smoke, true, true, true));
			Graph.Connect(MP_Opacity, Graph.Mask(Smoke, false, false, false, true));

			return MakeValue();
		}

		/**
		 * The box, as `StageSmoke::Mesh` describes it: its faces turned inward, so from anywhere, inside or out, each
		 * ray through it draws one face.
		 */
		FPlanModel InwardBox()
		{
			FPlanModel Model({.Tolerance = 0.01, .LeastEdgeRadius = 0.0005, .SegmentLength = 1.0});
			Model.Block(FVector::ZeroVector, FVector::OneVector, 0.0, 0);
			Model.Reshape([](UE::Geometry::FDynamicMesh3& Editable) {
				Editable.ReverseOrientation(true);
			});
			return Model;
		}

		/**
		 * Writes the material the smoke's picture is laid with and the box it is laid on.
		 */
		TValueOrError<void, FString> WritePicture(FGeneratorContext& Context)
		{
			UTexture* const Seen = Context.Find<UTexture>(StageAssets::TexturePath(StageSmoke::SeenTarget));

			if (!Seen)
			{
				return MakeError(FString::Printf(TEXT("The smoke needs its target %s, which the targets' step writes."), StageSmoke::SeenTarget));
			}

			const FMaterialSettings Settings = {.Blend = BLEND_AlphaComposite, .ShadingModel = MSM_Unlit};
			const TValueOrError<UMaterial*, FString> Material = MaterialAssetWriter::WriteGraphMaterial(Context, StageSmoke::Material, Settings, [Seen](FMaterialGraph& Graph) {
				return BuildLaid(Graph, *Seen);
			});

			if (Material.HasError())
			{
				return MakeError(Material.GetError());
			}

			if (TValueOrError<void, FString> Compiled = MaterialAssetWriter::Compile(TArray<UMaterialInterface*>{Material.GetValue()}); Compiled.HasError())
			{
				return Compiled;
			}

			const FPlanMesh Box = {.Name = StageSmoke::Mesh, .Slots = {MeshAssetWriter::MaterialSlot(StageSmoke::Material)}, .Settings = MeshAssetWriter::NotNanite, .Model = &InwardBox};
			return DynamicMeshAssetWriter::WriteCatalogue(Context, TEXT("Smoke"), MakeArrayView(&Box, 1));
		}
	}
}

/**
 * What the smoke machines' smoke is cut by, and the targets its pass writes for the materials to read.
 */
PERIHELION_GENERATOR_STEP(SmokeTargets, Perihelion::StepOrder::Textures)
{
	using namespace Perihelion;

	StageSmokeAssets::WriteLobes(Context);
	StageSmokeAssets::WriteTarget(Context, StageSmoke::OnLightsTarget, FIntPoint(LightReachLayout::ReachWidth, 2 * LightReachLayout::ReachHeight));
	StageSmokeAssets::WriteTarget(Context, StageSmoke::InViewTarget, FIntPoint(StageSmokeAssets::LeastSide, 2 * StageSmokeAssets::LeastSide));
	StageSmokeAssets::WriteTarget(Context, StageSmoke::SeenTarget, FIntPoint(StageSmokeAssets::LeastSide, StageSmokeAssets::LeastSide));

	return MakeValue();
}

/**
 * The picture of the smoke: the material it is laid with and the box it is laid on.
 */
PERIHELION_GENERATOR_STEP(StageSmoke, Perihelion::StepOrder::Meshes, ShowCollection, SmokeTargets)
{
	return Perihelion::StageSmokeAssets::WritePicture(Context);
}
