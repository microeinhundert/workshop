#include "LightReach.h"

#include "Async/Async.h"
#include "Components/PrimitiveComponent.h"
#include "DataDrivenShaderPlatformInfo.h"
#include "Engine/TextureRenderTarget2D.h"
#include "Engine/World.h"
#include "FXRenderingUtils.h"
#include "GameFramework/Actor.h"
#include "GlobalShader.h"
#include "HAL/IConsoleManager.h"
#include "Logging/StructuredLog.h"
#include "Misc/App.h"
#include "ProfilingDebugging/RealtimeGPUProfiler.h"
#include "RHIGPUReadback.h"
#include "RenderGraphUtils.h"
#include "RenderingThread.h"
#include "SceneInterface.h"
#include "SceneRendererInterface.h"
#include "SceneUniformBuffer.h"
#include "SceneView.h"
#include "SceneViewExtension.h"
#include "ShaderCompilerCore.h"
#include "ShaderParameterStruct.h"
#include "TextureResource.h"

#include "Stage/StageLog.h"
#include "StageSpace.h"

DECLARE_GPU_STAT_NAMED(PerihelionLightReach, TEXT("PerihelionLightReach"));

namespace
{
	using namespace Perihelion;

	/**
	 * Whether the rays are traced: a switch to measure what that costs, and to see the light run through everything as
	 * it would without.
	 */
	TAutoConsoleVariable<int32> IsTracedVariable(TEXT("Perihelion.LightReach.Trace"), 1, TEXT("1 ends the lights at the first solid thing in their way, 0 lets them run to the hall's own surfaces."), ECVF_RenderThreadSafe);

	/**
	 * How many rays a group of the pass traces.
	 */
	constexpr int32 RaysPerGroup = 64;

	/**
	 * One light's rays as the pass reads them (`FLightReachPatch` in `Shaders/LightReach.usf`): in Unreal's world,
	 * centimetres.
	 */
	struct FLightReachPatch
	{
		/**
		 * Where the rays start.
		 */
		FVector3f Origin = FVector3f::ZeroVector;

		/**
		 * The rectangle's first texel, its column in the low half and its row in the high.
		 */
		uint32 Texel = 0;

		/**
		 * The first ray's direction.
		 */
		FVector3f Corner = FVector3f::ZeroVector;

		/**
		 * The rectangle's size, packed as its texel is.
		 */
		uint32 Size = 0;

		/**
		 * What takes the first ray's direction to the last's of the same row.
		 */
		FVector3f Across = FVector3f::ZeroVector;

		/**
		 * The component of the piece passed over, by its identity in the scene; 0 for none.
		 */
		uint32 PassedComponent = 0;

		/**
		 * What takes the first ray's direction to the last's of the same column.
		 */
		FVector3f Up = FVector3f::ZeroVector;

		/**
		 * Which instance of that component is passed over.
		 */
		uint32 PassedInstance = 0;

		/**
		 * How far along each ray its light begins.
		 */
		float Begins = 0.0f;
	};

	/**
	 * Two counts of texels in one number, as the pass reads them.
	 */
	uint32 Packed(const FIntPoint& Texels)
	{
		return static_cast<uint32>(Texels.X) | static_cast<uint32>(Texels.Y) << 16U;
	}

	/**
	 * A direction of the stage plan, of any length, in the world the stage stands in.
	 */
	FVector3f InWorld(const FTransform& Stage, const FVector& Plan)
	{
		return FVector3f(Stage.TransformVectorNoScale(StageSpace::Direction(Plan)));
	}

	/**
	 * A light's rays as the pass reads them, for a stage that stands where its transform says.
	 */
	FLightReachPatch PatchOf(const FLightRays& Light, const FTransform& Stage)
	{
		const UPrimitiveComponent* const Passed = Light.PassedOver.Component.Get();

		return {.Origin = FVector3f(Stage.TransformPosition(StageSpace::Position(Light.Start))),
			.Texel = Packed(Light.Texel),
			.Corner = InWorld(Stage, Light.First),
			.Size = Packed(Light.Size),
			.Across = InWorld(Stage, Light.Across),
			.PassedComponent = Passed ? Passed->GetPrimitiveSceneId().PrimIDValue : 0,
			.Up = InWorld(Stage, Light.Up),
			.PassedInstance = static_cast<uint32>(Light.PassedOver.Instance),
			.Begins = static_cast<float>(Light.Begins * StageSpace::CentimetresPerMetre)};
	}

	/**
	 * The shader that traces the rays.
	 */
	class FLightReachCS : public FGlobalShader
	{
		DECLARE_GLOBAL_SHADER(FLightReachCS);
		SHADER_USE_PARAMETER_STRUCT(FLightReachCS, FGlobalShader);

		BEGIN_SHADER_PARAMETER_STRUCT(FParameters, )
		SHADER_PARAMETER_STRUCT_REF(FViewUniformShaderParameters, View)
		SHADER_PARAMETER_RDG_UNIFORM_BUFFER(FSceneUniformParameters, Scene)
		SHADER_PARAMETER_RDG_BUFFER_SRV(StructuredBuffer<FLightReachPatch>, Patches)
		SHADER_PARAMETER_RDG_BUFFER_SRV(StructuredBuffer<uint2>, Groups)
		SHADER_PARAMETER_RDG_BUFFER_SRV(RaytracingAccelerationStructure, Solids)
		SHADER_PARAMETER_RDG_TEXTURE_UAV(RWTexture2D<float>, Reaches)
		END_SHADER_PARAMETER_STRUCT()

		/**
		 * Compiled where the renderer builds a ray-traced scene a compute shader can ask.
		 */
		static bool ShouldCompilePermutation(const FGlobalShaderPermutationParameters& Parameters)
		{
			return IsRayTracingEnabledForProject(Parameters.Platform) && RHISupportsInlineRayTracing(Parameters.Platform);
		}

		/**
		 * Asks the compiler for what tracing from a compute shader needs.
		 */
		static void ModifyCompilationEnvironment(const FGlobalShaderPermutationParameters& Parameters, FShaderCompilerEnvironment& Environment)
		{
			FGlobalShader::ModifyCompilationEnvironment(Parameters, Environment);
			Environment.CompilerFlags.Add(CFLAG_InlineRayTracing);
			Environment.CompilerFlags.Add(CFLAG_Wave32);
			Environment.SetDefine(TEXT("LIGHT_REACH_GROUP"), RaysPerGroup);
			// What a hit belongs to is looked up in the scene's table, not in the one primitive a mesh pass binds.
			Environment.SetDefine(TEXT("VF_SUPPORTS_PRIMITIVE_SCENE_DATA"), 1);
		}
	};
}

IMPLEMENT_GLOBAL_SHADER(FLightReachCS, "/Project/Perihelion/LightReach.usf", "Trace", SF_Compute);

namespace
{
	/**
	 * Traces the lights' rays in every frame of a world's game view, as soon as the renderer has built its ray-traced
	 * scene for that frame.
	 */
	class FLightReachPass final : public FWorldSceneViewExtension
	{
	public:
		/**
		 * A pass for a world.
		 */
		FLightReachPass(const FAutoRegister& AutoRegister, UWorld* const World) : FWorldSceneViewExtension(AutoRegister, World)
		{
		}

		/**
		 * Takes new rays and the texture their reaches go into. On the game thread.
		 */
		void Take(TArray<FLightReachPatch>&& NewPatches, TArray<FUintVector2>&& NewGroups, FTextureRenderTargetResource* const Target)
		{
			ENQUEUE_RENDER_COMMAND(PerihelionTakeLightRays)([This = StaticCastSharedRef<FLightReachPass>(AsShared()), Patches = MoveTemp(NewPatches), Groups = MoveTemp(NewGroups), Target](FRHICommandListImmediate& /*Commands*/) mutable {
				This->Patches = MoveTemp(Patches);
				This->Groups = MoveTemp(Groups);
				This->Texture = Target->GetRenderTargetTexture();
			});
		}

		/**
		 * Reads the next frame's reaches back, row by row from the first texel on. On the game thread, which gets them
		 * a few frames later.
		 */
		void ReadNext(TFunction<void(TArray<float>&&)>&& NewReader)
		{
			ENQUEUE_RENDER_COMMAND(PerihelionReadLightReach)([This = StaticCastSharedRef<FLightReachPass>(AsShared()), NewReader = MoveTemp(NewReader)](FRHICommandListImmediate& /*Commands*/) mutable {
				This->Reader = MoveTemp(NewReader);
				This->Readback.Reset();
			});
		}

		/**
		 * Asks to be called once the ray-traced scene stands, in the frames with rays to trace.
		 */
		ESceneViewExtensionFlags GetFlags() const override
		{
			return IsAsked() ? ESceneViewExtensionFlags::SubscribesToPostTLASBuild : ESceneViewExtensionFlags::None;
		}

		/**
		 * Empties the texture before anything of the frame is drawn, so a frame without a ray-traced scene never shows
		 * the reaches of an earlier one.
		 */
		void PreRenderViewFamily_RenderThread(FRDGBuilder& GraphBuilder, FSceneViewFamily& Family) override
		{
			if (!Texture || !IsWatched(Family))
			{
				return;
			}

			bIsTraced = false;
			FRDGTexture* const Reaches = RegisterExternalTexture(GraphBuilder, Texture, TEXT("Perihelion.LightReach"));
			AddClearUAVPass(GraphBuilder, GraphBuilder.CreateUAV(Reaches), FVector4f(LightReachLayout::NothingMet));
			GraphBuilder.UseExternalAccessMode(Reaches, ERHIAccess::SRVMask);
		}

		/**
		 * Traces the rays.
		 */
		void PostTLASBuild_RenderThread(FRDGBuilder& GraphBuilder, FSceneView& View) override
		{
			if (!Texture || !IsAsked() || !IsWatched(*View.Family))
			{
				return;
			}

			FRDGBufferSRV* const Solids = UE::FXRenderingUtils::RayTracing::GetRayTracingSceneViewRDG(*View.Family->Scene, View);

			if (!Solids)
			{
				return;
			}

			RDG_EVENT_SCOPE_STAT(GraphBuilder, PerihelionLightReach, "PerihelionLightReach");
			FRDGTexture* const Reaches = RegisterExternalTexture(GraphBuilder, Texture, TEXT("Perihelion.LightReach"));
			GraphBuilder.UseInternalAccessMode(Reaches);

			FLightReachCS::FParameters* const Parameters = GraphBuilder.AllocParameters<FLightReachCS::FParameters>();
			Parameters->View = View.ViewUniformBuffer;
			Parameters->Scene = GetSceneUniformBufferRef(GraphBuilder, View);
			Parameters->Patches = GraphBuilder.CreateSRV(CreateStructuredBuffer(GraphBuilder, TEXT("Perihelion.LightReach.Patches"), Patches));
			Parameters->Groups = GraphBuilder.CreateSRV(CreateStructuredBuffer(GraphBuilder, TEXT("Perihelion.LightReach.Groups"), Groups));
			Parameters->Solids = Solids;
			Parameters->Reaches = GraphBuilder.CreateUAV(Reaches);
			FComputeShaderUtils::AddPass(GraphBuilder, RDG_EVENT_NAME("Trace %d lights", Patches.Num()), TShaderMapRef<FLightReachCS>(GetGlobalShaderMap(View.GetFeatureLevel())), Parameters, FIntVector(Groups.Num(), 1, 1));

			if (Reader && !Readback)
			{
				Readback = MakeUnique<FRHIGPUTextureReadback>(TEXT("Perihelion.LightReach"));
				AddEnqueueCopyPass(GraphBuilder, Readback.Get(), Reaches);
			}

			// The lights, the fog and the lights' own meshes read it outside the graph for the rest of the frame.
			GraphBuilder.UseExternalAccessMode(Reaches, ERHIAccess::SRVMask);
			bIsTraced = true;
		}

		/**
		 * Says so once where a frame had rays and no ray-traced scene, and hands on what was read back once it has
		 * arrived.
		 */
		void PostRenderViewFamily_RenderThread(FRDGBuilder& /*GraphBuilder*/, FSceneViewFamily& Family) override
		{
			if (!IsWatched(Family))
			{
				return;
			}

			if (const TOptional<FString> Line = Watch.Observe(IsAsked(), bIsTraced))
			{
				UE_LOGFMT(LogPerihelionStage, Error, "{Line}", *Line);
			}

			if (Readback && Readback->IsReady())
			{
				Deliver();
			}
		}

	private:
		/**
		 * Whether there are rays to trace.
		 */
		bool IsAsked() const
		{
			return !Patches.IsEmpty() && IsTracedVariable.GetValueOnAnyThread() != 0;
		}

		/**
		 * Hands what was read back to the one that asked for it.
		 */
		void Deliver()
		{
			int32 RowTexels = 0;
			const float* const Read = static_cast<const float*>(Readback->Lock(RowTexels));
			TArray<float> Copied;
			Copied.Reserve(LightReachLayout::ReachWidth * LightReachLayout::ReachHeight);

			for (int32 Row = 0; Row < LightReachLayout::ReachHeight; ++Row)
			{
				Copied.Append(Read + Row * RowTexels, LightReachLayout::ReachWidth);
			}

			Readback->Unlock();
			Readback.Reset();
			AsyncTask(ENamedThreads::GameThread, [Reader = MoveTemp(Reader), Copied = MoveTemp(Copied)]() mutable {
				Reader(MoveTemp(Copied));
			});
			Reader.Reset();
		}

		/**
		 * Whether a view family is the one the game is watched through, not a capture of the scene for a reflection.
		 */
		static bool IsWatched(const FSceneViewFamily& Family)
		{
			return Family.Scene != nullptr && Family.Views.Num() > 0 && Family.Views[0]->bIsGameView && !Family.Views[0]->bIsSceneCapture;
		}

		/**
		 * The lights' rays. This and all below belong to the render thread.
		 */
		TArray<FLightReachPatch> Patches;

		/**
		 * What each group traces: which light, and from which of its rays on.
		 */
		TArray<FUintVector2> Groups;

		/**
		 * The reach texture.
		 */
		FTextureRHIRef Texture;

		/**
		 * Whether this frame's rays were traced.
		 */
		bool bIsTraced = false;

		/**
		 * What says when they are not.
		 */
		FLightReachWatch Watch;

		/**
		 * Who wants the next frame's reaches; none where nobody does.
		 */
		TFunction<void(TArray<float>&&)> Reader;

		/**
		 * Those reaches on their way back from the graphics card; none where nothing is.
		 */
		TUniquePtr<FRHIGPUTextureReadback> Readback;
	};
}

namespace Perihelion
{
	FVector FLightRays::Direction(const FIntPoint& Ray) const
	{
		const FVector2D Along(static_cast<double>(Ray.X) / FMath::Max(Size.X - 1, 1), static_cast<double>(Ray.Y) / FMath::Max(Size.Y - 1, 1));

		return (First + Along.X * Across + Along.Y * Up).GetSafeNormal();
	}

	TOptional<FString> FLightReachWatch::Observe(const bool bIsAsked, const bool bIsTraced)
	{
		if (bHasSaid || !bIsAsked || bIsTraced)
		{
			return {};
		}

		bHasSaid = true;

		return FString(TEXT("The lights' reaches are not traced, since the renderer built no ray-traced scene (r.RayTracing, or a graphics card without it): every light runs to the hall's own surfaces, through whatever hangs in its way."));
	}
}

void UPerihelionLightReach::Forget()
{
	Rays.Reset();
}

void UPerihelionLightReach::Ask(const FLightRays& Light)
{
	checkf(Light.Size.X > 0 && Light.Size.Y > 0 && Light.Texel.GetMin() >= 0 && Light.Texel.X + Light.Size.X <= LightReachLayout::ReachWidth && Light.Texel.Y + Light.Size.Y <= LightReachLayout::ReachHeight, TEXT("A light's rays lie in the reach texture."));
	Rays.Add(Light);
}

void UPerihelionLightReach::Trace()
{
	UWorld* const World = GetWorld();

	if (!FApp::CanEverRender() || !World || !World->IsGameWorld())
	{
		return;
	}

	const FTransform ToWorld = GetOwner()->GetActorTransform();
	TArray<FLightReachPatch> Patches;
	TArray<FUintVector2> Groups;
	Patches.Reserve(Rays.Num());

	for (const FLightRays& Light : Rays)
	{
		for (int32 From = 0; From < Light.Size.X * Light.Size.Y; From += RaysPerGroup)
		{
			Groups.Emplace(Patches.Num(), From);
		}

		Patches.Add(PatchOf(Light, ToWorld));
	}

	if (!Pass)
	{
		Pass = FSceneViewExtensions::NewExtension<FLightReachPass>(World);
	}

	StaticCastSharedPtr<FLightReachPass>(Pass)->Take(MoveTemp(Patches), MoveTemp(Groups), Texture().GameThread_GetRenderTargetResource());
}

void UPerihelionLightReach::ReadNext(TFunction<void(TArray<float>&&)>&& Reader)
{
	if (Pass)
	{
		StaticCastSharedPtr<FLightReachPass>(Pass)->ReadNext(MoveTemp(Reader));
	}
}

UTextureRenderTarget2D& UPerihelionLightReach::Texture()
{
	if (!Reaches)
	{
		Reaches = NewObject<UTextureRenderTarget2D>(this);
		Reaches->RenderTargetFormat = RTF_R32f;
		Reaches->ClearColor = FLinearColor(LightReachLayout::NothingMet, LightReachLayout::NothingMet, LightReachLayout::NothingMet);
		Reaches->bCanCreateUAV = true;
		Reaches->Filter = TF_Nearest;
		Reaches->InitAutoFormat(LightReachLayout::ReachWidth, LightReachLayout::ReachHeight);
		Reaches->UpdateResourceImmediate(true);
	}

	return *Reaches;
}

void UPerihelionLightReach::EndPlay(const EEndPlayReason::Type Reason)
{
	Pass.Reset();
	Super::EndPlay(Reason);
}
