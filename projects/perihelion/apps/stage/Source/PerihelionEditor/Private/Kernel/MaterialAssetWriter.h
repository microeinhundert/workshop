#pragma once

#include "CoreMinimal.h"
#include "Engine/EngineTypes.h"
#include "MaterialDomain.h"
#include "Materials/MaterialInterface.h"
#include "RHIShaderPlatform.h"
#include "SceneTypes.h"
#include "Templates/ValueOrError.h"

#include "Kernel/MaterialGraph.h"

class UMaterial;
class UMaterialInstanceConstant;

namespace Perihelion
{
	class FGeneratorContext;

	/**
	 * How a material graph draws and lights, and what it is drawn on.
	 */
	struct FMaterialSettings
	{
		/**
		 * What the material draws: a surface, a post-process pass, a volume.
		 */
		TEnumAsByte<EMaterialDomain> Domain = MD_Surface;

		/**
		 * How it blends.
		 */
		TEnumAsByte<EBlendMode> Blend = BLEND_Opaque;

		/**
		 * How it is lit.
		 */
		TEnumAsByte<EMaterialShadingModel> ShadingModel = MSM_DefaultLit;

		/**
		 * How what it lets through is lit, where it blends: by the volume round it, or by each light at each pixel.
		 */
		TEnumAsByte<ETranslucencyLightingMode> TranslucencyLighting = TLM_VolumetricNonDirectional;

		/**
		 * Whether both faces draw.
		 */
		bool bIsTwoSided = false;

		/**
		 * Whether the normal it computes is in the mesh's tangent space (true) or in world space.
		 */
		bool bHasTangentSpaceNormal = true;

		/**
		 * The mesh kinds it is used with, such as `MATUSAGE_Nanite` and `MATUSAGE_InstancedStaticMeshes`.
		 */
		TArray<EMaterialUsage> Usages;
	};

	/**
	 * The parameters a material instance overrides, each of which its parent must have.
	 */
	struct FMaterialInstanceSpec
	{
		/**
		 * The scalar parameters by name.
		 */
		TMap<FName, float> Scalars;

		/**
		 * The vector parameters by name.
		 */
		TMap<FName, FLinearColor> Vectors;

		/**
		 * The texture parameters by name, each the name of a generated texture (`StageAssets::TexturePath`).
		 */
		TMap<FName, FString> Textures;

		/**
		 * The static switches by name: each choice compiles the instance's own shaders.
		 */
		TMap<FName, bool> Switches;

		/**
		 * The shading model the instance draws with in place of its parent's (a
		 * clear coat over a finish, cloth for a drape), none to keep the parent's.
		 */
		TOptional<EMaterialShadingModel> ShadingModel;
	};

	namespace MaterialAssetWriter
	{
		/**
		 * The one shader platform the stage renders on, which every material is
		 * compiled and checked for: Shader Model 6 in the machine's own graphics API.
		 */
		inline constexpr EShaderPlatform ShaderPlatform = PLATFORM_MAC ? SP_METAL_SM6 : SP_VULKAN_SM6;

		/**
		 * The function that builds a material's graph, failing with the reason.
		 */
		using FBuildGraph = TFunctionRef<TValueOrError<void, FString>(FMaterialGraph& Graph)>;

		/**
		 * Writes a material built as an expression graph at `StageAssets::MaterialPath(Name)`, its expressions'
		 * identities derived from its path and its shader key (its state) from its path and its graph. Fails, saying
		 * why, where the build fails, an expression cannot be wired or the run has no show collection.
		 */
		TValueOrError<UMaterial*, FString> WriteGraphMaterial(FGeneratorContext& Context, FStringView Name, const FMaterialSettings& Settings, const FBuildGraph& Build);

		/**
		 * Writes an instance at `StageAssets::MaterialPath(Name)` of the material or instance named `Parent`, its
		 * parameter state from its path, its parent's state and its parameters. Fails, saying why, where the run cannot
		 * find the parent, a texture it names, or a parameter of the parent it sets.
		 */
		TValueOrError<UMaterialInstanceConstant*, FString> WriteMaterialInstance(FGeneratorContext& Context, FStringView Name, FStringView Parent, const FMaterialInstanceSpec& Spec);

		/**
		 * Compiles every material and every instance with a static permutation of its own for
		 * `ShaderPlatform`, all at once, and waits for them: the shaders behind every switch, each
		 * under the key its material's state gives, so a second run finds them in the cache.
		 * Fails, naming the material and the compiler's words, at the first that does not compile.
		 */
		TValueOrError<void, FString> Compile(TConstArrayView<UMaterialInterface*> Materials);
	}
}
