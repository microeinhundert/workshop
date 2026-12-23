#include "Smoke/SmokePass.h"

#include "DataDrivenShaderPlatformInfo.h"
#include "Engine/Texture.h"
#include "FXRenderingUtils.h"
#include "GlobalShader.h"
#include "HAL/IConsoleManager.h"
#include "ProfilingDebugging/RealtimeGPUProfiler.h"
#include "RenderGraphUtils.h"
#include "RenderingThread.h"
#include "SceneRenderTargetParameters.h"
#include "SceneView.h"
#include "ShaderParameterStruct.h"
#include "TextureResource.h"

#include "LightReach.h"
#include "ShowParameters.h"
#include "StageSpace.h"

DECLARE_GPU_STAT_NAMED(PerihelionSmoke, TEXT("PerihelionSmoke"));

namespace Perihelion::SmokeAir
{
	namespace
	{
		using namespace StageSmokeLayout;

		/**
		 * How often the light in the smoke is handed from cell to cell: enough that it fills a fresh column, whose
		 * middle lies two or three cells in.
		 */
		TAutoConsoleVariable<int32> Spreads(TEXT("Perihelion.Smoke.Spreads"), 16, TEXT("How often the light in the smoke machines' smoke is handed from cell to cell in a frame, 0 leaves it where it falls."), ECVF_RenderThreadSafe);

		/**
		 * How many vectors hold the show's scalars.
		 */
		constexpr int32 ScalarVectors = 5;
		static_assert(UE_ARRAY_COUNT(ShowParameters::Scalars) <= 4 * ScalarVectors, "The show's scalars fit the shader's vectors.");

		/**
		 * What the smoke's shaders share: where they compile and what they are told of the show's screens.
		 */
		class FSmokeShader : public FGlobalShader
		{
		public:
			/**
			 * A shader not yet compiled.
			 */
			FSmokeShader() = default;

			/**
			 * A compiled one.
			 */
			explicit FSmokeShader(const ShaderMetaType::CompiledShaderInitializerType& Initializer) : FGlobalShader(Initializer)
			{
			}

			/**
			 * Compiled for the stage's own platform.
			 */
			static bool ShouldCompilePermutation(const FGlobalShaderPermutationParameters& Parameters)
			{
				return IsFeatureLevelSupported(Parameters.Platform, ERHIFeatureLevel::SM6);
			}

			/**
			 * Names the screens' looks and motifs, as the materials have them.
			 */
			static void ModifyCompilationEnvironment(const FGlobalShaderPermutationParameters& Parameters, FShaderCompilerEnvironment& Environment)
			{
				FGlobalShader::ModifyCompilationEnvironment(Parameters, Environment);

				for (const TPair<FString, int32>& Define : ShowParameters::ShaderDefines())
				{
					Environment.SetDefine(*Define.Key, Define.Value);
				}
			}
		};

		BEGIN_SHADER_PARAMETER_STRUCT(FPuffParameters, )
		SHADER_PARAMETER_RDG_BUFFER_SRV(StructuredBuffer<FStageSmokePuff>, Puffs)
		SHADER_PARAMETER_RDG_BUFFER_SRV(StructuredBuffer<uint>, Bricks)
		SHADER_PARAMETER_RDG_BUFFER_SRV(StructuredBuffer<uint>, Tiles)
		SHADER_PARAMETER_RDG_BUFFER_SRV(StructuredBuffer<uint>, Listed)
		SHADER_PARAMETER_TEXTURE(Texture3D, LobeBlock)
		SHADER_PARAMETER_TEXTURE(Texture3D, AirBlock)
		SHADER_PARAMETER_SAMPLER(SamplerState, WrapSampler)
		SHADER_PARAMETER_SAMPLER(SamplerState, EdgeSampler)
		SHADER_PARAMETER(FVector3f, BoundsLow)
		SHADER_PARAMETER(FVector3f, BoundsHigh)
		SHADER_PARAMETER(float, Seconds)
		END_SHADER_PARAMETER_STRUCT()

		/**
		 * Gathers the puffs into the volume.
		 */
		class FSmokeFillCS final : public FSmokeShader
		{
			DECLARE_GLOBAL_SHADER(FSmokeFillCS);
			SHADER_USE_PARAMETER_STRUCT(FSmokeFillCS, FSmokeShader);

			BEGIN_SHADER_PARAMETER_STRUCT(FParameters, )
			SHADER_PARAMETER_STRUCT_INCLUDE(FPuffParameters, Smoke)
			SHADER_PARAMETER(FIntVector, FirstVoxel)
			SHADER_PARAMETER_RDG_TEXTURE_UAV(RWTexture3D<float2>, FilledVolume)
			END_SHADER_PARAMETER_STRUCT()
		};

		/**
		 * Follows the lights' rays through it.
		 */
		class FSmokeCrossCS final : public FSmokeShader
		{
			DECLARE_GLOBAL_SHADER(FSmokeCrossCS);
			SHADER_USE_PARAMETER_STRUCT(FSmokeCrossCS, FSmokeShader);

			BEGIN_SHADER_PARAMETER_STRUCT(FParameters, )
			SHADER_PARAMETER_STRUCT_INCLUDE(FPuffParameters, Smoke)
			SHADER_PARAMETER_RDG_TEXTURE(Texture3D<float2>, SmokeVolume)
			SHADER_PARAMETER_RDG_BUFFER_SRV(StructuredBuffer<FSmokeRays>, Rays)
			SHADER_PARAMETER_RDG_BUFFER_SRV(StructuredBuffer<uint2>, Groups)
			SHADER_PARAMETER(int32, ReachRows)
			SHADER_PARAMETER_RDG_TEXTURE_UAV(RWTexture2D<float4>, RunsOnLights)
			END_SHADER_PARAMETER_STRUCT()
		};

		/**
		 * Reads the picture the screens show.
		 */
		class FSmokeScreensCS final : public FSmokeShader
		{
			DECLARE_GLOBAL_SHADER(FSmokeScreensCS);
			SHADER_USE_PARAMETER_STRUCT(FSmokeScreensCS, FSmokeShader);

			BEGIN_SHADER_PARAMETER_STRUCT(FParameters, )
			SHADER_PARAMETER_RDG_BUFFER_SRV(StructuredBuffer<FSmokeRegion>, Regions)
			SHADER_PARAMETER_RDG_BUFFER_UAV(RWStructuredBuffer<float4>, RegionNits)
			SHADER_PARAMETER_TEXTURE(Texture2D, Turbulence)
			SHADER_PARAMETER_SAMPLER(SamplerState, WrapSampler)
			SHADER_PARAMETER_ARRAY(FVector4f, ShowScalars, [ScalarVectors])
			SHADER_PARAMETER(FVector4f, ShowPrimary)
			SHADER_PARAMETER(FVector4f, ShowSecondary)
			SHADER_PARAMETER(float, WhiteNits)
			END_SHADER_PARAMETER_STRUCT()
		};

		/**
		 * Gathers the light that falls on each cell.
		 */
		class FSmokeGatherCS final : public FSmokeShader
		{
			DECLARE_GLOBAL_SHADER(FSmokeGatherCS);
			SHADER_USE_PARAMETER_STRUCT(FSmokeGatherCS, FSmokeShader);

			BEGIN_SHADER_PARAMETER_STRUCT(FParameters, )
			SHADER_PARAMETER_STRUCT_INCLUDE(FPuffParameters, Smoke)
			SHADER_PARAMETER_RDG_TEXTURE(Texture3D<float2>, SmokeVolume)
			SHADER_PARAMETER_RDG_BUFFER_SRV(StructuredBuffer<FSmokeLight>, Lights)
			SHADER_PARAMETER(int32, LightCount)
			SHADER_PARAMETER_RDG_BUFFER_SRV(StructuredBuffer<FSmokeRegion>, Regions)
			SHADER_PARAMETER_RDG_BUFFER_SRV(StructuredBuffer<float4>, ShownRegions)
			SHADER_PARAMETER_TEXTURE(Texture2D, Reaches)
			SHADER_PARAMETER_RDG_TEXTURE(Texture2D, OnLights)
			SHADER_PARAMETER(float, BeamExtinction)
			SHADER_PARAMETER(FVector3f, Camera)
			SHADER_PARAMETER_RDG_TEXTURE_UAV(RWTexture3D<float4>, GatheredLight)
			SHADER_PARAMETER_RDG_TEXTURE_UAV(RWTexture3D<float4>, ScreensThrough)
			END_SHADER_PARAMETER_STRUCT()
		};

		/**
		 * Has the light trade between neighbouring cells once.
		 */
		class FSmokeSpreadCS final : public FSmokeShader
		{
			DECLARE_GLOBAL_SHADER(FSmokeSpreadCS);
			SHADER_USE_PARAMETER_STRUCT(FSmokeSpreadCS, FSmokeShader);

			BEGIN_SHADER_PARAMETER_STRUCT(FParameters, )
			SHADER_PARAMETER_RDG_TEXTURE(Texture3D<float4>, Gathered)
			SHADER_PARAMETER_RDG_TEXTURE(Texture3D<float4>, SpreadLight)
			SHADER_PARAMETER(FVector3f, HallNits)
			SHADER_PARAMETER_RDG_TEXTURE_UAV(RWTexture3D<float4>, SpreadOn)
			END_SHADER_PARAMETER_STRUCT()
		};

		/**
		 * Looks through the smoke along every pixel's ray.
		 */
		class FSmokeSeeCS final : public FSmokeShader
		{
			DECLARE_GLOBAL_SHADER(FSmokeSeeCS);
			SHADER_USE_PARAMETER_STRUCT(FSmokeSeeCS, FSmokeShader);

			BEGIN_SHADER_PARAMETER_STRUCT(FParameters, )
			SHADER_PARAMETER_STRUCT_REF(FViewUniformShaderParameters, View)
			SHADER_PARAMETER_RDG_UNIFORM_BUFFER(FSceneTextureUniformParameters, SceneTexturesStruct)
			SHADER_PARAMETER_STRUCT_INCLUDE(FPuffParameters, Smoke)
			SHADER_PARAMETER_RDG_TEXTURE(Texture3D<float2>, SmokeVolume)
			SHADER_PARAMETER_RDG_TEXTURE(Texture3D<float4>, SpreadLight)
			SHADER_PARAMETER_RDG_TEXTURE(Texture3D<float4>, ThroughFromScreens)
			SHADER_PARAMETER(FIntPoint, ViewStart)
			SHADER_PARAMETER(FIntPoint, ViewSize)
			SHADER_PARAMETER(int32, RunRows)
			SHADER_PARAMETER(FVector3f, Camera)
			SHADER_PARAMETER(FVector3f, HazeDensities)
			SHADER_PARAMETER(float, PixelAngle)
			SHADER_PARAMETER_RDG_TEXTURE_UAV(RWTexture2D<float4>, SeenSmoke)
			SHADER_PARAMETER_RDG_TEXTURE_UAV(RWTexture2D<float4>, RunsInView)
			END_SHADER_PARAMETER_STRUCT()
		};

		/**
		 * A colour's channels as the shaders take them.
		 */
		FVector3f Channels(const FLinearColor& Color)
		{
			return FVector3f(Color.R, Color.G, Color.B);
		}

		/**
		 * A buffer of the graph that holds a list, of one empty element where the list has none.
		 */
		template <typename TElement> FRDGBufferSRV* Buffered(FRDGBuilder& GraphBuilder, const TCHAR* const Name, const TArray<TElement>& List)
		{
			static const TArray<TElement> Nothing = {TElement()};
			return GraphBuilder.CreateSRV(CreateStructuredBuffer(GraphBuilder, Name, List.IsEmpty() ? Nothing : List));
		}

		/**
		 * How many groups cover so many cells, `Side` cells a group along each axis.
		 */
		FIntVector GroupsFor(const FIntVector& Cells, const int32 Side)
		{
			return FIntVector(FMath::DivideAndRoundUp(Cells.X, Side), FMath::DivideAndRoundUp(Cells.Y, Side), FMath::DivideAndRoundUp(Cells.Z, Side));
		}

		/**
		 * What a texture shows a shader, black where it is not there.
		 */
		FRHITexture* TextureOf(const UTexture* const Texture, FTexture* const Black)
		{
			FRHITexture* const Referenced = Texture ? Texture->TextureReference.TextureReferenceRHI.GetReference() : nullptr;
			return Referenced ? Referenced : Black->TextureRHI.GetReference();
		}
	}

	IMPLEMENT_GLOBAL_SHADER(FSmokeFillCS, "/Project/Perihelion/SmokeAir.usf", "Fill", SF_Compute);
	IMPLEMENT_GLOBAL_SHADER(FSmokeCrossCS, "/Project/Perihelion/SmokeAir.usf", "Cross", SF_Compute);
	IMPLEMENT_GLOBAL_SHADER(FSmokeScreensCS, "/Project/Perihelion/SmokeAir.usf", "Screens", SF_Compute);
	IMPLEMENT_GLOBAL_SHADER(FSmokeGatherCS, "/Project/Perihelion/SmokeAir.usf", "Gather", SF_Compute);
	IMPLEMENT_GLOBAL_SHADER(FSmokeSpreadCS, "/Project/Perihelion/SmokeAir.usf", "Spread", SF_Compute);
	IMPLEMENT_GLOBAL_SHADER(FSmokeSeeCS, "/Project/Perihelion/SmokeAir.usf", "See", SF_Compute);

	FSmokePass::FSmokePass(const FAutoRegister& AutoRegister, UWorld* const World) : FWorldSceneViewExtension(AutoRegister, World)
	{
	}

	void FSmokePass::Take(FSmokeFrame&& NewFrame)
	{
		ENQUEUE_RENDER_COMMAND(PerihelionTakeSmoke)([This = StaticCastSharedRef<FSmokePass>(AsShared()), NewFrame = MoveTemp(NewFrame)](FRHICommandListImmediate& /*Commands*/) mutable {
			This->Frame = MoveTemp(NewFrame);
		});
	}

	void FSmokePass::Take(const FSmokeTextures& Textures)
	{
		ENQUEUE_RENDER_COMMAND(PerihelionTakeSmokeTextures)([This = StaticCastSharedRef<FSmokePass>(AsShared()), Textures](FRHICommandListImmediate& /*Commands*/) {
			This->Lobes = TextureOf(Textures.Lobes, GBlackVolumeTexture);
			This->Air = TextureOf(Textures.Air, GBlackVolumeTexture);
			This->Turbulence = TextureOf(Textures.Turbulence, GBlackTexture);
			This->Reaches = Textures.Reaches->GetRenderTargetTexture();
			This->OnLights = Textures.OnLights->GetRenderTargetTexture();
			This->InView = Textures.InView->GetRenderTargetTexture();
			This->Seen = Textures.Seen->GetRenderTargetTexture();
		});
	}

	void FSmokePass::PreRenderTranslucencyDeferred_RenderThread(FRDGBuilder& GraphBuilder, const FSceneView& View)
	{
		if (!Seen || Frame.Lists.Puffs.IsEmpty() || !View.bIsGameView || View.bIsSceneCapture)
		{
			return;
		}

		RDG_EVENT_SCOPE_STAT(GraphBuilder, PerihelionSmoke, "PerihelionSmoke");
		const FGlobalShaderMap* const Shaders = GetGlobalShaderMap(View.GetFeatureLevel());
		const FSmokeLists& Lists = Frame.Lists;
		const FVector Low(SmokeLow[0], SmokeLow[1], SmokeLow[2]);
		const FVector Span(SmokeSpan[0], SmokeSpan[1], SmokeSpan[2]);

		FPuffParameters Smoke;
		Smoke.Puffs = Buffered(GraphBuilder, TEXT("Perihelion.Smoke.Puffs"), Lists.Puffs);
		Smoke.Bricks = Buffered(GraphBuilder, TEXT("Perihelion.Smoke.Bricks"), Lists.Bricks);
		Smoke.Tiles = Buffered(GraphBuilder, TEXT("Perihelion.Smoke.Tiles"), Lists.Tiles);
		Smoke.Listed = Buffered(GraphBuilder, TEXT("Perihelion.Smoke.Listed"), Lists.Listed);
		Smoke.LobeBlock = Lobes;
		Smoke.AirBlock = Air;
		Smoke.WrapSampler = TStaticSamplerState<SF_Trilinear, AM_Wrap, AM_Wrap, AM_Wrap>::GetRHI();
		Smoke.EdgeSampler = TStaticSamplerState<SF_Bilinear, AM_Clamp, AM_Clamp, AM_Clamp>::GetRHI();
		Smoke.BoundsLow = FVector3f(Lists.Bounds.Min);
		Smoke.BoundsHigh = FVector3f(Lists.Bounds.Max);
		Smoke.Seconds = Frame.Seconds;

		// How dense the smoke is, over the box that holds it; the rest of its air is clear.
		const FIntVector Voxels(SmokeVoxels[0], SmokeVoxels[1], SmokeVoxels[2]);
		FRDGTexture* const Volume = GraphBuilder.CreateTexture(FRDGTextureDesc::Create3D(Voxels, PF_G16R16F, FClearValueBinding::Black, TexCreate_ShaderResource | TexCreate_UAV), TEXT("Perihelion.Smoke.Volume"));
		AddClearUAVPass(GraphBuilder, GraphBuilder.CreateUAV(Volume), 0.0f);
		{
			const FVector First = (Lists.Bounds.Min - Low) / Span * FVector(Voxels);
			const FVector Last = (Lists.Bounds.Max - Low) / Span * FVector(Voxels);
			const FIntVector FirstVoxel(FMath::Max(FMath::FloorToInt32(First.X), 0), FMath::Max(FMath::FloorToInt32(First.Y), 0), FMath::Max(FMath::FloorToInt32(First.Z), 0));
			const FIntVector Filled(FMath::CeilToInt32(Last.X) - FirstVoxel.X, FMath::CeilToInt32(Last.Y) - FirstVoxel.Y, FMath::CeilToInt32(Last.Z) - FirstVoxel.Z);
			FSmokeFillCS::FParameters* const Parameters = GraphBuilder.AllocParameters<FSmokeFillCS::FParameters>();
			Parameters->Smoke = Smoke;
			Parameters->FirstVoxel = FirstVoxel;
			Parameters->FilledVolume = GraphBuilder.CreateUAV(Volume);
			FComputeShaderUtils::AddPass(GraphBuilder, RDG_EVENT_NAME("Fill %d puffs", Lists.Puffs.Num()), TShaderMapRef<FSmokeFillCS>(Shaders), Parameters, GroupsFor(Filled, 8));
		}

		// What of every light's ray passes it.
		FRDGTexture* const Runs = RegisterExternalTexture(GraphBuilder, OnLights, TEXT("Perihelion.Smoke.OnLights"));
		GraphBuilder.UseInternalAccessMode(Runs);

		if (!Frame.Groups.IsEmpty())
		{
			FSmokeCrossCS::FParameters* const Parameters = GraphBuilder.AllocParameters<FSmokeCrossCS::FParameters>();
			Parameters->Smoke = Smoke;
			Parameters->SmokeVolume = Volume;
			Parameters->Rays = Buffered(GraphBuilder, TEXT("Perihelion.Smoke.Rays"), Frame.Rays);
			Parameters->Groups = Buffered(GraphBuilder, TEXT("Perihelion.Smoke.Groups"), Frame.Groups);
			Parameters->ReachRows = LightReachLayout::ReachHeight;
			Parameters->RunsOnLights = GraphBuilder.CreateUAV(Runs);
			FComputeShaderUtils::AddPass(GraphBuilder, RDG_EVENT_NAME("Cross %d lights", Frame.Rays.Num()), TShaderMapRef<FSmokeCrossCS>(Shaders), Parameters, FIntVector(Frame.Groups.Num(), 1, 1));
		}

		// The picture the screens show, region by region.
		FRDGBufferSRV* const Regions = Buffered(GraphBuilder, TEXT("Perihelion.Smoke.Regions"), TArray<FSmokeRegion>(ScreenRegions()));
		FRDGBuffer* const Shown = GraphBuilder.CreateBuffer(FRDGBufferDesc::CreateStructuredDesc(sizeof(FVector4f), SmokeWallRegions), TEXT("Perihelion.Smoke.Screens"));
		{
			FSmokeScreensCS::FParameters* const Parameters = GraphBuilder.AllocParameters<FSmokeScreensCS::FParameters>();
			Parameters->Regions = Regions;
			Parameters->RegionNits = GraphBuilder.CreateUAV(Shown);
			Parameters->Turbulence = Turbulence;
			Parameters->WrapSampler = Smoke.WrapSampler;

			for (int32 Scalar = 0; Scalar < 4 * ScalarVectors; ++Scalar)
			{
				Parameters->ShowScalars[Scalar / 4][Scalar % 4] = Frame.ShowScalars.IsValidIndex(Scalar) ? Frame.ShowScalars[Scalar] : 0.0f;
			}

			Parameters->ShowPrimary = FVector4f(Frame.Primary);
			Parameters->ShowSecondary = FVector4f(Frame.Secondary);
			Parameters->WhiteNits = Frame.WhiteNits;
			FComputeShaderUtils::AddPass(GraphBuilder, RDG_EVENT_NAME("Screens"), TShaderMapRef<FSmokeScreensCS>(Shaders), Parameters, FIntVector(1, 1, 1));
		}

		// The light that falls on the smoke, and how it spreads there.
		const FIntVector Cells(SmokeLightCells[0], SmokeLightCells[1], SmokeLightCells[2]);
		const FRDGTextureDesc LightDesc = FRDGTextureDesc::Create3D(Cells, PF_FloatRGBA, FClearValueBinding::Black, TexCreate_ShaderResource | TexCreate_UAV);
		FRDGTexture* const Gathered = GraphBuilder.CreateTexture(LightDesc, TEXT("Perihelion.Smoke.Gathered"));
		FRDGTexture* const Through = GraphBuilder.CreateTexture(LightDesc, TEXT("Perihelion.Smoke.ThroughFromScreens"));
		const FVector Camera = StageSpace::PlanPosition(Frame.Stage.InverseTransformPosition(View.ViewMatrices.GetViewOrigin()));
		{
			FSmokeGatherCS::FParameters* const Parameters = GraphBuilder.AllocParameters<FSmokeGatherCS::FParameters>();
			Parameters->Smoke = Smoke;
			Parameters->SmokeVolume = Volume;
			Parameters->Lights = Buffered(GraphBuilder, TEXT("Perihelion.Smoke.Lights"), Frame.Lights);
			Parameters->LightCount = Frame.Lights.Num();
			Parameters->Regions = Regions;
			Parameters->ShownRegions = GraphBuilder.CreateSRV(Shown);
			Parameters->Reaches = Reaches;
			Parameters->OnLights = Runs;
			Parameters->BeamExtinction = Frame.BeamExtinction;
			Parameters->Camera = FVector3f(Camera);
			Parameters->GatheredLight = GraphBuilder.CreateUAV(Gathered);
			Parameters->ScreensThrough = GraphBuilder.CreateUAV(Through);
			FComputeShaderUtils::AddPass(GraphBuilder, RDG_EVENT_NAME("Gather %d lights", Frame.Lights.Num()), TShaderMapRef<FSmokeGatherCS>(Shaders), Parameters, GroupsFor(Cells, 4));
		}

		FRDGTexture* Spread = Gathered;

		for (int32 Turn = 0; Turn < FMath::Clamp(Spreads.GetValueOnRenderThread(), 1, 64); ++Turn)
		{
			FRDGTexture* const Next = GraphBuilder.CreateTexture(LightDesc, TEXT("Perihelion.Smoke.Spread"));
			FSmokeSpreadCS::FParameters* const Parameters = GraphBuilder.AllocParameters<FSmokeSpreadCS::FParameters>();
			Parameters->Gathered = Gathered;
			Parameters->SpreadLight = Spread;
			Parameters->HallNits = Channels(Frame.HallNits);
			Parameters->SpreadOn = GraphBuilder.CreateUAV(Next);
			FComputeShaderUtils::AddPass(GraphBuilder, RDG_EVENT_NAME("Spread"), TShaderMapRef<FSmokeSpreadCS>(Shaders), Parameters, GroupsFor(Cells, 4));
			Spread = Next;
		}

		// What the picture shows of it.
		FRDGTexture* const Picture = RegisterExternalTexture(GraphBuilder, Seen, TEXT("Perihelion.Smoke.Seen"));
		FRDGTexture* const PictureRuns = RegisterExternalTexture(GraphBuilder, InView, TEXT("Perihelion.Smoke.InView"));
		GraphBuilder.UseInternalAccessMode(Picture);
		GraphBuilder.UseInternalAccessMode(PictureRuns);
		{
			const FIntRect Rect = UE::FXRenderingUtils::GetRawViewRectUnsafe(View);
			const FIntPoint Size = Rect.Size().ComponentMin(Picture->Desc.Extent);
			FSmokeSeeCS::FParameters* const Parameters = GraphBuilder.AllocParameters<FSmokeSeeCS::FParameters>();
			Parameters->View = View.ViewUniformBuffer;
			Parameters->SceneTexturesStruct = CreateSceneTextureUniformBuffer(GraphBuilder, View, ESceneTextureSetupMode::SceneDepth);
			Parameters->Smoke = Smoke;
			Parameters->SmokeVolume = Volume;
			Parameters->SpreadLight = Spread;
			Parameters->ThroughFromScreens = Through;
			Parameters->ViewStart = Rect.Min;
			Parameters->ViewSize = Size;
			Parameters->RunRows = PictureRuns->Desc.Extent.Y / 2;
			Parameters->Camera = FVector3f(Camera);
			Parameters->HazeDensities = Channels(Frame.HazeDensities);
			Parameters->PixelAngle = static_cast<float>(2.0 / (View.ViewMatrices.GetProjectionMatrix().M[1][1] * FMath::Max(Rect.Height(), 1)));
			Parameters->SeenSmoke = GraphBuilder.CreateUAV(Picture);
			Parameters->RunsInView = GraphBuilder.CreateUAV(PictureRuns);
			FComputeShaderUtils::AddPass(GraphBuilder, RDG_EVENT_NAME("See %dx%d", Size.X, Size.Y), TShaderMapRef<FSmokeSeeCS>(Shaders), Parameters, FComputeShaderUtils::GetGroupCount(Size, 8));
		}

		// The materials of what shines in the air read all three outside the graph for the rest of the frame.
		for (FRDGTexture* const Written : {Runs, Picture, PictureRuns})
		{
			GraphBuilder.UseExternalAccessMode(Written, ERHIAccess::SRVMask);
		}
	}
}
