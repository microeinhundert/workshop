#pragma once

#include "CoreMinimal.h"
#include "Engine/EngineTypes.h"
#include "MaterialDomain.h"
#include "Materials/MaterialExpressionCustom.h"
#include "Materials/MaterialExpressionWorldPosition.h"
#include "Materials/MaterialInterface.h"
#include "SceneTypes.h"
#include "Templates/ValueOrError.h"

class UMaterial;
class UMaterialExpression;
class UMaterialInstanceConstant;
class UMaterialParameterCollection;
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
		/** A texture coordinate channel (`TexCoord[n]`), float2. */
		FMaterialInput TextureCoordinate(FName Name, int32 Channel);

		/** One float of the instance's custom data, float. */
		FMaterialInput PerInstanceCustomData(FName Name, int32 Index);

		/** Three consecutive floats of the instance's custom data, float3. */
		FMaterialInput PerInstanceCustomData3(FName Name, int32 FirstIndex);

		/** One float of the primitive's custom data, float. */
		FMaterialInput CustomPrimitiveData(FName Name, int32 Index);

		/** The world position, centimetres, float3. */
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
	 * A material written as custom expressions: one per output, each given every input and the show's fields from `MPC_Show` (readable as the struct `Show` of `ShowState.ush`), and including the
	 * shared `PerihelionCommon.ush`, `StageSpace.ush` and `ShowState.ush` besides its own files. The stable entry point for materials whose every property is generated content (the crowd's);
	 * a surface is a graph (`FMaterialGraph`).
	 */
	struct FMaterialSpec
	{
		/** What the material draws: a surface, a post-process pass, a volume. */
		TEnumAsByte<EMaterialDomain> Domain = MD_Surface;

		/** How it blends. */
		TEnumAsByte<EBlendMode> Blend = BLEND_Opaque;

		/** How it is lit. */
		TEnumAsByte<EMaterialShadingModel> ShadingModel = MSM_DefaultLit;

		/** Whether both faces draw. */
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

	/** How a material graph draws and lights, and what it is drawn on. */
	struct FMaterialSettings
	{
		/** What the material draws: a surface, a post-process pass, a volume. */
		TEnumAsByte<EMaterialDomain> Domain = MD_Surface;

		/** How it blends. */
		TEnumAsByte<EBlendMode> Blend = BLEND_Opaque;

		/** How it is lit. */
		TEnumAsByte<EMaterialShadingModel> ShadingModel = MSM_DefaultLit;

		/** Whether both faces draw. */
		bool bIsTwoSided = false;

		/** Whether the normal it computes is in the mesh's tangent space (true) or in world space. */
		bool bHasTangentSpaceNormal = true;

		/** The mesh kinds it is used with, such as `MATUSAGE_Nanite` and `MATUSAGE_InstancedStaticMeshes`. */
		TArray<EMaterialUsage> Usages;
	};

	/** One output of an expression in a material graph: a texture sample's red channel is its output 1, most expressions have only output 0. */
	struct FMaterialValue
	{
		/** The expression. */
		UMaterialExpression* Expression = nullptr;

		/** Which of its outputs. */
		int32 Output = 0;
	};

	/** The outputs of a texture sample: its colour and each channel. */
	namespace TextureChannel
	{
		inline constexpr int32 Rgb = 0;
		inline constexpr int32 Red = 1;
		inline constexpr int32 Green = 2;
		inline constexpr int32 Blue = 3;
		inline constexpr int32 Alpha = 4;
	}

	/**
	 * A material expression graph under construction: creates the expressions of the engine's material editor, wires them together and into the material's properties, and gathers what fails
	 * so the writer reports it. Every value is an `FMaterialValue`, so a texture's channels and an expression's single output read alike.
	 */
	class FMaterialGraph
	{
	public:
		FMaterialGraph(UMaterial& Material, UMaterialParameterCollection& ShowCollection);

		/** The material the graph builds. */
		UMaterial& GetMaterial() const;

		/** A constant scalar. */
		FMaterialValue Constant(float Value);

		/** A constant colour or vector, float3. */
		FMaterialValue Constant(const FLinearColor& Value);

		/** A constant float2. */
		FMaterialValue Constant(const FVector2D& Value);

		/** A scalar parameter an instance can set. */
		FMaterialValue Scalar(FName Name, float DefaultValue);

		/** A colour parameter an instance can set, float3. */
		FMaterialValue Colour(FName Name, const FLinearColor& DefaultValue);

		/** A texture parameter an instance can swap, sampled at the coordinates: its outputs are `TextureChannel`'s. */
		FMaterialValue Texture(FName Name, UTexture& Texture, EMaterialSamplerType SamplerType, FMaterialValue Coordinates);

		/** A texture object, for a custom expression to sample: it reads as `<Name>` and `<Name>Sampler`. */
		FMaterialValue TextureObject(UTexture& Texture);

		/** One output of a texture sample, such as its `TextureChannel::Red`. */
		static FMaterialValue Channel(FMaterialValue Sample, int32 Output);

		/** Chooses between two values by a static switch an instance sets: one shader permutation per choice, so a finish pays only for what it shows. */
		FMaterialValue Switch(FName Name, bool bDefaultValue, FMaterialValue WhenOn, FMaterialValue WhenOff);

		/** A scalar field of the show's parameter collection (`ShowParameters`). */
		FMaterialValue ShowScalar(const TCHAR* Field);

		/** A colour field of the show's parameter collection (`ShowParameters`), float3. */
		FMaterialValue ShowColour(const TCHAR* Field);

		/** A texture coordinate channel, float2. */
		FMaterialValue TextureCoordinate(int32 Channel);

		/** The world position, centimetres, float3. */
		FMaterialValue WorldPosition();

		/** Three floats of the instance's custom data from an index, float3, zero for a mesh that is not instanced. */
		FMaterialValue PerInstanceCustomData3(int32 FirstIndex);

		/** A direction in world space turned into the surface's tangent space, for the normal of a material whose normal is in tangent space. */
		FMaterialValue WorldToTangent(FMaterialValue Direction);

		/** `A + B`. */
		FMaterialValue Add(FMaterialValue A, FMaterialValue B);

		/** `A - B`. */
		FMaterialValue Subtract(FMaterialValue A, FMaterialValue B);

		/** `A * B`. */
		FMaterialValue Multiply(FMaterialValue A, FMaterialValue B);

		/** `A / B`. */
		FMaterialValue Divide(FMaterialValue A, FMaterialValue B);

		/** `lerp(A, B, Alpha)`. */
		FMaterialValue Lerp(FMaterialValue A, FMaterialValue B, FMaterialValue Alpha);

		/** `saturate(X)`. */
		FMaterialValue Saturate(FMaterialValue X);

		/** `1 - X`. */
		FMaterialValue OneMinus(FMaterialValue X);

		/** Keeps the named components of a vector, in order: `Mask(X, true, false, true)` is `X.rb`. */
		FMaterialValue Mask(FMaterialValue X, bool bKeepsRed, bool bKeepsGreen, bool bKeepsBlue = false, bool bKeepsAlpha = false);

		/** `float(A, B)`: B's components after A's. */
		FMaterialValue Append(FMaterialValue A, FMaterialValue B);

		/** The value's change across one pixel along the screen's x, computed analytically where Nanite shades without pixel quads. */
		FMaterialValue Ddx(FMaterialValue X);

		/** The value's change across one pixel along the screen's y. */
		FMaterialValue Ddy(FMaterialValue X);

		/**
		 * A custom expression: HLSL that the graph cannot say (generated screen content). It includes the shared shader files and its own, gets the named inputs and every field of the show,
		 * gathered into `Show` before the body runs, and returns a value of the output type.
		 */
		FMaterialValue Custom(const FString& Description, ECustomMaterialOutputType OutputType, const FString& Body, const TArray<TPair<FName, FMaterialValue>>& Inputs, const TArray<FString>& Include);

		/** Feeds a property of the material, such as `MP_BaseColor`. */
		void Connect(EMaterialProperty Property, FMaterialValue Value);

		/** What failed while the graph was built, empty when nothing did. */
		const TArray<FString>& GetErrors() const;

	private:
		/** Creates an expression of a class inside the material. */
		template <typename TExpression> TExpression& Create();

		/** A field of the show's parameter collection, one expression per field however often it is read. */
		FMaterialValue ShowField(const TCHAR* Field);

		UMaterial& Material;
		UMaterialParameterCollection& ShowCollection;
		TMap<FString, FMaterialValue> ShowFieldExpressions;
		TArray<FString> Errors;
	};

	/** The parameters a material instance overrides. */
	struct FMaterialInstanceSpec
	{
		/** The scalar parameters by name. */
		TMap<FName, float> Scalars;

		/** The vector parameters by name. */
		TMap<FName, FLinearColor> Vectors;

		/** The texture parameters by name, each the name of a generated texture (`StageAssets::TexturePath`). */
		TMap<FName, FString> Textures;

		/** The static switches by name: each choice compiles the instance's own shaders. */
		TMap<FName, bool> Switches;

		/** The shading model the instance draws with in place of its parent's (a clear coat over a finish), none to keep the parent's. */
		TOptional<EMaterialShadingModel> ShadingModel;
	};

	namespace MaterialAssetWriter
	{
		/** Writes a material whose every property a custom expression computes, at `StageAssets::MaterialPath(Name)`. Fails, saying why, where an output feeds a property no custom expression can, or the run has no show collection. */
		TValueOrError<UMaterial*, FString> WriteMaterial(FGeneratorContext& Context, FStringView Name, const FMaterialSpec& Spec);

		/** The function that builds a material's graph, failing with the reason. */
		using FBuildGraph = TFunctionRef<TValueOrError<void, FString>(FMaterialGraph& Graph)>;

		/** Writes a material built as an expression graph at `StageAssets::MaterialPath(Name)`. Fails, saying why, where the build fails, an expression cannot be wired or the run has no show collection. */
		TValueOrError<UMaterial*, FString> WriteGraphMaterial(FGeneratorContext& Context, FStringView Name, const FMaterialSettings& Settings, FBuildGraph Build);

		/** Writes an instance at `StageAssets::MaterialPath(Name)` of the material or instance named `Parent`. Fails, saying why, where the run cannot find the parent or a texture it names. */
		TValueOrError<UMaterialInstanceConstant*, FString> WriteMaterialInstance(FGeneratorContext& Context, FStringView Name, FStringView Parent, const FMaterialInstanceSpec& Spec);
	}
}
