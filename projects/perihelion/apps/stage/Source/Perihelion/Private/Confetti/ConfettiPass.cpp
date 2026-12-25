#include "Confetti/ConfettiPass.h"

#include "Algo/Find.h"
#include "DataDrivenShaderPlatformInfo.h"
#include "FXRenderingUtils.h"
#include "GlobalRenderResources.h"
#include "GlobalShader.h"
#include "Logging/StructuredLog.h"
#include "ProfilingDebugging/RealtimeGPUProfiler.h"
#include "RHIStaticStates.h"
#include "RenderGraphUtils.h"
#include "RenderUtils.h"
#include "RenderingThread.h"
#include "SceneInterface.h"
#include "SceneRenderTargetParameters.h"
#include "SceneView.h"
#include "ShaderCompilerCore.h"
#include "ShaderParameterStruct.h"
#include "TextureResource.h"
#include "UnrealClient.h"

#include "ConfettiCannons.h"
#include "ConfettiCatchUp.h"
#include "ConfettiFall.h"
#include "FixturePersonality.h"
#include "LaserBeams.h"
#include "RigLights.h"
#include "ShowParameters.h"
#include "Stage/StagePassShader.h"
#include "StageSpace.h"

DECLARE_GPU_STAT_NAMED(PerihelionConfetti, TEXT("PerihelionConfetti"));

namespace Perihelion
{
	namespace
	{
		using namespace ConfettiLayout;

		/**
		 * What the confetti says of itself.
		 */
		DEFINE_LOG_CATEGORY_STATIC(LogPerihelionConfetti, Log, All);

		/**
		 * The frames in which the map of the ground is drawn: at once, so a held moment shows its confetti soon, and
		 * again once the scene's triangles are sure to have arrived.
		 */
		constexpr int32 GroundFrames[] = {2, 20, 90};

		/**
		 * How many texels of the ground's map may differ from the one before it without the fall starting again, a
		 * thousandth of them all, 8 m²: a stand or a riser that arrived late is more, the players moving are less.
		 */
		constexpr uint32 GroundStir = ConfettiGroundTexels * ConfettiGroundTexels / 1000;

		/**
		 * Whether a frame works out a bounded part of the fall.
		 */
		TAutoConsoleVariable<bool> IsCatchUpBounded(
			TEXT("Perihelion.Confetti.CatchUp"), true, TEXT("Whether the confetti catches up with a late moment over several frames, a bounded part of its fall in each; 0 works the whole fall out in one frame."), ECVF_RenderThreadSafe);

		/**
		 * How many steps one pass takes the pieces on at most: a jump of a minute takes ten passes.
		 */
		constexpr int32 MostSteps = 64;

		/**
		 * The longest a shot is followed, seconds: by then its last piece has come down long ago.
		 */
		constexpr double LongestFall = 600.0;

		/**
		 * A piece in a shot's buffer, bytes (`FStageConfettiPiece`).
		 */
		constexpr uint32 PieceBytes = 16;

		/**
		 * A quad of a piece in the picture, bytes (`FStageConfettiShown`).
		 */
		constexpr uint32 ShownBytes = 60;

		/**
		 * How many counts the passes keep of the pieces.
		 */
		constexpr uint32 CountNumbers = 6;

		/**
		 * How many vectors hold the show's scalars.
		 */
		constexpr int32 ScalarVectors = 5;
		static_assert(UE_ARRAY_COUNT(ShowParameters::Scalars) <= 4 * ScalarVectors, "The show's scalars fit the shader's vectors.");
		static_assert(RigLights::BeamDataFloats == 4 * ConfettiBeamRows, "A beam's numbers fill the shader's rows.");
		static_assert(FixtureCount <= 32 * ConfettiBeamWords, "Every head has its bit.");

		/**
		 * How far from a person's axis a cell of the map still names them, metres: past the shoulders and a cell more.
		 */
		constexpr double PersonReach = 0.33;

		/**
		 * Draws the map of the ground.
		 */
		class FConfettiGroundCS final : public FStagePassShader
		{
			DECLARE_GLOBAL_SHADER(FConfettiGroundCS);
			SHADER_USE_PARAMETER_STRUCT(FConfettiGroundCS, FStagePassShader);

			BEGIN_SHADER_PARAMETER_STRUCT(FParameters, )
			SHADER_PARAMETER_STRUCT_REF(FViewUniformShaderParameters, View)
			SHADER_PARAMETER_RDG_BUFFER_SRV(RaytracingAccelerationStructure, Solids)
			SHADER_PARAMETER_RDG_TEXTURE_UAV(RWTexture2D<float>, GroundDrawn)
			SHADER_PARAMETER_RDG_TEXTURE(Texture2D<float>, GroundBefore)
			SHADER_PARAMETER_RDG_BUFFER_UAV(RWStructuredBuffer<uint>, Changed)
			END_SHADER_PARAMETER_STRUCT()

			/**
			 * Compiled where a compute shader can ask the ray-traced scene.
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
			}
		};

		/**
		 * Takes the pieces of a shot on.
		 */
		class FConfettiFallCS final : public FStagePassShader
		{
			DECLARE_GLOBAL_SHADER(FConfettiFallCS);
			SHADER_USE_PARAMETER_STRUCT(FConfettiFallCS, FStagePassShader);

			BEGIN_SHADER_PARAMETER_STRUCT(FParameters, )
			SHADER_PARAMETER_RDG_BUFFER_SRV(StructuredBuffer<float4>, Barrels)
			SHADER_PARAMETER(float, Load)
			SHADER_PARAMETER(int32, PieceCount)
			SHADER_PARAMETER_RDG_TEXTURE(Texture2D<float>, GroundMap)
			SHADER_PARAMETER_RDG_BUFFER_SRV(StructuredBuffer<uint>, Standing)
			SHADER_PARAMETER_RDG_BUFFER_SRV(StructuredBuffer<float4>, People)
			SHADER_PARAMETER(int32, PersonCount)
			SHADER_PARAMETER_RDG_BUFFER_UAV(RWStructuredBuffer<FStageConfettiPiece>, Falling)
			SHADER_PARAMETER(int32, FirstStep)
			SHADER_PARAMETER(int32, StepCount)
			END_SHADER_PARAMETER_STRUCT()
		};

		/**
		 * Reads the picture the screens show.
		 */
		class FConfettiScreensCS final : public FStagePassShader
		{
			DECLARE_GLOBAL_SHADER(FConfettiScreensCS);
			SHADER_USE_PARAMETER_STRUCT(FConfettiScreensCS, FStagePassShader);

			BEGIN_SHADER_PARAMETER_STRUCT(FParameters, )
			SHADER_PARAMETER_RDG_BUFFER_SRV(StructuredBuffer<FConfettiRegion>, Regions)
			SHADER_PARAMETER(int32, RegionCount)
			SHADER_PARAMETER_RDG_BUFFER_UAV(RWStructuredBuffer<float4>, RegionNits)
			SHADER_PARAMETER_TEXTURE(Texture2D, Turbulence)
			SHADER_PARAMETER_SAMPLER(SamplerState, WrapSampler)
			SHADER_PARAMETER_ARRAY(FVector4f, ShowScalars, [ScalarVectors])
			SHADER_PARAMETER_ARRAY(FVector4f, ShowVectors, [ShowParameters::VectorCount])
			SHADER_PARAMETER(float, WhiteNits)
			END_SHADER_PARAMETER_STRUCT()
		};

		/**
		 * Finds the light in each cell of the hall's air.
		 */
		class FConfettiNearCS final : public FStagePassShader
		{
			DECLARE_GLOBAL_SHADER(FConfettiNearCS);
			SHADER_USE_PARAMETER_STRUCT(FConfettiNearCS, FStagePassShader);

			BEGIN_SHADER_PARAMETER_STRUCT(FParameters, )
			SHADER_PARAMETER_RDG_BUFFER_SRV(StructuredBuffer<FConfettiRegion>, Regions)
			SHADER_PARAMETER(int32, RegionCount)
			SHADER_PARAMETER_RDG_BUFFER_SRV(StructuredBuffer<float4>, ShownRegions)
			SHADER_PARAMETER_RDG_BUFFER_SRV(StructuredBuffer<float4>, Fires)
			SHADER_PARAMETER(int32, FireCount)
			SHADER_PARAMETER(FVector3f, HallNits)
			SHADER_PARAMETER_RDG_BUFFER_SRV(StructuredBuffer<float4>, Beams)
			SHADER_PARAMETER(int32, BeamCount)
			SHADER_PARAMETER_RDG_BUFFER_UAV(RWStructuredBuffer<uint>, BeamsNear)
			SHADER_PARAMETER_RDG_BUFFER_SRV(StructuredBuffer<float4>, Lasers)
			SHADER_PARAMETER(int32, LaserCount)
			SHADER_PARAMETER_RDG_BUFFER_UAV(RWStructuredBuffer<uint>, LasersNear)
			SHADER_PARAMETER_RDG_TEXTURE_UAV(RWTexture3D<float4>, RoundRed)
			SHADER_PARAMETER_RDG_TEXTURE_UAV(RWTexture3D<float4>, RoundGreen)
			SHADER_PARAMETER_RDG_TEXTURE_UAV(RWTexture3D<float4>, RoundBlue)
			END_SHADER_PARAMETER_STRUCT()
		};

		/**
		 * Keeps how far the solid things of a picture stand.
		 */
		class FConfettiCoverCS final : public FStagePassShader
		{
			DECLARE_GLOBAL_SHADER(FConfettiCoverCS);
			SHADER_USE_PARAMETER_STRUCT(FConfettiCoverCS, FStagePassShader);

			BEGIN_SHADER_PARAMETER_STRUCT(FParameters, )
			SHADER_PARAMETER_RDG_UNIFORM_BUFFER(FSceneTextureUniformParameters, SceneTexturesStruct)
			SHADER_PARAMETER(FIntPoint, ViewStart)
			SHADER_PARAMETER(FIntPoint, ViewSize)
			SHADER_PARAMETER_RDG_TEXTURE_UAV(RWTexture2D<float>, Covered)
			END_SHADER_PARAMETER_STRUCT()
		};

		// The light there is as the pieces are lit by it.
		BEGIN_SHADER_PARAMETER_STRUCT(FConfettiLit, )
		SHADER_PARAMETER_RDG_BUFFER_SRV(StructuredBuffer<float4>, Beams)
		SHADER_PARAMETER(int32, BeamCount)
		SHADER_PARAMETER_RDG_BUFFER_SRV(StructuredBuffer<uint>, BeamsNear)
		SHADER_PARAMETER_RDG_BUFFER_SRV(StructuredBuffer<float4>, Lasers)
		SHADER_PARAMETER(int32, LaserCount)
		SHADER_PARAMETER_RDG_BUFFER_SRV(StructuredBuffer<uint>, LasersNear)
		SHADER_PARAMETER(FVector2f, LaserBeam)
		SHADER_PARAMETER_RDG_TEXTURE(Texture3D<float4>, RoundRed)
		SHADER_PARAMETER_RDG_TEXTURE(Texture3D<float4>, RoundGreen)
		SHADER_PARAMETER_RDG_TEXTURE(Texture3D<float4>, RoundBlue)
		SHADER_PARAMETER_SAMPLER(SamplerState, EdgeSampler)
		SHADER_PARAMETER(float, LensRadius)
		SHADER_PARAMETER(float, BeamExtinction)
		SHADER_PARAMETER_RDG_TEXTURE(Texture2D, Images)
		SHADER_PARAMETER_SAMPLER(SamplerState, ImagesSampler)
		SHADER_PARAMETER_RDG_TEXTURE(Texture2D, Reaches)
		SHADER_PARAMETER_RDG_TEXTURE(Texture2D, SmokeOnLights)
		SHADER_PARAMETER(int32, HasSmoke)
		SHADER_PARAMETER(FVector3f, Camera)
		END_SHADER_PARAMETER_STRUCT()

		// A shot's pieces at the frame's moment, and how the picture sees them.
		// NOLINTNEXTLINE(clang-analyzer-optin.cplusplus.UninitializedObject): the engine's macro writes a constructor that sets nothing, and whoever makes one sets every field.
		BEGIN_SHADER_PARAMETER_STRUCT(FConfettiSeen, )
		SHADER_PARAMETER_RDG_BUFFER_SRV(StructuredBuffer<float4>, Barrels)
		SHADER_PARAMETER(float, Load)
		SHADER_PARAMETER_RDG_BUFFER_SRV(StructuredBuffer<FStageConfettiPiece>, Pieces)
		SHADER_PARAMETER(int32, PieceCount)
		SHADER_PARAMETER(float, ShotSeconds)
		SHADER_PARAMETER(float, FrameSeconds)
		SHADER_PARAMETER(int32, StepNow)
		SHADER_PARAMETER(FMatrix44f, StageToClip)
		SHADER_PARAMETER(float, PixelAngle)
		SHADER_PARAMETER(int32, IsLitWhole)
		SHADER_PARAMETER(int32, CountPlace)
		SHADER_PARAMETER(int32, ListFrom)
		END_SHADER_PARAMETER_STRUCT()

		/**
		 * Picks the pieces in the picture.
		 */
		class FConfettiPickCS final : public FStagePassShader
		{
			DECLARE_GLOBAL_SHADER(FConfettiPickCS);
			SHADER_USE_PARAMETER_STRUCT(FConfettiPickCS, FStagePassShader);

			BEGIN_SHADER_PARAMETER_STRUCT(FParameters, )
			SHADER_PARAMETER_STRUCT_INCLUDE(FConfettiSeen, Seen)
			SHADER_PARAMETER_RDG_BUFFER_SRV(StructuredBuffer<FStageConfettiPiece>, Later)
			SHADER_PARAMETER(int32, HasLater)
			SHADER_PARAMETER_RDG_TEXTURE(Texture2D<float>, Covered)
			SHADER_PARAMETER(FVector2f, CoveredBlocks)
			SHADER_PARAMETER(FMatrix44f, StageToCovered)
			SHADER_PARAMETER_RDG_BUFFER_UAV(RWStructuredBuffer<uint2>, Picked)
			SHADER_PARAMETER_RDG_BUFFER_UAV(RWStructuredBuffer<uint>, Casting)
			SHADER_PARAMETER(FVector3f, Camera)
			SHADER_PARAMETER_RDG_BUFFER_UAV(RWStructuredBuffer<uint>, Counts)
			SHADER_PARAMETER(int32, IsCounted)
			END_SHADER_PARAMETER_STRUCT()
		};

		/**
		 * Lights the picked pieces and hands them to the draw.
		 */
		class FConfettiShineCS final : public FStagePassShader
		{
			DECLARE_GLOBAL_SHADER(FConfettiShineCS);
			SHADER_USE_PARAMETER_STRUCT(FConfettiShineCS, FStagePassShader);

			BEGIN_SHADER_PARAMETER_STRUCT(FParameters, )
			SHADER_PARAMETER_STRUCT_INCLUDE(FConfettiSeen, Seen)
			SHADER_PARAMETER_STRUCT_INCLUDE(FConfettiLit, Lit)
			SHADER_PARAMETER_RDG_TEXTURE(Texture2D<float>, GroundMap)
			SHADER_PARAMETER_RDG_BUFFER_SRV(StructuredBuffer<uint>, Standing)
			SHADER_PARAMETER_RDG_BUFFER_SRV(StructuredBuffer<float4>, People)
			SHADER_PARAMETER(int32, PersonCount)
			SHADER_PARAMETER_RDG_BUFFER_SRV(StructuredBuffer<uint2>, PickedOnes)
			SHADER_PARAMETER_RDG_BUFFER_SRV(StructuredBuffer<uint>, CountedInPicture)
			SHADER_PARAMETER_RDG_BUFFER_UAV(RWStructuredBuffer<FStageConfettiShown>, Shown)
			RDG_BUFFER_ACCESS(Groups, ERHIAccess::IndirectArgs)
			END_SHADER_PARAMETER_STRUCT()
		};

		/**
		 * Hands the pieces near the lens to the lights' shadows.
		 */
		class FConfettiCastCS final : public FStagePassShader
		{
			DECLARE_GLOBAL_SHADER(FConfettiCastCS);
			SHADER_USE_PARAMETER_STRUCT(FConfettiCastCS, FStagePassShader);

			BEGIN_SHADER_PARAMETER_STRUCT(FParameters, )
			SHADER_PARAMETER_STRUCT_INCLUDE(FConfettiSeen, Seen)
			SHADER_PARAMETER_RDG_TEXTURE(Texture2D<float>, GroundMap)
			SHADER_PARAMETER_RDG_BUFFER_SRV(StructuredBuffer<uint>, CastingOnes)
			SHADER_PARAMETER_RDG_BUFFER_SRV(StructuredBuffer<uint>, CountedInPicture)
			SHADER_PARAMETER_RDG_BUFFER_UAV(RWStructuredBuffer<FStageConfettiShown>, Shown)
			END_SHADER_PARAMETER_STRUCT()
		};
		static_assert(ConfettiCastQuads % ConfettiCastMost == 0, "Every piece that casts a shadow has as many quads.");
		static_assert(ConfettiCastMost % ConfettiGroup == 0, "The groups fill the list.");

		/**
		 * Tells the draw and the pass that lights the pieces how many there are.
		 */
		class FConfettiArrangeCS final : public FStagePassShader
		{
			DECLARE_GLOBAL_SHADER(FConfettiArrangeCS);
			SHADER_USE_PARAMETER_STRUCT(FConfettiArrangeCS, FStagePassShader);

			BEGIN_SHADER_PARAMETER_STRUCT(FParameters, )
			SHADER_PARAMETER_RDG_BUFFER_SRV(StructuredBuffer<uint>, CountedInPicture)
			SHADER_PARAMETER_RDG_BUFFER_UAV(RWStructuredBuffer<FStageConfettiShown>, Shown)
			SHADER_PARAMETER_RDG_BUFFER_UAV(RWBuffer<uint>, DrawArguments)
			SHADER_PARAMETER_RDG_BUFFER_UAV(RWBuffer<uint>, LightArguments)
			END_SHADER_PARAMETER_STRUCT()
		};

		/**
		 * Each barrel's muzzle and aim, two rows to a barrel.
		 */
		TArray<FVector4f> BarrelRows()
		{
			TArray<FVector4f> Rows;

			for (const ConfettiCannons::FBarrel& Barrel : ConfettiCannons::Barrels())
			{
				Rows.Add(FVector4f(FVector3f(Barrel.Muzzle), 0.0f));
				Rows.Add(FVector4f(FVector3f(Barrel.Aim), 0.0f));
			}

			return Rows;
		}

		/**
		 * Who stands nearest to each cell of the ground, one more than their place, 0 where nobody is near.
		 */
		TArray<uint32> NearestOf(const TConstArrayView<FVector4f> People)
		{
			const double CellSize = static_cast<double>(ConfettiGroundSpan) / ConfettiPeopleCells;
			TArray<uint32> Nearest;
			Nearest.SetNumZeroed(ConfettiPeopleCells * ConfettiPeopleCells);
			TArray<float> Distances;
			Distances.Init(FMath::Square(PersonReach), Nearest.Num());

			for (int32 Person = 0; Person < People.Num(); ++Person)
			{
				const FVector2D At((People[Person].X - ConfettiGroundLow[0]) / CellSize, (People[Person].Z - ConfettiGroundLow[1]) / CellSize);
				const int32 Reach = FMath::CeilToInt32(PersonReach / CellSize);

				for (int32 Down = FMath::FloorToInt32(At.Y) - Reach; Down <= FMath::FloorToInt32(At.Y) + Reach; ++Down)
				{
					for (int32 Across = FMath::FloorToInt32(At.X) - Reach; Across <= FMath::FloorToInt32(At.X) + Reach; ++Across)
					{
						if (Across < 0 || Down < 0 || Across >= ConfettiPeopleCells || Down >= ConfettiPeopleCells)
						{
							continue;
						}

						const int32 Cell = Down * ConfettiPeopleCells + Across;
						const float Distance = static_cast<float>(FVector2D::DistSquared(At, FVector2D(Across + 0.5, Down + 0.5)) * FMath::Square(CellSize));

						if (Distance < Distances[Cell])
						{
							Distances[Cell] = Distance;
							Nearest[Cell] = Person + 1;
						}
					}
				}
			}

			return Nearest;
		}

		/**
		 * A buffer that outlives the frame, filled with a list, of one empty element where the list has none.
		 */
		template <typename TElement> TRefCountPtr<FRDGPooledBuffer> Kept(FRDGBuilder& GraphBuilder, const TCHAR* const Name, const TArray<TElement>& List)
		{
			static const TArray<TElement> Nothing = {TElement()};
			return GraphBuilder.ConvertToExternalBuffer(CreateStructuredBuffer(GraphBuilder, Name, List.IsEmpty() ? Nothing : List));
		}

		/**
		 * What a stage's texture shows a shader, black where there is none.
		 */
		FRDGTexture* TextureOf(FRDGBuilder& GraphBuilder, const FTextureRenderTargetResource* const Texture, const TCHAR* const Name)
		{
			return RegisterExternalTexture(GraphBuilder, Texture ? Texture->GetRenderTargetTexture().GetReference() : GBlackTexture->TextureRHI.GetReference(), Name);
		}

		/**
		 * How many groups work through so many pieces or regions.
		 */
		FIntVector GroupsFor(const int32 Count)
		{
			return FIntVector(FMath::DivideAndRoundUp(Count, ConfettiGroup), 1, 1);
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
		 * A colour's channels as the shaders take them.
		 */
		FVector3f Channels(const FLinearColor& Color)
		{
			return FVector3f(Color.R, Color.G, Color.B);
		}

		/**
		 * Finds the light in the hall's air in a frame, for pieces a camera in the stage's own space sees.
		 */
		FConfettiLit LightIn(FRDGBuilder& GraphBuilder, const FGlobalShaderMap* const Shaders, const FConfettiFrame& Frame, const FVector& Camera)
		{
			FRDGBufferSRV* const Regions = Buffered(GraphBuilder, TEXT("Perihelion.Confetti.Regions"), Frame.Regions);
			FRDGBuffer* const Shown = GraphBuilder.CreateBuffer(FRDGBufferDesc::CreateStructuredDesc(sizeof(FVector4f), FMath::Max(Frame.Regions.Num(), 1)), TEXT("Perihelion.Confetti.Screens"));
			{
				FConfettiScreensCS::FParameters* const Parameters = GraphBuilder.AllocParameters<FConfettiScreensCS::FParameters>();
				Parameters->Regions = Regions;
				Parameters->RegionCount = Frame.Regions.Num();
				Parameters->RegionNits = GraphBuilder.CreateUAV(Shown);
				Parameters->Turbulence = Frame.Turbulence.IsValid() ? static_cast<FRHITexture*>(Frame.Turbulence.GetReference()) : GBlackTexture->TextureRHI.GetReference();
				Parameters->WrapSampler = TStaticSamplerState<SF_Trilinear, AM_Wrap, AM_Wrap, AM_Wrap>::GetRHI();

				for (int32 Scalar = 0; Scalar < 4 * ScalarVectors; ++Scalar)
				{
					Parameters->ShowScalars[Scalar / 4][Scalar % 4] = Frame.ShowScalars.IsValidIndex(Scalar) ? Frame.ShowScalars[Scalar] : 0.0f;
				}

				for (int32 Vector = 0; Vector < ShowParameters::VectorCount; ++Vector)
				{
					Parameters->ShowVectors[Vector] = FVector4f(Frame.ShowVectors[Vector]);
				}

				Parameters->WhiteNits = Frame.WhiteNits;
				FComputeShaderUtils::AddPass(GraphBuilder, RDG_EVENT_NAME("Screens"), TShaderMapRef<FConfettiScreensCS>(Shaders), Parameters, GroupsFor(Frame.Regions.Num()));
			}

			const FIntVector Cells(ConfettiCells[0], ConfettiCells[1], ConfettiCells[2]);
			const FRDGTextureDesc RoundDesc = FRDGTextureDesc::Create3D(Cells, PF_FloatRGBA, FClearValueBinding::Black, TexCreate_ShaderResource | TexCreate_UAV);
			FRDGBuffer* const BeamsNear = GraphBuilder.CreateBuffer(FRDGBufferDesc::CreateStructuredDesc(sizeof(uint32), Cells.X * Cells.Y * Cells.Z * ConfettiBeamWords), TEXT("Perihelion.Confetti.BeamsNear"));
			FConfettiLit Lit;
			Lit.Beams = Buffered(GraphBuilder, TEXT("Perihelion.Confetti.Beams"), Frame.Beams);
			Lit.BeamCount = Frame.Images ? Frame.Beams.Num() / ConfettiBeamRows : 0;
			Lit.BeamsNear = GraphBuilder.CreateSRV(BeamsNear);
			FRDGBuffer* const LasersNear = GraphBuilder.CreateBuffer(FRDGBufferDesc::CreateStructuredDesc(sizeof(uint32), Cells.X * Cells.Y * Cells.Z * (ConfettiLasersNear + 1)), TEXT("Perihelion.Confetti.LasersNear"));
			Lit.Lasers = Buffered(GraphBuilder, TEXT("Perihelion.Confetti.Lasers"), Frame.Lasers);
			Lit.LaserCount = Frame.Reaches ? Frame.Lasers.Num() / ConfettiLaserRows : 0;
			Lit.LasersNear = GraphBuilder.CreateSRV(LasersNear);
			Lit.LaserBeam = FVector2f(LaserBeams::Personality.BeamDiameterMetres, LaserBeams::Personality.DivergenceRadians);
			Lit.RoundRed = GraphBuilder.CreateTexture(RoundDesc, TEXT("Perihelion.Confetti.RoundRed"));
			Lit.RoundGreen = GraphBuilder.CreateTexture(RoundDesc, TEXT("Perihelion.Confetti.RoundGreen"));
			Lit.RoundBlue = GraphBuilder.CreateTexture(RoundDesc, TEXT("Perihelion.Confetti.RoundBlue"));
			{
				FConfettiNearCS::FParameters* const Parameters = GraphBuilder.AllocParameters<FConfettiNearCS::FParameters>();
				Parameters->Regions = Regions;
				Parameters->RegionCount = Frame.Regions.Num();
				Parameters->ShownRegions = GraphBuilder.CreateSRV(Shown);
				Parameters->Fires = Buffered(GraphBuilder, TEXT("Perihelion.Confetti.Fires"), Frame.Fires);
				Parameters->FireCount = Frame.Fires.Num() / 2;
				Parameters->HallNits = Channels(Frame.HallNits);
				Parameters->Beams = Lit.Beams;
				Parameters->BeamCount = Lit.BeamCount;
				Parameters->BeamsNear = GraphBuilder.CreateUAV(BeamsNear);
				Parameters->Lasers = Lit.Lasers;
				Parameters->LaserCount = Lit.LaserCount;
				Parameters->LasersNear = GraphBuilder.CreateUAV(LasersNear);
				Parameters->RoundRed = GraphBuilder.CreateUAV(Lit.RoundRed);
				Parameters->RoundGreen = GraphBuilder.CreateUAV(Lit.RoundGreen);
				Parameters->RoundBlue = GraphBuilder.CreateUAV(Lit.RoundBlue);
				FComputeShaderUtils::AddPass(GraphBuilder, RDG_EVENT_NAME("Near %d beams", Parameters->BeamCount), TShaderMapRef<FConfettiNearCS>(Shaders), Parameters, FComputeShaderUtils::GetGroupCount(Cells, 4));
			}

			Lit.EdgeSampler = TStaticSamplerState<SF_Bilinear, AM_Clamp, AM_Clamp, AM_Clamp>::GetRHI();
			Lit.LensRadius = static_cast<float>(Personalities::Profile.LensRadius() * StageSpace::CentimetresPerMetre);
			Lit.BeamExtinction = Frame.BeamExtinction;
			Lit.Images = TextureOf(GraphBuilder, Frame.Images, TEXT("Perihelion.FixtureImages"));
			Lit.ImagesSampler = TStaticSamplerState<SF_Trilinear, AM_Clamp, AM_Clamp, AM_Clamp>::GetRHI();
			// The rays' ends are the last picture's: this one's are traced once its scene stands.
			Lit.Reaches = TextureOf(GraphBuilder, Frame.Reaches, TEXT("Perihelion.LightReach"));
			Lit.SmokeOnLights = TextureOf(GraphBuilder, Frame.SmokeOnLights, TEXT("Perihelion.Smoke.OnLights"));
			Lit.HasSmoke = Frame.SmokeOnLights ? 1 : 0;
			Lit.Camera = FVector3f(Camera);
			return Lit;
		}

		/**
		 * Whether a view is the game's picture.
		 */
		bool IsPicture(const FSceneView& View)
		{
			return View.bIsGameView && !View.bIsSceneCapture;
		}
	}

	IMPLEMENT_GLOBAL_SHADER(FConfettiGroundCS, "/Project/Perihelion/ConfettiGround.usf", "Ground", SF_Compute);
	IMPLEMENT_GLOBAL_SHADER(FConfettiFallCS, "/Project/Perihelion/ConfettiAir.usf", "Fall", SF_Compute);
	IMPLEMENT_GLOBAL_SHADER(FConfettiScreensCS, "/Project/Perihelion/ConfettiLight.usf", "Screens", SF_Compute);
	IMPLEMENT_GLOBAL_SHADER(FConfettiNearCS, "/Project/Perihelion/ConfettiLight.usf", "Near", SF_Compute);
	IMPLEMENT_GLOBAL_SHADER(FConfettiCoverCS, "/Project/Perihelion/ConfettiCover.usf", "Cover", SF_Compute);
	IMPLEMENT_GLOBAL_SHADER(FConfettiPickCS, "/Project/Perihelion/ConfettiAir.usf", "Pick", SF_Compute);
	IMPLEMENT_GLOBAL_SHADER(FConfettiShineCS, "/Project/Perihelion/ConfettiAir.usf", "Shine", SF_Compute);
	IMPLEMENT_GLOBAL_SHADER(FConfettiCastCS, "/Project/Perihelion/ConfettiAir.usf", "Cast", SF_Compute);
	IMPLEMENT_GLOBAL_SHADER(FConfettiArrangeCS, "/Project/Perihelion/ConfettiAir.usf", "Arrange", SF_Compute);

	/**
	 * What the passes of one picture hand each other.
	 */
	struct FConfettiPass::FPicture
	{
		/**
		 * The engine's shaders for the picture's feature level.
		 */
		const FGlobalShaderMap* Shaders = nullptr;

		/**
		 * Where its camera stands in the stage's own space.
		 */
		FVector Camera = FVector::ZeroVector;

		/**
		 * The last shot as the picture sees it and, where there is one, the shot before it.
		 */
		TArray<FConfettiSeen, TInlineAllocator<2>> Shots;

		/**
		 * How many pieces are where, `CountNumbers` numbers.
		 */
		FRDGBuffer* Counts = nullptr;

		/**
		 * The pieces in the picture.
		 */
		FRDGBuffer* Picked = nullptr;

		/**
		 * The pieces near the lens.
		 */
		FRDGBuffer* Casting = nullptr;

		/**
		 * How many groups light each shot's picked pieces.
		 */
		FRDGBuffer* Groups = nullptr;

		/**
		 * `FConfettiDraw::Shown` in the graph.
		 */
		FRDGBuffer* Shown = nullptr;

		/**
		 * `FConfettiDraw::Arguments` in the graph.
		 */
		FRDGBuffer* Arguments = nullptr;

		/**
		 * `FConfettiDraw::Cast` in the graph.
		 */
		FRDGBuffer* Cast = nullptr;
	};

	FConfettiPass::FConfettiPass(const FAutoRegister& AutoRegister, UWorld* const World) : FWorldSceneViewExtension(AutoRegister, World), Drawn(MakeShared<FConfettiDraw, ESPMode::ThreadSafe>())
	{
	}

	void FConfettiPass::Take(FConfettiFrame&& NewFrame)
	{
		ENQUEUE_RENDER_COMMAND(PerihelionTakeConfetti)([This = StaticCastSharedRef<FConfettiPass>(AsShared()), NewFrame = MoveTemp(NewFrame)](FRHICommandListImmediate& /*Commands*/) mutable {
			This->Frame = MoveTemp(NewFrame);
		});
	}

	void FConfettiPass::Take(TArray<FVector4f>&& NewPeople)
	{
		ENQUEUE_RENDER_COMMAND(PerihelionTakeAudience)([This = StaticCastSharedRef<FConfettiPass>(AsShared()), NewPeople = MoveTemp(NewPeople)](FRHICommandListImmediate& /*Commands*/) mutable {
			This->People = MoveTemp(NewPeople);
			This->Audience.SafeRelease();
		});
	}

	bool FConfettiPass::IsGroundDue() const
	{
		return Algo::Find(GroundFrames, Frames) != nullptr || (Frames > GroundFrames[0] && !Ground.IsValid());
	}

	ESceneViewExtensionFlags FConfettiPass::GetFlags() const
	{
		return ESceneViewExtensionFlags::SubscribesToPostTLASBuild;
	}

	void FConfettiPass::PostTLASBuild_RenderThread(FRDGBuilder& GraphBuilder, FSceneView& View)
	{
		if (!IsPicture(View) || !IsGroundDue())
		{
			return;
		}

		FRDGBufferSRV* const Solids = UE::FXRenderingUtils::RayTracing::GetRayTracingSceneViewRDG(*View.Family->Scene, View);

		if (!Solids)
		{
			return;
		}

		RDG_EVENT_SCOPE_STAT(GraphBuilder, PerihelionConfetti, "PerihelionConfetti");
		FRDGTexture* const Drawing =
			GraphBuilder.CreateTexture(FRDGTextureDesc::Create2D(FIntPoint(ConfettiGroundTexels, ConfettiGroundTexels), PF_R32_FLOAT, FClearValueBinding::Black, TexCreate_ShaderResource | TexCreate_UAV), TEXT("Perihelion.Confetti.Ground"));
		FConfettiGroundCS::FParameters* const Parameters = GraphBuilder.AllocParameters<FConfettiGroundCS::FParameters>();
		Parameters->View = View.ViewUniformBuffer;
		Parameters->Solids = Solids;
		Parameters->GroundDrawn = GraphBuilder.CreateUAV(Drawing);
		Parameters->GroundBefore = Ground ? GraphBuilder.RegisterExternalTexture(Ground) : TextureOf(GraphBuilder, nullptr, TEXT("Perihelion.Confetti.NoGround"));
		FRDGBuffer* const Changed = GraphBuilder.CreateBuffer(FRDGBufferDesc::CreateStructuredDesc(sizeof(uint32), 1), TEXT("Perihelion.Confetti.GroundChanged"));
		Parameters->Changed = GraphBuilder.CreateUAV(Changed);
		AddClearUAVPass(GraphBuilder, Parameters->Changed, 0U);
		FComputeShaderUtils::AddPass(
			GraphBuilder, RDG_EVENT_NAME("Ground"), TShaderMapRef<FConfettiGroundCS>(GetGlobalShaderMap(View.GetFeatureLevel())), Parameters, FComputeShaderUtils::GetGroupCount(FIntPoint(ConfettiGroundTexels, ConfettiGroundTexels), 8));

		if (Ground)
		{
			GroundChange = MakeUnique<FRHIGPUBufferReadback>(TEXT("Perihelion.Confetti.GroundChanged"));
			AddEnqueueCopyPass(GraphBuilder, GroundChange.Get(), Changed, sizeof(uint32));
		}

		GraphBuilder.QueueTextureExtraction(Drawing, &Ground);
	}

	void FConfettiPass::FallAgainWhereGroundChanged()
	{
		if (!GroundChange || !GroundChange->IsReady())
		{
			return;
		}

		const uint32 Texels = *static_cast<const uint32*>(GroundChange->Lock(sizeof(uint32)));
		GroundChange->Unlock();
		GroundChange.Reset();

		if (Texels > GroundStir)
		{
			UE_LOGFMT(LogPerihelionConfetti, Display, "The confetti falls again: {Texels} texels of the ground's map are not as they were", Texels);
			Last.Count = 0;
			Earlier.Count = 0;
		}
	}

	bool FConfettiPass::Advance(FRDGBuilder& GraphBuilder, const FSceneView& View, FShot& Shot, const int32 Count, const double Seconds, FRDGBufferSRV* const Barrels, ConfettiCatchUp::FFrameWork& Work)
	{
		const int32 Due = FMath::FloorToInt32(FMath::Min(Seconds, LongestFall) / ConfettiFall::StepSeconds());

		if (Shot.Count != Count || Due < Shot.Step || !Shot.Pieces)
		{
			if (Shot.Count != Count || !Shot.Pieces)
			{
				Shot.Pieces = AllocatePooledBuffer(FRDGBufferDesc::CreateStructuredDesc(PieceBytes, FMath::Max(Count, 1)), TEXT("Perihelion.Confetti.Pieces"));
			}

			Shot.Count = Count;
			Shot.Step = 0;
			Shot.Seconds = Seconds;
		}

		// The very first step also loads the barrels, so a shot is taken one step on at once.
		const int32 Asked = FMath::Max(Due, 1);
		const int32 Target = Shot.Step + Work.Take(Count, Asked - Shot.Step);

		for (int32 From = Shot.Step; From < Target; From += MostSteps)
		{
			FConfettiFallCS::FParameters* const Parameters = GraphBuilder.AllocParameters<FConfettiFallCS::FParameters>();
			Parameters->Barrels = Barrels;
			Parameters->Load = static_cast<float>(ConfettiFall::LoadOf(Count));
			Parameters->PieceCount = Count;
			Parameters->GroundMap = GraphBuilder.RegisterExternalTexture(Ground);
			Parameters->Standing = GraphBuilder.CreateSRV(GraphBuilder.RegisterExternalBuffer(Standing));
			Parameters->People = GraphBuilder.CreateSRV(GraphBuilder.RegisterExternalBuffer(Audience));
			Parameters->PersonCount = People.Num();
			Parameters->Falling = GraphBuilder.CreateUAV(GraphBuilder.RegisterExternalBuffer(Shot.Pieces));
			Parameters->FirstStep = From;
			Parameters->StepCount = FMath::Min(Target - From, MostSteps);
			FComputeShaderUtils::AddPass(GraphBuilder, RDG_EVENT_NAME("Fall %d steps from %d", Parameters->StepCount, From), TShaderMapRef<FConfettiFallCS>(GetGlobalShaderMap(View.GetFeatureLevel())), Parameters, GroupsFor(Count));
		}

		Shot.Step = Target;
		return Target == Asked;
	}

	bool FConfettiPass::CatchUp(FRDGBuilder& GraphBuilder, const FSceneView& View, FRDGBufferSRV* const Barrels)
	{
		ConfettiCatchUp::FFrameWork Work(IsCatchUpBounded.GetValueOnRenderThread());
		const bool bIsLastThere = Advance(GraphBuilder, View, Last, Frame.Pieces, Frame.Seconds, Barrels, Work);
		const bool bIsEarlierThere = Frame.EarlierPieces <= 0 || Advance(GraphBuilder, View, Earlier, Frame.EarlierPieces, Frame.EarlierSeconds, Barrels, Work);
		bHasCaughtUp = bIsLastThere && bIsEarlierThere;
		return bIsLastThere && bIsEarlierThere;
	}

	void FConfettiPass::BeginRenderViewFamily(FSceneViewFamily& Family)
	{
		if (Family.Views.IsEmpty() || !IsPicture(*Family.Views[0]))
		{
			return;
		}

		const bool bWaits = Wait.Waits(bHasCaughtUp);

		if (bWaits && FScreenshotRequest::IsScreenshotRequested())
		{
			UE_LOGFMT(LogPerihelionConfetti, Display, "The capture {File} waits for the confetti to catch up", FScreenshotRequest::GetFilename());
			Held = FHeldCapture{.File = FScreenshotRequest::GetFilename(), .bHasInterface = FScreenshotRequest::ShouldShowUI(), .Part = FScreenshotRequest::GetViewRect(), .bIsGameOnly = FScreenshotRequest::ShouldRestrictToGameViewport()};
			FScreenshotRequest::Reset();
		}
		else if (!bWaits && Held)
		{
			FScreenshotRequest::RequestScreenshot(Held->File, Held->bHasInterface, false, false, Held->Part, Held->bIsGameOnly);
			Held.Reset();
		}
	}

	void FConfettiPass::PreRenderView_RenderThread(FRDGBuilder& GraphBuilder, FSceneView& View)
	{
		if (!IsPicture(View))
		{
			return;
		}

		++Frames;
		Drawn->bIsReady = false;
		FallAgainWhereGroundChanged();

		if (Frame.Pieces <= 0 || !Ground)
		{
			// Without ray tracing the ground's map never comes, and nothing is worth waiting for.
			bHasCaughtUp = Frame.Pieces <= 0 || !IsRayTracingEnabled();
			return;
		}

		RDG_EVENT_SCOPE_STAT(GraphBuilder, PerihelionConfetti, "PerihelionConfetti");

		if (!Audience)
		{
			Audience = Kept(GraphBuilder, TEXT("Perihelion.Confetti.People"), People);
			Standing = Kept(GraphBuilder, TEXT("Perihelion.Confetti.Standing"), NearestOf(People));
		}

		// Fired again, the shot that was the last is the one before, with every piece where it is.
		if (Frame.EarlierPieces > 0 && Last.Count == Frame.EarlierPieces && Frame.Seconds < Last.Seconds && Frame.EarlierSeconds >= Last.Seconds)
		{
			Swap(Last, Earlier);
		}

		FRDGBufferSRV* const Barrels = GraphBuilder.CreateSRV(CreateStructuredBuffer(GraphBuilder, TEXT("Perihelion.Confetti.Barrels"), BarrelRows()));

		// On the way to its moment the confetti is where no moment of the show has it, so it is left out of the
		// picture.
		if (!CatchUp(GraphBuilder, View, Barrels))
		{
			return;
		}

		MakeRoom(Frame.Pieces + Frame.EarlierPieces);
		const FPicture Picture = PictureOf(GraphBuilder, View, Barrels);
		Pick(GraphBuilder, Picture);
		Arrange(GraphBuilder, Picture);
		Shine(GraphBuilder, Picture);
		CastShadows(GraphBuilder, Picture);

		if (Frame.bIsCounted && !Counted)
		{
			Counted = MakeUnique<FRHIGPUBufferReadback>(TEXT("Perihelion.Confetti.Counts"));
			AddEnqueueCopyPass(GraphBuilder, Counted.Get(), Picture.Counts, CountNumbers * sizeof(uint32));
		}

		// The engine's passes read them outside the graph for the rest of the frame.
		GraphBuilder.UseExternalAccessMode(Picture.Shown, ERHIAccess::SRVMask);
		GraphBuilder.UseExternalAccessMode(Picture.Cast, ERHIAccess::SRVMask);
		GraphBuilder.UseExternalAccessMode(Picture.Arguments, ERHIAccess::IndirectArgs);
		Drawn->bIsReady = true;
	}

	void FConfettiPass::MakeRoom(const uint32 Pieces)
	{
		// The quads the near pieces are bent over come on top, and what fills the last instance up.
		const uint32 Room = Pieces + ConfettiQuadsMore + ConfettiPerInstance;

		if (!Drawn->Shown || Drawn->Shown->Desc.NumElements < Room)
		{
			Drawn->Shown = AllocatePooledBuffer(FRDGBufferDesc::CreateStructuredDesc(ShownBytes, Room), TEXT("Perihelion.Confetti.Shown"));
			Drawn->Arguments = AllocatePooledBuffer(FRDGBufferDesc::CreateIndirectDesc<FRHIDrawIndexedIndirectParameters>(1), TEXT("Perihelion.Confetti.Arguments"));
		}

		if (!Drawn->Cast)
		{
			Drawn->Cast = AllocatePooledBuffer(FRDGBufferDesc::CreateStructuredDesc(ShownBytes, ConfettiCastQuads), TEXT("Perihelion.Confetti.Cast"));
		}
	}

	FConfettiPass::FPicture FConfettiPass::PictureOf(FRDGBuilder& GraphBuilder, const FSceneView& View, FRDGBufferSRV* const Barrels)
	{
		FPicture Picture;
		Picture.Shaders = GetGlobalShaderMap(View.GetFeatureLevel());
		Picture.Camera = Frame.Stage.InverseTransformPosition(View.ViewLocation);
		Picture.Cast = GraphBuilder.RegisterExternalBuffer(Drawn->Cast);
		Picture.Shown = GraphBuilder.RegisterExternalBuffer(Drawn->Shown);
		Picture.Arguments = GraphBuilder.RegisterExternalBuffer(Drawn->Arguments);
		Picture.Counts = GraphBuilder.CreateBuffer(FRDGBufferDesc::CreateStructuredDesc(sizeof(uint32), CountNumbers), TEXT("Perihelion.Confetti.Counts"));
		AddClearUAVPass(GraphBuilder, GraphBuilder.CreateUAV(Picture.Counts), 0U);
		Picture.Picked = GraphBuilder.CreateBuffer(FRDGBufferDesc::CreateStructuredDesc(sizeof(FUintVector2), Frame.Pieces + Frame.EarlierPieces), TEXT("Perihelion.Confetti.Picked"));
		Picture.Casting = GraphBuilder.CreateBuffer(FRDGBufferDesc::CreateStructuredDesc(sizeof(uint32), ConfettiCastMost), TEXT("Perihelion.Confetti.Casting"));
		Picture.Groups = GraphBuilder.CreateBuffer(FRDGBufferDesc::CreateIndirectDesc<FRHIDispatchIndirectParameters>(2), TEXT("Perihelion.Confetti.Groups"));
		const FMatrix StageToClip = Frame.Stage.ToMatrixWithScale() * View.ViewMatrices.GetWorldToClip();
		const FIntRect Rect = UE::FXRenderingUtils::GetRawViewRectUnsafe(View);

		/**
		 * A shot at the frame's moment as the picture sees it, its place among the counts and in the list of the picked
		 * ones being the last shot's or the earlier one's.
		 */
		const auto SeenOf = [&](const FShot& Shot, const double Seconds) {
			const bool bIsEarlier = &Shot == &Earlier;
			FConfettiSeen Seen;
			Seen.Barrels = Barrels;
			Seen.Load = static_cast<float>(ConfettiFall::LoadOf(Shot.Count));
			Seen.Pieces = GraphBuilder.CreateSRV(GraphBuilder.RegisterExternalBuffer(Shot.Pieces));
			Seen.PieceCount = Shot.Count;
			Seen.ShotSeconds = static_cast<float>(Seconds);
			Seen.FrameSeconds = static_cast<float>(FMath::Clamp(Seconds - Shot.Seconds, 0.0, 0.1));
			Seen.StepNow = Shot.Step;
			Seen.StageToClip = FMatrix44f(StageToClip);
			Seen.PixelAngle = static_cast<float>(2.0 / (View.ViewMatrices.GetViewToClip().M[1][1] * FMath::Max(Rect.Height(), 1)));
			Seen.IsLitWhole = Frame.bIsLitWhole ? 1 : 0;
			Seen.CountPlace = bIsEarlier ? 3 : 0;
			Seen.ListFrom = bIsEarlier ? Last.Count : 0;
			return Seen;
		};
		Picture.Shots.Add(SeenOf(Last, Frame.Seconds));
		Last.Seconds = Frame.Seconds;

		if (Frame.EarlierPieces > 0)
		{
			Picture.Shots.Add(SeenOf(Earlier, Frame.EarlierSeconds));
			Earlier.Seconds = Frame.EarlierSeconds;
		}

		return Picture;
	}

	void FConfettiPass::Pick(FRDGBuilder& GraphBuilder, const FPicture& Picture) const
	{
		FRDGTexture* const Cover = Covered ? GraphBuilder.RegisterExternalTexture(Covered) : TextureOf(GraphBuilder, nullptr, TEXT("Perihelion.Confetti.Covered"));

		for (const FConfettiSeen& Seen : Picture.Shots)
		{
			FConfettiPickCS::FParameters* const Parameters = GraphBuilder.AllocParameters<FConfettiPickCS::FParameters>();
			Parameters->Seen = Seen;
			Parameters->Later = Picture.Shots[0].Pieces;
			Parameters->HasLater = Seen.CountPlace > 0 ? 1 : 0;
			Parameters->Covered = Cover;
			Parameters->CoveredBlocks = Covered ? FVector2f(CoveredBlocks) : FVector2f::ZeroVector;
			Parameters->StageToCovered = FMatrix44f(StageToCovered);
			Parameters->Picked = GraphBuilder.CreateUAV(Picture.Picked);
			Parameters->Counts = GraphBuilder.CreateUAV(Picture.Counts);
			Parameters->Casting = GraphBuilder.CreateUAV(Picture.Casting);
			Parameters->Camera = FVector3f(Picture.Camera);
			Parameters->IsCounted = Frame.bIsCounted ? 1 : 0;
			FComputeShaderUtils::AddPass(GraphBuilder, RDG_EVENT_NAME("Pick of %d pieces", Seen.PieceCount), TShaderMapRef<FConfettiPickCS>(Picture.Shaders), Parameters, GroupsFor(Seen.PieceCount));
		}
	}

	void FConfettiPass::Arrange(FRDGBuilder& GraphBuilder, const FPicture& Picture)
	{
		FConfettiArrangeCS::FParameters* const Parameters = GraphBuilder.AllocParameters<FConfettiArrangeCS::FParameters>();
		Parameters->CountedInPicture = GraphBuilder.CreateSRV(Picture.Counts);
		Parameters->Shown = GraphBuilder.CreateUAV(Picture.Shown);
		Parameters->DrawArguments = GraphBuilder.CreateUAV(Picture.Arguments, PF_R32_UINT);
		Parameters->LightArguments = GraphBuilder.CreateUAV(Picture.Groups, PF_R32_UINT);
		FComputeShaderUtils::AddPass(GraphBuilder, RDG_EVENT_NAME("Arrange"), TShaderMapRef<FConfettiArrangeCS>(Picture.Shaders), Parameters, FIntVector(1, 1, 1));
	}

	void FConfettiPass::Shine(FRDGBuilder& GraphBuilder, const FPicture& Picture) const
	{
		const FConfettiLit Lit = LightIn(GraphBuilder, Picture.Shaders, Frame, Picture.Camera);

		for (int32 Shot = 0; Shot < Picture.Shots.Num(); ++Shot)
		{
			FConfettiShineCS::FParameters* const Parameters = GraphBuilder.AllocParameters<FConfettiShineCS::FParameters>();
			Parameters->Seen = Picture.Shots[Shot];
			Parameters->Lit = Lit;
			Parameters->GroundMap = GraphBuilder.RegisterExternalTexture(Ground);
			Parameters->Standing = GraphBuilder.CreateSRV(GraphBuilder.RegisterExternalBuffer(Standing));
			Parameters->People = GraphBuilder.CreateSRV(GraphBuilder.RegisterExternalBuffer(Audience));
			Parameters->PersonCount = People.Num();
			Parameters->PickedOnes = GraphBuilder.CreateSRV(Picture.Picked);
			Parameters->CountedInPicture = GraphBuilder.CreateSRV(Picture.Counts);
			Parameters->Shown = GraphBuilder.CreateUAV(Picture.Shown);
			Parameters->Groups = Picture.Groups;
			FComputeShaderUtils::AddPass(GraphBuilder, RDG_EVENT_NAME("Shine"), TShaderMapRef<FConfettiShineCS>(Picture.Shaders), Parameters, Picture.Groups, Shot * sizeof(FRHIDispatchIndirectParameters));
		}
	}

	void FConfettiPass::CastShadows(FRDGBuilder& GraphBuilder, const FPicture& Picture) const
	{
		for (const FConfettiSeen& Seen : Picture.Shots)
		{
			FConfettiCastCS::FParameters* const Parameters = GraphBuilder.AllocParameters<FConfettiCastCS::FParameters>();
			Parameters->Seen = Seen;
			Parameters->GroundMap = GraphBuilder.RegisterExternalTexture(Ground);
			Parameters->CastingOnes = GraphBuilder.CreateSRV(Picture.Casting);
			Parameters->CountedInPicture = GraphBuilder.CreateSRV(Picture.Counts);
			Parameters->Shown = GraphBuilder.CreateUAV(Picture.Cast);
			FComputeShaderUtils::AddPass(GraphBuilder, RDG_EVENT_NAME("Cast"), TShaderMapRef<FConfettiCastCS>(Picture.Shaders), Parameters, GroupsFor(ConfettiCastMost));
		}
	}

	void FConfettiPass::PreRenderTranslucencyDeferred_RenderThread(FRDGBuilder& GraphBuilder, const FSceneView& View)
	{
		if (!IsPicture(View))
		{
			return;
		}

		if (!Drawn->bIsReady)
		{
			Covered.SafeRelease();
			return;
		}

		RDG_EVENT_SCOPE_STAT(GraphBuilder, PerihelionConfetti, "PerihelionConfetti");
		const FIntRect Rect = UE::FXRenderingUtils::GetRawViewRectUnsafe(View);
		const FIntPoint Blocks = FIntPoint::DivideAndRoundUp(Rect.Size(), ConfettiCoverPixels);
		FRDGTexture* const Kept = GraphBuilder.CreateTexture(FRDGTextureDesc::Create2D(Blocks, PF_R32_FLOAT, FClearValueBinding::Black, TexCreate_ShaderResource | TexCreate_UAV), TEXT("Perihelion.Confetti.Covered"));
		FConfettiCoverCS::FParameters* const Parameters = GraphBuilder.AllocParameters<FConfettiCoverCS::FParameters>();
		Parameters->SceneTexturesStruct = CreateSceneTextureUniformBuffer(GraphBuilder, View, ESceneTextureSetupMode::SceneDepth);
		Parameters->ViewStart = Rect.Min;
		Parameters->ViewSize = Rect.Size();
		Parameters->Covered = GraphBuilder.CreateUAV(Kept);
		FComputeShaderUtils::AddPass(GraphBuilder, RDG_EVENT_NAME("Cover"), TShaderMapRef<FConfettiCoverCS>(GetGlobalShaderMap(View.GetFeatureLevel())), Parameters, FComputeShaderUtils::GetGroupCount(Blocks, 8));
		GraphBuilder.QueueTextureExtraction(Kept, &Covered);
		CoveredBlocks = FVector2D(Rect.Size()) / ConfettiCoverPixels;
		StageToCovered = Frame.Stage.ToMatrixWithScale() * View.ViewMatrices.GetWorldToClip();
	}

	void FConfettiPass::PostRenderViewFamily_RenderThread(FRDGBuilder& /*GraphBuilder*/, FSceneViewFamily& /*Family*/)
	{
		if (!Counted || !Counted->IsReady())
		{
			return;
		}

		const uint32* const Read = static_cast<const uint32*>(Counted->Lock(CountNumbers * sizeof(uint32)));
		UE_LOGFMT(LogPerihelionConfetti, Display, "{Flying} pieces in the air, {Lying} on the ground, {Shown} drawn over {Quads} quads, {Casting} near enough to cast a shadow, {Seconds} s after the shot", Read[1], Read[2], Read[0] + Read[3],
			Read[0] + Read[3] + Read[4], Read[5], Frame.Seconds);
		Counted->Unlock();
		Counted.Reset();
	}
}
