#include "Confetti/ConfettiShadowComponent.h"

#include "HAL/IConsoleManager.h"
#include "MaterialShared.h"
#include "Materials/MaterialInterface.h"
#include "Materials/MaterialRenderProxy.h"
#include "PrimitiveSceneProxy.h"
#include "RayTracingGeometry.h"
#include "RayTracingInstance.h"
#include "SceneInterface.h"
#include "SceneManagement.h"

#include "Confetti/ConfettiComponent.h"
#include "Confetti/ConfettiPass.h"
#include "Confetti/ConfettiVertexFactory.h"
#include "ConfettiFall.h"

namespace Perihelion
{
	namespace
	{
		/**
		 * The quads the pieces that cast a shadow are bent over, two triangles each.
		 */
		constexpr uint32 CastTriangles = 2U * ConfettiLayout::ConfettiCastQuads;

		/**
		 * Whether the pieces near the lens cast their shadows.
		 */
		TAutoConsoleVariable<bool> AreShadowsShown(TEXT("Perihelion.Confetti.Shadows"), true, TEXT("Whether the confetti near the lens stands in the ray-traced scene for the lights' shadows; 0 leaves its triangles out."), ECVF_RenderThreadSafe);

		/**
		 * The shadows on the rendering thread.
		 */
		class FConfettiShadowProxy final : public FPrimitiveSceneProxy
		{
		public:
			/**
			 * The proxy of a component that casts the shadows of a draw.
			 */
			FConfettiShadowProxy(const UPerihelionConfettiShadowComponent& Component, const TSharedRef<FConfettiDraw, ESPMode::ThreadSafe>& Drawn, const UMaterialInterface& Shown)
				: FPrimitiveSceneProxy(&Component), Draw(Drawn), Material(Shown.GetRenderProxy()), Factory(GetScene().GetFeatureLevel())
			{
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
			 * Makes the factory and the triangles the rays meet, which the engine builds anew each frame.
			 */
			void CreateRenderThreadResources(FRHICommandListBase& RHICmdList) override
			{
				Factory.InitResource(RHICmdList);
				FRayTracingGeometryInitializer Initializer;
				Initializer.DebugName = FDebugName(FName(TEXT("Perihelion.Confetti.Shadows")));
				Initializer.GeometryType = RTGT_Triangles;
				Initializer.bFastBuild = true;
				Initializer.bAllowUpdate = false;
				Triangles.SetInitializer(Initializer);
				Triangles.InitResource(RHICmdList);
			}

			/**
			 * Lets them go.
			 */
			void DestroyRenderThreadResources() override
			{
				Triangles.ReleaseResource();
				Factory.ReleaseResource();
			}

			/**
			 * In no picture and no shadow map.
			 */
			FPrimitiveViewRelevance GetViewRelevance(const FSceneView* const /*View*/) const override
			{
				return FPrimitiveViewRelevance();
			}

			/**
			 * Its kind is in the ray-traced scene.
			 */
			bool IsRayTracingRelevant() const override
			{
				return true;
			}

			/**
			 * And so is it.
			 */
			bool HasRayTracingRepresentation() const override
			{
				return true;
			}

			/**
			 * Hands the engine the pieces of a frame, whose corners the vertex factory works out.
			 */
			void GetDynamicRayTracingInstances(FRayTracingInstanceCollector& Collector) override
			{
				if (!Draw->bIsReady || !Draw->Cast || !AreShadowsShown.GetValueOnAnyThread())
				{
					return;
				}

				Factory.Shown = Draw->Cast->GetSRV();
				TArray<FMeshBatch>& Meshes = Collector.AllocateMeshBatchArray();
				FMeshBatch& Mesh = Meshes.AddDefaulted_GetRef();
				Mesh.VertexFactory = &Factory;
				Mesh.MaterialRenderProxy = Material;
				Mesh.Type = PT_TriangleList;
				Mesh.DepthPriorityGroup = SDPG_World;
				Mesh.SegmentIndex = 0;
				Mesh.CastRayTracedShadow = true;
				FMeshBatchElement& Element = Mesh.Elements[0];
				Element.NumPrimitives = CastTriangles;
				Element.MinVertexIndex = 0;
				Element.MaxVertexIndex = 3 * CastTriangles - 1;
				Element.PrimitiveIdMode = PrimID_ForceZero;
				Element.PrimitiveUniformBuffer = GetUniformBuffer();

				FRayTracingInstance Instance;
				Instance.Geometry = &Triangles;
				Instance.InstanceTransforms.Add(GetLocalToWorld());
				Instance.MaterialsView = Meshes;

				const uint32 Views = Collector.GetVisibilityMap();
				const int32 First = static_cast<int32>(FMath::CountTrailingZeros(Views));
				FRayTracingDynamicGeometryUpdateParams Update;
				Update.MeshBatchesView = Meshes;
				Update.NumVertices = 3 * CastTriangles;
				Update.VertexBufferSize = 3 * CastTriangles * static_cast<uint32>(sizeof(FVector3f));
				Update.NumTriangles = CastTriangles;
				Update.Geometry = &Triangles;
				Update.bApplyWorldPositionOffset = false;
				Collector.AddRayTracingGeometryUpdate(First, MoveTemp(Update));

				for (int32 View = 0; View < Collector.GetViews().Num(); ++View)
				{
					if ((Views & (1U << static_cast<uint32>(View))) != 0)
					{
						Collector.AddRayTracingInstance(View, Instance);
					}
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
			 * How the corners are worked out: told each frame which list to read.
			 */
			FPerihelionConfettiVertexFactory Factory;

			/**
			 * The triangles the rays meet.
			 */
			FRayTracingGeometry Triangles;
		};
	}
}

UPerihelionConfettiShadowComponent::UPerihelionConfettiShadowComponent()
{
	SetCollisionEnabled(ECollisionEnabled::NoCollision);
	SetGenerateOverlapEvents(false);
	bHiddenInGame = true;
	CastShadow = true;
	bCastHiddenShadow = true;
	bAffectDistanceFieldLighting = false;
	bAffectDynamicIndirectLighting = false;
	bAffectIndirectLightingWhileHidden = false;
	bReceivesDecals = false;
	bUseAsOccluder = false;
}

void UPerihelionConfettiShadowComponent::Show(const TSharedRef<Perihelion::FConfettiDraw, ESPMode::ThreadSafe>& NewDraw, UMaterialInterface& NewMaterial)
{
	Draw = NewDraw;
	Material = &NewMaterial;
	MarkRenderStateDirty();
}

FPrimitiveSceneProxy* UPerihelionConfettiShadowComponent::CreateSceneProxy()
{
	return Draw && Material && IsRayTracingEnabled() ? new Perihelion::FConfettiShadowProxy(*this, Draw.ToSharedRef(), *Material) : nullptr;
}

FBoxSphereBounds UPerihelionConfettiShadowComponent::CalcBounds(const FTransform& LocalToWorld) const
{
	return GetDefault<UPerihelionConfettiComponent>()->CalcBounds(LocalToWorld);
}

void UPerihelionConfettiShadowComponent::GetUsedMaterials(TArray<UMaterialInterface*>& Materials, bool /*bShouldGetDebugMaterials*/) const
{
	if (Material)
	{
		Materials.Add(Material);
	}
}
