#pragma once

#include "CoreMinimal.h"
#include "RenderResource.h"
#include "VertexFactory.h"

/**
 * How the engine's passes draw the pieces of confetti in the picture (`Shaders/ConfettiVertexFactory.ush`): each is a
 * quad worked out from the list the confetti's pass wrote, with no vertex buffer at all. Only a material used with
 * point clouds is compiled for it, a usage nothing else on the stage has. The engine's macros take a factory in no
 * namespace.
 */
class FPerihelionConfettiVertexFactory final : public FVertexFactory
{
	DECLARE_VERTEX_FACTORY_TYPE(FPerihelionConfettiVertexFactory);

public:
	/**
	 * A factory for a feature level.
	 */
	explicit FPerihelionConfettiVertexFactory(ERHIFeatureLevel::Type FeatureLevel);

	/**
	 * Declares that nothing is read from a vertex buffer.
	 */
	void InitRHI(FRHICommandListBase& RHICmdList) override;

	/**
	 * Compiled for the confetti's material and the engine's own.
	 */
	static bool ShouldCompilePermutation(const FVertexFactoryShaderPermutationParameters& Parameters);

	/**
	 * Asks nothing of the compiler.
	 */
	static void ModifyCompilationEnvironment(const FVertexFactoryShaderPermutationParameters& Parameters, FShaderCompilerEnvironment& Environment);

	/**
	 * Finds nothing wrong with what was compiled.
	 */
	static void ValidateCompiledResult(const FVertexFactoryType* Type, EShaderPlatform Platform, const FShaderParameterMap& ParameterMap, TArray<FString>& Errors);

	/**
	 * The pieces in the picture, which the passes read while they draw.
	 */
	FRHIShaderResourceView* Shown = nullptr;
};

namespace Perihelion
{
	/**
	 * The corners of one instance of the confetti's draw: a run of pieces, two triangles each.
	 */
	class FConfettiCorners final : public FIndexBuffer
	{
	public:
		/**
		 * Writes them.
		 */
		void InitRHI(FRHICommandListBase& RHICmdList) override;
	};
}
