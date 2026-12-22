#include "Engine/TextureRenderTarget2D.h"
#include "Materials/Material.h"
#include "Materials/MaterialInstanceConstant.h"

#include "Kernel/GeneratorContext.h"
#include "Kernel/GeneratorStep.h"
#include "Kernel/MaterialAssetWriter.h"
#include "ScreenLight.h"
#include "StageAssets.h"
#include "Surfaces/SurfaceGraph.h"
#include "Surfaces/SurfaceTextures.h"

namespace Perihelion::ScreenLightAssets
{
	namespace
	{
		/**
		 * The regions' faces as the sampler's HLSL takes them, one `float4` each (the centre across and up, the width
		 * and the height, metres), in `ScreenLight::Regions`' order, so the sampler and the lights read one list.
		 */
		FString RegionTable()
		{
			FString Table = FString::Printf(TEXT("static const float4 Regions[%d] = {"), ScreenLight::RegionCount);

			for (const VenueLayout::FPanel& Region : ScreenLight::Regions())
			{
				Table += FString::Printf(TEXT("float4(%.4f, %.4f, %.4f, %.4f),"), Region.Centre.X, Region.Centre.Y, Region.Width, Region.Height);
			}

			return Table + TEXT("};\n");
		}

		/**
		 * The mean of the canvas's light over the region of the texel's column, as a share of the panels' full white,
		 * clipped as the processor clips it, at `SamplesAcross` by `SamplesUp` points of the region. A sample stands
		 * for the picture as coarse as the samples lie apart, so what is finer fades to its mean.
		 */
		FString MeanLight()
		{
			return RegionTable() + FString::Printf(TEXT(R"(
				const int Index = min((int)floor(Texel.x * %d), %d);
				const float4 Region = Regions[Index];
				const float2 Cell = Region.zw / float2(%d, %d);
				float3 Sum = 0.0;

				for (int Up = 0; Up < %d; ++Up)
				{
					for (int Across = 0; Across < %d; ++Across)
					{
						const float2 Point = Region.xy - 0.5 * Region.zw + (float2(Across, Up) + 0.5) * Cell;
						Sum += saturate(StageLedContentWithin(Point, Cell, Turbulence, TurbulenceSampler, Show));
					}
				}

				return Sum / %d.0;
			)"),
									   ScreenLight::RegionCount, ScreenLight::RegionCount - 1, ScreenLight::SamplesAcross, ScreenLight::SamplesUp, ScreenLight::SamplesUp, ScreenLight::SamplesAcross, ScreenLight::SamplesAcross * ScreenLight::SamplesUp);
		}

		/**
		 * The sampler, as `ScreenLight::SamplerMaterial` describes it.
		 */
		TValueOrError<void, FString> BuildSampler(FGeneratorContext& Context, FMaterialGraph& Graph)
		{
			const TCHAR* const Names[] = {SurfaceTextures::Turbulence};
			TValueOrError<TArray<UTexture*>, FString> Found = SurfaceGraph::FindTextures(Context, Names);

			if (Found.HasError())
			{
				return MakeError(Found.StealError());
			}

			const TPair<FName, FGraphValue> Inputs[] = {
				{TEXT("Texel"), Graph.TextureCoordinate(0)},
				{TEXT("Turbulence"), Graph.TextureObject(*Found.GetValue()[0])},
			};
			Graph.Connect(MP_EmissiveColor, Graph.Custom(TEXT("MeanLight"), CMOT_Float3, MeanLight(), Inputs, {TEXT("StageLed.ush")}));

			return MakeValue();
		}

		/**
		 * The light function, as `ScreenLight::LightFunctionMaterial` describes it: its region's texel of the row, the
		 * same over the whole light. The engine samples a render target as a colour; the row's half floats carry no
		 * sRGB curve, so the sample is the linear share the sampler drew.
		 */
		void BuildLightFunction(FMaterialGraph& Graph, UTextureRenderTarget2D& Row)
		{
			// The engine counts any computed coordinate of a texture sample as one that may not survive the atlas's
			// tiles, and leaves such a light without its function (lit at 1); this one reads a fixed texel whatever the
			// tile's coordinate, so it is the same in the atlas as on the light.
			Graph.GetMaterial().bForceCompatibleWithLightFunctionAtlas = true;

			const FGraphValue Across = (Graph.Scalar(ScreenLight::RegionParameter, 0.0f) + 0.5) / ScreenLight::RegionCount;
			const FGraphValue Texel = Graph.Append(Across, Graph.Constant(0.5));
			Graph.Connect(MP_EmissiveColor, Graph.Texture(TEXT("Row"), Row, SAMPLERTYPE_Color, Texel));
		}

		/**
		 * The row, as `ScreenLight::RowTexture` describes it: a texel a region, half floats, sampled texel by texel.
		 */
		UTextureRenderTarget2D& WriteRow(FGeneratorContext& Context)
		{
			UTextureRenderTarget2D& Row = Context.NewAsset<UTextureRenderTarget2D>(StageAssets::TexturePath(ScreenLight::RowTexture));
			Row.RenderTargetFormat = RTF_RGBA16f;
			Row.ClearColor = FLinearColor::Black;
			Row.bAutoGenerateMips = false;
			Row.Filter = TF_Nearest;
			Row.AddressX = TA_Clamp;
			Row.AddressY = TA_Clamp;
			Row.InitAutoFormat(ScreenLight::RegionCount, 1);
			Row.UpdateResourceImmediate(true);

			return Row;
		}
	}
}

/**
 * The screens' light in the haze: the row the canvas is averaged into, the material that averages it, and the lights'
 * light functions that read it.
 */
PERIHELION_GENERATOR_STEP(ScreenLight, Perihelion::StepOrder::Materials, ShowCollection, Textures)
{
	using namespace Perihelion;

	UTextureRenderTarget2D& Row = ScreenLightAssets::WriteRow(Context);

	const TValueOrError<UMaterial*, FString> Sampler = MaterialAssetWriter::WriteGraphMaterial(Context, ScreenLight::SamplerMaterial, {.ShadingModel = MSM_Unlit}, [&Context](FMaterialGraph& Graph) {
		return ScreenLightAssets::BuildSampler(Context, Graph);
	});

	if (Sampler.HasError())
	{
		return MakeError(Sampler.GetError());
	}

	const TValueOrError<UMaterial*, FString> LightFunction = MaterialAssetWriter::WriteGraphMaterial(Context, ScreenLight::LightFunctionMaterial, {.Domain = MD_LightFunction, .ShadingModel = MSM_Unlit}, [&Row](FMaterialGraph& Graph) {
		ScreenLightAssets::BuildLightFunction(Graph, Row);
		return TValueOrError<void, FString>(MakeValue());
	});

	if (LightFunction.HasError())
	{
		return MakeError(LightFunction.GetError());
	}

	TArray<UMaterialInterface*> Written = {Sampler.GetValue(), LightFunction.GetValue()};

	for (int32 Region = 0; Region < ScreenLight::RegionCount; ++Region)
	{
		const TValueOrError<UMaterialInstanceConstant*, FString> Instance =
			MaterialAssetWriter::WriteMaterialInstance(Context, ScreenLight::LightFunctionInstance(Region), ScreenLight::LightFunctionMaterial, {.Scalars = {{ScreenLight::RegionParameter, static_cast<float>(Region)}}});

		if (Instance.HasError())
		{
			return MakeError(Instance.GetError());
		}

		Written.Add(Instance.GetValue());
	}

	return MaterialAssetWriter::Compile(Written);
}
