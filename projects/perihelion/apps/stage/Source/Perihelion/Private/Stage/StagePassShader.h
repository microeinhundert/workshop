#pragma once

#include "CoreMinimal.h"
#include "DataDrivenShaderPlatformInfo.h"
#include "GlobalShader.h"

#include "ShowParameters.h"

namespace Perihelion
{
	/**
	 * What the compute shaders of the stage's own passes share: where they compile and what they are told of the show's
	 * screens.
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
}
