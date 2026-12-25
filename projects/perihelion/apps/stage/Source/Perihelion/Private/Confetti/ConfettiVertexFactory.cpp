#include "Confetti/ConfettiVertexFactory.h"

#include "DataDrivenShaderPlatformInfo.h"
#include "MaterialDomain.h"
#include "MeshDrawShaderBindings.h"
#include "MeshMaterialShader.h"
#include "RHIResourceUtils.h"

#include "ConfettiFall.h"

namespace
{
	/**
	 * Hands a pass the pieces in the picture.
	 */
	class FPerihelionConfettiVertexFactoryParameters final : public FVertexFactoryShaderParameters
	{
		DECLARE_TYPE_LAYOUT(FPerihelionConfettiVertexFactoryParameters, NonVirtual);

	public:
		/**
		 * Finds the list in a compiled shader.
		 */
		// NOLINTNEXTLINE(bugprone-derived-method-shadowing-base-method): the engine's macros below call it by this type, as they do every vertex factory's.
		void Bind(const FShaderParameterMap& ParameterMap)
		{
			Shown.Bind(ParameterMap, TEXT("ConfettiShown"));
		}

		/**
		 * Binds it for a draw.
		 */
		// NOLINTNEXTLINE(bugprone-derived-method-shadowing-base-method): the engine's macros below call it by this type, as they do every vertex factory's.
		void GetElementShaderBindings(const FSceneInterface* /*Scene*/, const FSceneView* /*View*/, const FMeshMaterialShader* /*Shader*/, const EVertexInputStreamType /*InputStreamType*/, const ERHIFeatureLevel::Type /*FeatureLevel*/,
			const FVertexFactory* const VertexFactory, const FMeshBatchElement& /*BatchElement*/, FMeshDrawSingleShaderBindings& ShaderBindings, FVertexInputStreamArray& /*VertexStreams*/) const
		{
			ShaderBindings.Add(Shown, static_cast<const FPerihelionConfettiVertexFactory*>(VertexFactory)->Shown);
		}

	private:
		LAYOUT_FIELD(FShaderResourceParameter, Shown);
	};
}

IMPLEMENT_TYPE_LAYOUT(FPerihelionConfettiVertexFactoryParameters);
IMPLEMENT_VERTEX_FACTORY_PARAMETER_TYPE(FPerihelionConfettiVertexFactory, SF_Vertex, FPerihelionConfettiVertexFactoryParameters);
IMPLEMENT_VERTEX_FACTORY_PARAMETER_TYPE(FPerihelionConfettiVertexFactory, SF_Compute, FPerihelionConfettiVertexFactoryParameters);
IMPLEMENT_VERTEX_FACTORY_PARAMETER_TYPE(FPerihelionConfettiVertexFactory, SF_RayHitGroup, FPerihelionConfettiVertexFactoryParameters);
IMPLEMENT_VERTEX_FACTORY_TYPE(FPerihelionConfettiVertexFactory, "/Project/Perihelion/ConfettiVertexFactory.ush",
	EVertexFactoryFlags::UsedWithMaterials | EVertexFactoryFlags::SupportsDynamicLighting | EVertexFactoryFlags::SupportsPrecisePrevWorldPos | EVertexFactoryFlags::SupportsRayTracing | EVertexFactoryFlags::SupportsRayTracingDynamicGeometry);

FPerihelionConfettiVertexFactory::FPerihelionConfettiVertexFactory(const ERHIFeatureLevel::Type FeatureLevel) : FVertexFactory(FeatureLevel)
{
}

void FPerihelionConfettiVertexFactory::InitRHI(FRHICommandListBase& /*RHICmdList*/)
{
	FVertexStream None;
	None.VertexBuffer = nullptr;
	None.Stride = 0;
	None.Offset = 0;
	None.VertexStreamUsage = EVertexStreamUsage::ManualFetch;
	Streams.Add(None);
	const FVertexDeclarationElementList Nothing;
	InitDeclaration(Nothing);
}

bool FPerihelionConfettiVertexFactory::ShouldCompilePermutation(const FVertexFactoryShaderPermutationParameters& Parameters)
{
	const FMaterialShaderParameters& Material = Parameters.MaterialParameters;
	return IsFeatureLevelSupported(Parameters.Platform, ERHIFeatureLevel::SM6) && ((Material.MaterialDomain == MD_Surface && Material.bIsUsedWithLidarPointCloud) || Material.bIsSpecialEngineMaterial);
}

void FPerihelionConfettiVertexFactory::ModifyCompilationEnvironment(const FVertexFactoryShaderPermutationParameters& /*Parameters*/, FShaderCompilerEnvironment& Environment)
{
	Environment.SetDefine(TEXT("RAY_TRACING_DYNAMIC_MESH_IN_LOCAL_SPACE"), 1);
}

void FPerihelionConfettiVertexFactory::ValidateCompiledResult(const FVertexFactoryType* /*Type*/, const EShaderPlatform /*Platform*/, const FShaderParameterMap& /*ParameterMap*/, TArray<FString>& /*Errors*/)
{
}

void Perihelion::FConfettiCorners::InitRHI(FRHICommandListBase& RHICmdList)
{
	TArray<uint16> Corners;
	Corners.Reserve(UE_ARRAY_COUNT(Order) * ConfettiLayout::ConfettiPerInstance);

	for (int32 Piece = 0; Piece < ConfettiLayout::ConfettiPerInstance; ++Piece)
	{
		for (const int32 Corner : Order)
		{
			Corners.Add(static_cast<uint16>(4 * Piece + Corner));
		}
	}

	IndexBufferRHI = UE::RHIResourceUtils::CreateIndexBufferFromArray(RHICmdList, TEXT("Perihelion.Confetti.Corners"), EBufferUsageFlags::Static, MakeConstArrayView(Corners));
}
