#include "ScreenCanvas.h"

#include "Engine/TextureRenderTarget2D.h"
#include "Engine/World.h"
#include "GenerateMips.h"
#include "Logging/StructuredLog.h"
#include "Misc/App.h"
#include "ProfilingDebugging/RealtimeGPUProfiler.h"
#include "RHIStaticStates.h"
#include "RenderGraphUtils.h"
#include "RenderingThread.h"
#include "SceneView.h"
#include "SceneViewExtension.h"
#include "ShaderParameterStruct.h"
#include "TextureResource.h"

#include "ScreenAtlas.h"
#include "Screens/ScreenDrawingPass.h"
#include "Screens/ScreenShader.h"
#include "Stage/StageLog.h"
#include "StageAssets.h"

DECLARE_GPU_STAT_NAMED(PerihelionScreens, TEXT("PerihelionScreens"));

namespace
{
	using namespace Perihelion;

	/**
	 * Draws one layer.
	 */
	class FScreenLayerCS final : public FScreenShader
	{
		DECLARE_GLOBAL_SHADER(FScreenLayerCS);
		SHADER_USE_PARAMETER_STRUCT(FScreenLayerCS, FScreenShader);

		/**
		 * The generator it is for.
		 */
		class FGenerator : SHADER_PERMUTATION_RANGE_INT("SCREEN_GENERATOR", 0, ScreenText::StageGeneratorEnd);

		/**
		 * A shader per generator.
		 */
		using FPermutationDomain = TShaderPermutationDomain<FGenerator>;

		/**
		 * Whether there is a shader for a generator: the SVGs have their own (`FScreenDrawingPass`).
		 */
		static bool ShouldCompilePermutation(const FGlobalShaderPermutationParameters& Parameters)
		{
			return FScreenShader::ShouldCompilePermutation(Parameters) && FPermutationDomain(Parameters.PermutationId).Get<FGenerator>() != ScreenText::StageGeneratorDrawing;
		}

		BEGIN_SHADER_PARAMETER_STRUCT(FParameters, )
		SHADER_PARAMETER_RDG_BUFFER_SRV(StructuredBuffer<FStageScreenLayer>, Layers)
		SHADER_PARAMETER_RDG_BUFFER_SRV(StructuredBuffer<FStageFaceMap>, Faces)
		SHADER_PARAMETER_RDG_BUFFER_SRV(StructuredBuffer<uint2>, Tiles)
		SHADER_PARAMETER_RDG_TEXTURE_UAV(RWTexture2D<float4>, Stack)
		END_SHADER_PARAMETER_STRUCT()
	};

	/**
	 * Puts a use's picture into the atlas.
	 */
	class FScreenComposeCS final : public FScreenShader
	{
		DECLARE_GLOBAL_SHADER(FScreenComposeCS);
		SHADER_USE_PARAMETER_STRUCT(FScreenComposeCS, FScreenShader);

		BEGIN_SHADER_PARAMETER_STRUCT(FParameters, )
		SHADER_PARAMETER_RDG_BUFFER_SRV(StructuredBuffer<FStageFaceMap>, Faces)
		SHADER_PARAMETER_RDG_BUFFER_SRV(StructuredBuffer<uint2>, Tiles)
		SHADER_PARAMETER_RDG_TEXTURE(Texture2D<float4>, Stack)
		SHADER_PARAMETER(float, Level)
		SHADER_PARAMETER(int, Crossing)
		SHADER_PARAMETER(float, Crossed)
		SHADER_PARAMETER(float, Torn)
		SHADER_PARAMETER(int, TornStep)
		SHADER_PARAMETER_RDG_TEXTURE_UAV(RWTexture2D<float4>, Atlas)
		END_SHADER_PARAMETER_STRUCT()
	};

	/**
	 * Holds a rectangle of the atlas to a share of the panels' full white.
	 */
	class FScreenHoldCS final : public FScreenShader
	{
		DECLARE_GLOBAL_SHADER(FScreenHoldCS);
		SHADER_USE_PARAMETER_STRUCT(FScreenHoldCS, FScreenShader);

		BEGIN_SHADER_PARAMETER_STRUCT(FParameters, )
		SHADER_PARAMETER(float, Held)
		SHADER_PARAMETER(FIntPoint, First)
		SHADER_PARAMETER(FIntPoint, End)
		SHADER_PARAMETER_RDG_TEXTURE_UAV(RWTexture2D<float4>, Atlas)
		END_SHADER_PARAMETER_STRUCT()
	};
}

IMPLEMENT_GLOBAL_SHADER(FScreenLayerCS, "/Project/Perihelion/ScreenLayer.usf", "Draw", SF_Compute);
IMPLEMENT_GLOBAL_SHADER(FScreenComposeCS, "/Project/Perihelion/ScreenCompose.usf", "Compose", SF_Compute);
IMPLEMENT_GLOBAL_SHADER(FScreenHoldCS, "/Project/Perihelion/ScreenHold.usf", "Hold", SF_Compute);

namespace
{
	/**
	 * The tiles that cover the faces of a use, each a face and the tile's first texel.
	 */
	TArray<FUintVector2> TilesOf(const TConstArrayView<ScreenText::FStageFaceMap> Faces)
	{
		TArray<FUintVector2> Tiles;

		for (int32 Face = 0; Face < Faces.Num(); ++Face)
		{
			for (int32 Down = 0; Down < Faces[Face].TexelsDown + 2 * ScreenAtlas::Gutter; Down += TileTexels)
			{
				for (int32 Across = 0; Across < Faces[Face].TexelsAcross + 2 * ScreenAtlas::Gutter; Across += TileTexels)
				{
					Tiles.Emplace(Face, static_cast<uint32>(Across) | static_cast<uint32>(Down) << 16U);
				}
			}
		}

		return Tiles;
	}

	/**
	 * The smallest rectangle of the atlas round the faces of a use, their gutters too.
	 */
	FIntRect TexelsOf(const TConstArrayView<ScreenText::FStageFaceMap> Faces)
	{
		FIntRect Texels(ScreenAtlas::Size, FIntPoint::ZeroValue);

		for (const ScreenText::FStageFaceMap& Face : Faces)
		{
			const FIntPoint Corner(Face.CornerAcross, Face.CornerDown);
			Texels.Min = Texels.Min.ComponentMin(Corner - ScreenAtlas::Gutter);
			Texels.Max = Texels.Max.ComponentMax(Corner + FIntPoint(Face.TexelsAcross, Face.TexelsDown) + ScreenAtlas::Gutter);
		}

		return Texels;
	}

	/**
	 * Draws the atlas in every frame of a world, ahead of the stage's other passes, which read it.
	 */
	class FScreenPass final : public FWorldSceneViewExtension
	{
	public:
		/**
		 * A pass for a world.
		 */
		FScreenPass(const FAutoRegister& AutoRegister, UWorld* const World) : FWorldSceneViewExtension(AutoRegister, World)
		{
		}

		/**
		 * Takes what the screens show and the texture it goes into. On the game thread.
		 */
		void Take(FScreenDrawing&& NewDrawing, FTextureRenderTargetResource* const Target)
		{
			ENQUEUE_RENDER_COMMAND(PerihelionTakeScreens)([This = StaticCastSharedRef<FScreenPass>(AsShared()), NewDrawing = MoveTemp(NewDrawing), Target](FRHICommandListImmediate& /*Commands*/) mutable {
				This->Drawing = MoveTemp(NewDrawing);
				This->Texture = Target->GetRenderTargetTexture();
				This->bIsDrawn = false;
			});
		}

		/**
		 * Before the stage's other passes.
		 */
		int32 GetPriority() const override
		{
			return 100;
		}

		/**
		 * Draws the pictures the first time a frame asks after they changed, whichever view that is.
		 */
		void PreRenderViewFamily_RenderThread(FRDGBuilder& GraphBuilder, FSceneViewFamily& Family) override
		{
			if (!Texture || bIsDrawn)
			{
				return;
			}

			bIsDrawn = true;
			Drawings.LetGo();
			RDG_EVENT_SCOPE_STAT(GraphBuilder, PerihelionScreens, "PerihelionScreens");
			RDG_GPU_STAT_SCOPE(GraphBuilder, PerihelionScreens);
			FRDGTexture* const Atlas = RegisterExternalTexture(GraphBuilder, Texture, TEXT("Perihelion.Screens"));
			AddClearUAVPass(GraphBuilder, GraphBuilder.CreateUAV(Atlas), FVector4f(0.0f, 0.0f, 0.0f, 1.0f));

			for (const FScreenUseDrawing& Use : Drawing.Uses)
			{
				DrawUse(GraphBuilder, Family.GetFeatureLevel(), Use, *Atlas);
			}

			Hold(GraphBuilder, Family.GetFeatureLevel(), FIntRect(FIntPoint::ZeroValue, ScreenAtlas::Size), 1.0f, *Atlas);

			for (const FScreenHeldFace& Held : Drawing.Held)
			{
				const ScreenAtlas::FFace& Face = ScreenAtlas::Faces()[Held.Face];
				Hold(GraphBuilder, Family.GetFeatureLevel(), FIntRect(Face.Corner - ScreenAtlas::Gutter, Face.Corner + Face.Texels + ScreenAtlas::Gutter), Held.Held, *Atlas);
			}

			FGenerateMips::ExecuteCompute(GraphBuilder, Family.GetFeatureLevel(), Atlas, TStaticSamplerState<SF_Bilinear, AM_Clamp, AM_Clamp>::GetRHI());
			GraphBuilder.UseExternalAccessMode(Atlas, ERHIAccess::SRVMask);
		}

	private:
		/**
		 * Holds the texels of a rectangle of the atlas to the panels' full white and to a share of that light.
		 */
		static void Hold(FRDGBuilder& GraphBuilder, const ERHIFeatureLevel::Type Level, const FIntRect& Texels, const float Share, FRDGTexture& Atlas)
		{
			FScreenHoldCS::FParameters* const Parameters = GraphBuilder.AllocParameters<FScreenHoldCS::FParameters>();
			Parameters->Held = Share;
			Parameters->First = Texels.Min;
			Parameters->End = Texels.Max;
			Parameters->Atlas = GraphBuilder.CreateUAV(&Atlas);
			FComputeShaderUtils::AddPass(GraphBuilder, RDG_EVENT_NAME("Hold to %.2f of full white", Share), TShaderMapRef<FScreenHoldCS>(GetGlobalShaderMap(Level)), Parameters, FComputeShaderUtils::GetGroupCount(Texels.Size(), TileTexels));
		}

		/**
		 * Draws a use's picture and puts it into the atlas.
		 */
		void DrawUse(FRDGBuilder& GraphBuilder, const ERHIFeatureLevel::Type Level, const FScreenUseDrawing& Use, FRDGTexture& Atlas)
		{
			if (Use.Faces.IsEmpty() || Use.Crossed <= 0.0f)
			{
				return;
			}

			const TArray<FUintVector2> Tiles = TilesOf(Use.Faces);
			const FScreenPlaces Places{.Faces = GraphBuilder.CreateSRV(CreateStructuredBuffer(GraphBuilder, TEXT("Perihelion.Screens.Faces"), Use.Faces)),
				.Tiles = GraphBuilder.CreateSRV(CreateStructuredBuffer(GraphBuilder, TEXT("Perihelion.Screens.Tiles"), Tiles)),
				.Texels = TexelsOf(Use.Faces),
				.Groups = FIntVector(Tiles.Num(), 1, 1)};

			FScreenComposeCS::FParameters* const Parameters = GraphBuilder.AllocParameters<FScreenComposeCS::FParameters>();
			Parameters->Faces = Places.Faces;
			Parameters->Tiles = Places.Tiles;
			Parameters->Stack = DrawStack(GraphBuilder, Level, Places, Use.Layers);
			Parameters->Level = Use.Level;
			Parameters->Crossing = Use.Crossing;
			Parameters->Crossed = Use.Crossed;
			Parameters->Torn = Use.Tear.Torn;
			Parameters->TornStep = Use.Tear.Step;
			Parameters->Atlas = GraphBuilder.CreateUAV(&Atlas);
			FComputeShaderUtils::AddPass(GraphBuilder, RDG_EVENT_NAME("Compose %d faces", Use.Faces.Num()), TShaderMapRef<FScreenComposeCS>(GetGlobalShaderMap(Level)), Parameters, Places.Groups);
		}

		/**
		 * Draws a stack of layers into a texture of its own, the lowest first.
		 */
		FRDGTexture* DrawStack(FRDGBuilder& GraphBuilder, const ERHIFeatureLevel::Type Level, const FScreenPlaces& Places, const TConstArrayView<FScreenLayerDrawing> Layers)
		{
			FRDGTexture* const Stack = GraphBuilder.CreateTexture(FRDGTextureDesc::Create2D(ScreenAtlas::Size, PF_FloatRGBA, FClearValueBinding::Black, TexCreate_ShaderResource | TexCreate_UAV), TEXT("Perihelion.Screens.Stack"));
			AddClearUAVPass(GraphBuilder, GraphBuilder.CreateUAV(Stack), FVector4f(0.0f, 0.0f, 0.0f, 1.0f));

			for (const FScreenLayerDrawing& Layer : Layers)
			{
				if (Layer.Level <= 0.0f)
				{
					continue;
				}

				if (Layer.Mask.IsEmpty())
				{
					DrawLayer(GraphBuilder, Level, Places, Layer, *Stack);
					continue;
				}

				FRDGTexture* const Beneath = GraphBuilder.CreateTexture(FRDGTextureDesc::Create2D(ScreenAtlas::Size, PF_FloatRGBA, FClearValueBinding::Black, TexCreate_ShaderResource), TEXT("Perihelion.Screens.Beneath"));
				AddCopyTexturePass(GraphBuilder, Stack, Beneath, Places.Texels.Min, Places.Texels.Min, Places.Texels.Size());
				DrawLayer(GraphBuilder, Level, Places, Layer, *Stack);
				Drawings.Mask(GraphBuilder, Level, Places, Layer.Mask[0], *Beneath, *Stack);
			}

			return Stack;
		}

		/**
		 * Draws a layer over the stack beneath it, as though nothing masked it.
		 */
		void DrawLayer(FRDGBuilder& GraphBuilder, const ERHIFeatureLevel::Type Level, const FScreenPlaces& Places, const FScreenLayerDrawing& Layer, FRDGTexture& Stack)
		{
			if (Layer.Drawing)
			{
				Drawings.Draw(GraphBuilder, Level, Places, Layer, Stack);

				return;
			}

			FScreenLayerCS::FParameters* const Parameters = GraphBuilder.AllocParameters<FScreenLayerCS::FParameters>();
			Parameters->Layers = GraphBuilder.CreateSRV(CreateStructuredBuffer(GraphBuilder, TEXT("Perihelion.Screens.Layer"), sizeof(ScreenText::FStageScreenLayer), 1, &Layer, sizeof(ScreenText::FStageScreenLayer)));
			Parameters->Faces = Places.Faces;
			Parameters->Tiles = Places.Tiles;
			Parameters->Stack = GraphBuilder.CreateUAV(&Stack);
			FScreenLayerCS::FPermutationDomain Permutation;
			Permutation.Set<FScreenLayerCS::FGenerator>(Layer.Generator);
			FComputeShaderUtils::AddPass(GraphBuilder, RDG_EVENT_NAME("Generator %d", Layer.Generator), TShaderMapRef<FScreenLayerCS>(GetGlobalShaderMap(Level), Permutation), Parameters, Places.Groups);
		}

		/**
		 * What the screens show. This and all below belong to the render thread.
		 */
		FScreenDrawing Drawing;

		/**
		 * The atlas.
		 */
		FTextureRHIRef Texture;

		/**
		 * The SVGs on the graphics card.
		 */
		FScreenDrawingPass Drawings;

		/**
		 * Whether the atlas holds it already.
		 */
		bool bIsDrawn = false;
	};
}

void UPerihelionScreenCanvas::Show(FScreenDrawing&& Drawing)
{
	UWorld* const World = GetWorld();

	if (!FApp::CanEverRender() || !World || !World->IsGameWorld())
	{
		return;
	}

	if (!Pass)
	{
		const FString Package = StageAssets::TexturePath(ScreenAtlas::Texture);
		Atlas = LoadObject<UTextureRenderTarget2D>(nullptr, *StageAssets::ObjectPath(Package), nullptr, LOAD_NoWarn | LOAD_Quiet);
		Pass = FSceneViewExtensions::NewExtension<FScreenPass>(World);

		if (!Atlas)
		{
			UE_LOGFMT(LogPerihelionStage, Error, "The screens stay dark: the Generator has not written {Atlas} (npm run unreal:generate).", Package);
		}
	}

	if (Atlas)
	{
		StaticCastSharedPtr<FScreenPass>(Pass)->Take(MoveTemp(Drawing), Atlas->GameThread_GetRenderTargetResource());
	}
}

void UPerihelionScreenCanvas::EndPlay(const EEndPlayReason::Type Reason)
{
	Pass.Reset();
	Super::EndPlay(Reason);
}
