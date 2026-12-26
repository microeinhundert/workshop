#pragma once

#include "CoreMinimal.h"
#include "DataDrivenShaderPlatformInfo.h"
#include "GlobalShader.h"

namespace Perihelion
{
	/**
	 * What the compute shaders of the stage's own passes share: where they compile.
	 */
	class FStagePassShader : public FGlobalShader
	{
	public:
		/**
		 * A shader not yet compiled.
		 */
		FStagePassShader() = default;

		/**
		 * A compiled one.
		 */
		explicit FStagePassShader(const ShaderMetaType::CompiledShaderInitializerType& Initializer) : FGlobalShader(Initializer)
		{
		}

		/**
		 * Compiled for the stage's own platform.
		 */
		static bool ShouldCompilePermutation(const FGlobalShaderPermutationParameters& Parameters)
		{
			return IsFeatureLevelSupported(Parameters.Platform, ERHIFeatureLevel::SM6);
		}
	};
}
