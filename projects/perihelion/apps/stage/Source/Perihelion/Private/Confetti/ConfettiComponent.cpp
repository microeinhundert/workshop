#include "Confetti/ConfettiComponent.h"

#include "Engine/World.h"
#include "MaterialShared.h"
#include "Materials/MaterialInterface.h"
#include "Materials/MaterialRenderProxy.h"
#include "PrimitiveSceneProxy.h"
#include "PrimitiveUniformShaderParameters.h"
#include "SceneInterface.h"
#include "SceneManagement.h"
#include "SceneView.h"

#include "Confetti/ConfettiPass.h"
#include "Confetti/ConfettiVertexFactory.h"
#include "ConfettiFall.h"
#include "StageSpace.h"

namespace Perihelion
{
	namespace
	{
		/**
		 * The confetti on the rendering thread.
		 */
		class FConfettiProxy final : public FPrimitiveSceneProxy
		{
		public:
			/**
			 * The proxy of a component that shows a draw in a material.
			 */
			FConfettiProxy(const UPerihelionConfettiComponent& Component, const TSharedRef<FConfettiDraw, ESPMode::ThreadSafe>& Drawn, const UMaterialInterface& Shown)
				: FPrimitiveSceneProxy(&Component), Draw(Drawn), Material(Shown.GetRenderProxy()), Relevance(Shown.GetRelevance_Concurrent(GetScene().GetShaderPlatform())), Factory(GetScene().GetFeatureLevel())
			{
				// The pieces move and the primitive does not, so the engine is told that there is always something to
				// blur.
				bAlwaysHasVelocity = true;
			}

			/**
			 * Tells the proxies of this kind from others.
			 */
			SIZE_T GetTypeHash() const override
			{
				static size_t Kind;
				return reinterpret_cast<size_t>(&Kind);
			}

			/**
			 * How much memory it takes.
			 */
			uint32 GetMemoryFootprint() const override
			{
				return sizeof(*this) + GetAllocatedSize();
			}

			/**
			 * Makes the corners and the factory.
			 */
			void CreateRenderThreadResources(FRHICommandListBase& RHICmdList) override
			{
				Corners.InitResource(RHICmdList);
				Factory.InitResource(RHICmdList);
			}

			/**
			 * Lets them go.
			 */
			void DestroyRenderThreadResources() override
			{
				Factory.ReleaseResource();
				Corners.ReleaseResource();
			}

			/**
			 * In which passes it is drawn: with everything solid, and never in a shadow.
			 */
			FPrimitiveViewRelevance GetViewRelevance(const FSceneView* const View) const override
			{
				FPrimitiveViewRelevance Result;
				Result.bDrawRelevance = IsShown(View) && View->bIsGameView && !View->bIsSceneCapture;
				Result.bDynamicRelevance = true;
				Result.bRenderInMainPass = ShouldRenderInMainPass();
				Result.bUsesLightingChannels = GetLightingChannelMask() != GetDefaultLightingChannelMask();
				Relevance.SetPrimitiveViewRelevance(Result);
				Result.bVelocityRelevance = DrawsVelocity() && Result.bOpaque && Result.bRenderInMainPass;
				return Result;
			}

			/**
			 * Hands the engine the one draw of a frame, whose instances the pass counts.
			 */
			void GetDynamicMeshElements(const TArray<const FSceneView*>& Views, const FSceneViewFamily& Family, const uint32 VisibilityMap, FMeshElementCollector& Collector) const override
			{
				if (!Draw->bIsReady)
				{
					return;
				}

				Factory.Shown = Draw->Shown->GetSRV();

				for (int32 View = 0; View < Views.Num(); ++View)
				{
					if ((VisibilityMap & (1U << View)) == 0)
					{
						continue;
					}

					FMeshBatch& Mesh = Collector.AllocateMesh();
					Mesh.VertexFactory = &Factory;
					Mesh.MaterialRenderProxy = Material;
					Mesh.Type = PT_TriangleList;
					Mesh.DepthPriorityGroup = SDPG_World;
					Mesh.CastShadow = false;
					Mesh.bUseForMaterial = true;
					Mesh.bUseForDepthPass = true;
					Mesh.bWireframe = Family.EngineShowFlags.Wireframe;
					FMeshBatchElement& Element = Mesh.Elements[0];
					Element.IndexBuffer = &Corners;
					Element.IndirectArgsBuffer = Draw->Arguments->GetRHI();
					Element.IndirectArgsOffset = 0;
					Element.FirstIndex = 0;
					Element.NumPrimitives = 0;
					Element.MinVertexIndex = 0;
					Element.MaxVertexIndex = 0;
					Element.PrimitiveIdMode = PrimID_ForceZero;
					Element.PrimitiveUniformBuffer = GetUniformBuffer();
					Collector.AddMesh(View, Mesh);
				}
			}

		private:
			/**
			 * What the pass left.
			 */
			TSharedRef<FConfettiDraw, ESPMode::ThreadSafe> Draw;

			/**
			 * The pieces' material.
			 */
			const FMaterialRenderProxy* Material;

			/**
			 * What that asks of the renderer.
			 */
			FMaterialRelevance Relevance;

			/**
			 * The corners of an instance.
			 */
			FConfettiCorners Corners;

			/**
			 * How the corners are worked out: told each frame which list to read.
			 */
			mutable FPerihelionConfettiVertexFactory Factory;
		};
	}
}

UPerihelionConfettiComponent::UPerihelionConfettiComponent()
{
	SetCollisionEnabled(ECollisionEnabled::NoCollision);
	SetGenerateOverlapEvents(false);
	bCastDynamicShadow = false;
	CastShadow = false;
	bAffectDistanceFieldLighting = false;
	bAffectDynamicIndirectLighting = false;
	bVisibleInRayTracing = false;
	bReceivesDecals = false;
	bUseAsOccluder = false;
}

void UPerihelionConfettiComponent::Show(const TSharedRef<Perihelion::FConfettiDraw, ESPMode::ThreadSafe>& NewDraw, UMaterialInterface& NewMaterial)
{
	Draw = NewDraw;
	Material = &NewMaterial;
	MarkRenderStateDirty();
}

FPrimitiveSceneProxy* UPerihelionConfettiComponent::CreateSceneProxy()
{
	return Draw && Material ? new Perihelion::FConfettiProxy(*this, Draw.ToSharedRef(), *Material) : nullptr;
}

FBoxSphereBounds UPerihelionConfettiComponent::CalcBounds(const FTransform& LocalToWorld) const
{
	using namespace Perihelion::ConfettiLayout;

	const FVector Low(ConfettiGroundLow[0], -1.0, ConfettiGroundLow[1]);
	const FVector High(ConfettiGroundLow[0] + ConfettiGroundSpan, 24.0, ConfettiGroundLow[1] + ConfettiGroundSpan);
	FBox Air(ForceInit);
	Air += Perihelion::StageSpace::Position(Low);
	Air += Perihelion::StageSpace::Position(High);

	return FBoxSphereBounds(Air).TransformBy(LocalToWorld);
}

void UPerihelionConfettiComponent::GetUsedMaterials(TArray<UMaterialInterface*>& Materials, bool /*bShouldGetDebugMaterials*/) const
{
	if (Material)
	{
		Materials.Add(Material);
	}
}
