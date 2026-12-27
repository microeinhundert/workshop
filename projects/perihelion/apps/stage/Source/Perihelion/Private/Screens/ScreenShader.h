#pragma once

#include "RenderGraphResources.h"

#include "ScreenAtlas.h"
#include "Stage/StagePassShader.h"

namespace Perihelion
{
	/**
	 * The side of the square of texels a group draws.
	 */
	constexpr int32 TileTexels = 8;

	/**
	 * What the shaders of the screens' content share.
	 */
	class FScreenShader : public FStagePassShader
	{
	public:
		/**
		 * A shader not yet compiled.
		 */
		FScreenShader() = default;

		/**
		 * A compiled one.
		 */
		explicit FScreenShader(const ShaderMetaType::CompiledShaderInitializerType& Initializer) : FStagePassShader(Initializer)
		{
		}

		/**
		 * Tells the shader how large its tiles and the faces' gutters are.
		 */
		static void ModifyCompilationEnvironment(const FGlobalShaderPermutationParameters& Parameters, FShaderCompilerEnvironment& Environment)
		{
			FStagePassShader::ModifyCompilationEnvironment(Parameters, Environment);
			Environment.SetDefine(TEXT("SCREEN_GUTTER"), ScreenAtlas::Gutter);
			Environment.SetDefine(TEXT("SCREEN_TILE"), TileTexels);
		}
	};

	/**
	 * Where a use is drawn, as both shaders read it.
	 */
	struct FScreenPlaces
	{
		/**
		 * How each face shows the picture.
		 */
		FRDGBufferSRV* Faces = nullptr;

		/**
		 * What each group draws.
		 */
		FRDGBufferSRV* Tiles = nullptr;

		/**
		 * The smallest rectangle of the atlas round all of it.
		 */
		FIntRect Texels;

		/**
		 * How many groups there are.
		 */
		FIntVector Groups = FIntVector::ZeroValue;
	};
}
