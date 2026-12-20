#pragma once

#include "CoreMinimal.h"
#include "Engine/EngineTypes.h"
#include "MaterialDomain.h"
#include "Materials/MaterialExpressionWorldPosition.h"
#include "Materials/MaterialInterface.h"
#include "SceneTypes.h"
#include "Templates/ValueOrError.h"

class UMaterial;
class UMaterialExpression;
class UMaterialInstanceConstant;
class UTexture;

namespace Perihelion
{
	class FGeneratorContext;

	/** One input of a material's custom expressions: its name in the HLSL and the expression the Generator creates to feed it. */
	struct FMaterialInput
	{
		/** The function that creates the feeding expression inside a material. */
		using FCreate = TFunction<UMaterialExpression*(UMaterial& Material)>;

		/** The input's name, which the HLSL of every output reads. */
		FName Name;

		/** Creates the expression that feeds it, once per material. */
		FCreate Create;
	};

	/** The inputs the stage's materials read; a material may also make its own `FMaterialInput`. */
	namespace MaterialInputs
	{
		/** A texture coordinate channel (`TexCoord[n]`), float2: UV0 is three.js's `uv`, UV1.x a finish mesh's finish id. */
		FMaterialInput TextureCoordinate(FName Name, int32 Channel);

		/** One float of the instance's custom data, float. */
		FMaterialInput PerInstanceCustomData(FName Name, int32 Index);

		/** Three consecutive floats of the instance's custom data, float3. */
		FMaterialInput PerInstanceCustomData3(FName Name, int32 FirstIndex);

		/** One float of the primitive's custom data, float. */
		FMaterialInput CustomPrimitiveData(FName Name, int32 Index);

		/** The world position, centimetres, float3; `StageSpace.ush`'s `PerihelionOriginalFromWorld` carries it into the original's. */
		FMaterialInput WorldPosition(FName Name, EWorldPositionIncludedOffsets Offsets = WPT_Default);

		/** The camera's world position, centimetres, float3. */
		FMaterialInput CameraPosition(FName Name);

		/** The vertex normal in world space, float3. */
		FMaterialInput VertexNormal(FName Name);

		/** The vertex position before any deformation, in the mesh's local space, centimetres, float3. */
		FMaterialInput PreSkinnedPosition(FName Name);

		/** A scalar parameter a material instance can set, float. */
		FMaterialInput ScalarParameter(FName Name, float DefaultValue);

		/** A vector parameter a material instance can set, float4. */
		FMaterialInput VectorParameter(FName Name, const FLinearColor& DefaultValue);

		/** A texture object, which the HLSL samples with `Texture3DSample(<Name>, <Name>Sampler, …)` or its 2D form. */
		FMaterialInput TextureObject(FName Name, UTexture& Texture);
	}

	/** One material property a custom expression computes: its HLSL body, which returns the property's value and may read every input and the show as `Show`. */
	struct FMaterialOutput
	{
		/** The property it feeds, such as `MP_EmissiveColor`. */
		EMaterialProperty Property = MP_EmissiveColor;

		/** The HLSL body, ending in a `return`. */
		FString Code;
	};

	/**
	 * A material the Generator writes, all of its computation in the stage's HLSL: one custom expression per output, each given every input and the show's fields from `MPC_Show` (readable as the
	 * struct `Show` of `ShowState.ush`), and including the shared `PerihelionCommon.ush`, `StageSpace.ush` and `ShowState.ush` besides its own files.
	 */
	struct FMaterialSpec
	{
		/** What the material draws: a surface, a post-process pass, a volume. */
		TEnumAsByte<EMaterialDomain> Domain = MD_Surface;

		/** How it blends. */
		TEnumAsByte<EBlendMode> Blend = BLEND_Opaque;

		/** How it is lit. */
		TEnumAsByte<EMaterialShadingModel> ShadingModel = MSM_DefaultLit;

		/** Whether both faces draw, as every shader material of the original does. */
		bool bIsTwoSided = false;

		/** The mesh kinds it is used with, such as `MATUSAGE_Nanite` and `MATUSAGE_InstancedStaticMeshes`. */
		TArray<EMaterialUsage> Usages;

		/** The stage's HLSL files it includes, by their names in `Shaders/` (`StageLed.ush`). */
		TArray<FString> Include;

		/** The inputs every output reads. */
		TArray<FMaterialInput> Inputs;

		/** The properties it computes. */
		TArray<FMaterialOutput> Outputs;

		/** Sets what the fields above do not (a post-process pass's blendable location, a translucent pass's lighting), before the material compiles; nothing when unset. */
		TFunction<void(UMaterial& Material)> Configure;
	};

	/** The parameters a material instance overrides. */
	struct FMaterialInstanceSpec
	{
		/** The scalar parameters by name. */
		TMap<FName, float> Scalars;

		/** The vector parameters by name. */
		TMap<FName, FLinearColor> Vectors;
	};

	namespace MaterialAssetWriter
	{
		/** Writes a material at `StageAssets::MaterialPath(Name)`. Fails, saying why, where an output feeds a property no custom expression can, or the run has no show collection. */
		TValueOrError<UMaterial*, FString> WriteMaterial(FGeneratorContext& Context, FStringView Name, const FMaterialSpec& Spec);

		/** Writes an instance at `StageAssets::MaterialPath(Name)` of the material or instance named `Parent`. Fails, saying why, where the run cannot find the parent. */
		TValueOrError<UMaterialInstanceConstant*, FString> WriteMaterialInstance(FGeneratorContext& Context, FStringView Name, FStringView Parent, const FMaterialInstanceSpec& Spec);
	}
}
