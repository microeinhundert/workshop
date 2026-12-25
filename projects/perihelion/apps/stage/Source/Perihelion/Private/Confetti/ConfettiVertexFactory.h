#pragma once

#include "CoreMinimal.h"
#include "RenderResource.h"
#include "VertexFactory.h"

/**
 * How the engine's passes draw the pieces of confetti in the picture (`Shaders/ConfettiVertexFactory.ush`): each is a
 * quad, or a sheet of them where it is seen large enough to show its bend, worked out from the list the confetti's pass
 * wrote, with no vertex buffer at all. Only a material used with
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
	 * Tells the compiler that the triangles the lights' shadows are traced against lie in the stage's own space.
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
	 * The corners of one instance of the confetti's draw: a run of quads, two triangles each.
	 */
	class FConfettiCorners final : public FIndexBuffer
	{
	public:
		/**
		 * The corners of a quad's two triangles, three to each, by their number: a corner stands at the far end of the
		 * quad's length where the number's first bit is set, and of its width where the second is. They go round so
		 * that the engine's front is the side the piece's face points out of: it turns the face toward the camera by
		 * which side it sees, so the other way round every piece is lit as from behind.
		 */
		static constexpr int32 Order[] = {0, 2, 1, 1, 2, 3};

		/**
		 * Writes them.
		 */
		void InitRHI(FRHICommandListBase& RHICmdList) override;
	};
}
