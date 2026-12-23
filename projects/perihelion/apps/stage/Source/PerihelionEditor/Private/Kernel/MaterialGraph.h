#pragma once

#include "CoreMinimal.h"
#include "Engine/EngineTypes.h"
#include "Materials/MaterialExpressionCustom.h"
#include "SceneTypes.h"

class UMaterial;
class UMaterialExpression;
class UMaterialParameterCollection;
class UTexture;

namespace Perihelion
{
	class FMaterialGraph;

	/**
	 * The outputs of a texture sample: its colour and each channel.
	 */
	namespace TextureChannel
	{
		/**
		 * The sample's colour, float3.
		 */
		inline constexpr int32 Rgb = 0;

		/**
		 * Its red channel.
		 */
		inline constexpr int32 Red = 1;

		/**
		 * Its green channel.
		 */
		inline constexpr int32 Green = 2;

		/**
		 * Its blue channel.
		 */
		inline constexpr int32 Blue = 3;

		/**
		 * Its alpha channel.
		 */
		inline constexpr int32 Alpha = 4;
	}

	/**
	 * One output of an expression in a material graph, which arithmetic and the graph's functions combine into new
	 * expressions, so a graph reads as the formula it computes. A texture sample's red channel is its output
	 * `TextureChannel::Red`; most expressions have only output 0.
	 */
	struct FGraphValue
	{
		/**
		 * The graph the expression belongs to.
		 */
		FMaterialGraph* Graph = nullptr;

		/**
		 * The expression.
		 */
		UMaterialExpression* Expression = nullptr;

		/**
		 * Which of its outputs.
		 */
		int32 Output = 0;

		/**
		 * Another output of the same expression, such as a texture sample's `TextureChannel::Red`.
		 */
		FGraphValue Channel(int32 Index) const;

		/**
		 * The first component.
		 */
		FGraphValue X() const;

		/**
		 * The second component.
		 */
		FGraphValue Y() const;

		/**
		 * The third component.
		 */
		FGraphValue Z() const;

		/**
		 * The first two components.
		 */
		FGraphValue XY() const;
	};

	/**
	 * The sum of two values.
	 */
	FGraphValue operator+(const FGraphValue& A, const FGraphValue& B);

	/**
	 * The difference of two values.
	 */
	FGraphValue operator-(const FGraphValue& A, const FGraphValue& B);

	/**
	 * The product of two values, component by component.
	 */
	FGraphValue operator*(const FGraphValue& A, const FGraphValue& B);

	/**
	 * The quotient of two values, component by component.
	 */
	FGraphValue operator/(const FGraphValue& A, const FGraphValue& B);

	/**
	 * A value plus a constant.
	 */
	FGraphValue operator+(const FGraphValue& A, double B);

	/**
	 * A value minus a constant.
	 */
	FGraphValue operator-(const FGraphValue& A, double B);

	/**
	 * A value times a constant.
	 */
	FGraphValue operator*(const FGraphValue& A, double B);

	/**
	 * A value over a constant.
	 */
	FGraphValue operator/(const FGraphValue& A, double B);

	/**
	 * A constant plus a value.
	 */
	FGraphValue operator+(double A, const FGraphValue& B);

	/**
	 * A constant minus a value.
	 */
	FGraphValue operator-(double A, const FGraphValue& B);

	/**
	 * A constant times a value.
	 */
	FGraphValue operator*(double A, const FGraphValue& B);

	/**
	 * A constant over a value.
	 */
	FGraphValue operator/(double A, const FGraphValue& B);

	/**
	 * A value negated.
	 */
	FGraphValue operator-(const FGraphValue& A);

	/**
	 * How a texture sample picks its mip level.
	 */
	enum class ETextureFootprint : uint8
	{
		/**
		 * From the screen derivatives of its coordinates, the engine's default (analytic where Nanite shades without
		 * pixel quads).
		 */
		Automatic,

		/**
		 * From derivatives the graph gives (`FMaterialGraph::Texture`'s `Derivatives`), for coordinates that jump where
		 * the footprint does not, such as a diode's centre.
		 */
		Given,
	};

	/**
	 * The derivatives of a texture sample's coordinates along the screen's x and y, for `ETextureFootprint::Given`.
	 */
	struct FTextureDerivatives
	{
		/**
		 * The change of the coordinates across one pixel along the screen's x.
		 */
		FGraphValue AlongX;

		/**
		 * Their change across one pixel along the screen's y.
		 */
		FGraphValue AlongY;
	};

	/**
	 * A material expression graph under construction: creates the expressions of the engine's material editor, wires
	 * them together and into the material's properties, and gathers what fails so the writer reports it. The stage's
	 * one builder of material graphs; `MaterialAssetWriter` writes what it builds.
	 */
	class FMaterialGraph
	{
	public:
		/**
		 * A graph in a material, whose show fields read the show's parameter collection.
		 */
		FMaterialGraph(UMaterial& Material, UMaterialParameterCollection& ShowCollection);

		/**
		 * The graph's values point at it: a copy would leave them behind.
		 */
		FMaterialGraph(const FMaterialGraph&) = delete;

		/**
		 * Not assigned, for the same reason.
		 */
		FMaterialGraph& operator=(const FMaterialGraph&) = delete;

		/**
		 * The material the graph builds.
		 */
		UMaterial& GetMaterial() const;

		/**
		 * A constant scalar.
		 */
		FGraphValue Constant(double Value);

		/**
		 * A constant float2.
		 */
		FGraphValue Constant(const FVector2D& Value);

		/**
		 * A constant colour or vector, float3.
		 */
		FGraphValue Constant(const FLinearColor& Value);

		/**
		 * A scalar parameter an instance can set.
		 */
		FGraphValue Scalar(FName Name, float DefaultValue);

		/**
		 * A colour parameter an instance can set, float3.
		 */
		FGraphValue Colour(FName Name, const FLinearColor& DefaultValue);

		/**
		 * A texture parameter an instance can swap, sampled at the coordinates: its outputs are `TextureChannel`'s.
		 */
		FGraphValue Texture(FName Name, UTexture& Texture, EMaterialSamplerType SamplerType, const FGraphValue& Coordinates);

		/**
		 * A texture parameter sampled with the mip level its given derivatives pick.
		 */
		FGraphValue Texture(FName Name, UTexture& Texture, EMaterialSamplerType SamplerType, const FGraphValue& Coordinates, const FTextureDerivatives& Derivatives);

		/**
		 * A texture object, for a custom expression to sample: it reads as `<Name>` and `<Name>Sampler`.
		 */
		FGraphValue TextureObject(UTexture& Texture);

		/**
		 * Chooses between two values by a static switch an instance sets: one shader permutation per choice, so a
		 * surface pays only for what it shows.
		 */
		FGraphValue Switch(FName Name, bool bDefaultValue, const FGraphValue& WhenOn, const FGraphValue& WhenOff);

		/**
		 * A scalar field of the show's parameter collection (`ShowParameters`).
		 */
		FGraphValue ShowScalar(const TCHAR* Field);

		/**
		 * A colour field of the show's parameter collection (`ShowParameters`), float3.
		 */
		FGraphValue ShowColour(const TCHAR* Field);

		/**
		 * A texture coordinate channel, float2.
		 */
		FGraphValue TextureCoordinate(int32 Channel);

		/**
		 * The world position, centimetres, float3.
		 */
		FGraphValue WorldPosition();

		/**
		 * The position in the instance's own frame (the mesh's, for a mesh that is not instanced), centimetres, float3:
		 * it rides with the instance as it moves.
		 */
		FGraphValue LocalPosition();

		/**
		 * The unit vector from the surface toward the camera, in the world, float3.
		 */
		FGraphValue CameraVector();

		/**
		 * The vertex normal in the world, float3.
		 */
		FGraphValue VertexNormal();

		/**
		 * One float of the instance's custom data; `Default` for a mesh that is not instanced or an instance with fewer
		 * custom floats.
		 */
		FGraphValue PerInstanceCustomData(int32 Index, float Default);

		/**
		 * One float of the custom data of whatever draws the surface: an instance's own (`PerInstanceCustomData`) on an
		 * instanced mesh, the primitive's (`SetCustomPrimitiveDataFloat`) on a mesh drawn alone, so one material
		 * dresses a thing both ways.
		 */
		FGraphValue CustomData(int32 Index);

		/**
		 * Three floats of the instance's custom data from an index, float3; `Default` for a mesh that is not instanced
		 * or an instance that has not written them.
		 */
		FGraphValue PerInstanceCustomData3(int32 FirstIndex, const FLinearColor& Default);

		/**
		 * A direction in the world turned into the surface's tangent space, for the normal of a material whose normal
		 * is in tangent space.
		 */
		FGraphValue WorldToTangent(const FGraphValue& Direction);

		/**
		 * A vector in the instance's own frame (`LocalPosition`'s) turned into the world, with the instance's rotation
		 * and scale.
		 */
		FGraphValue InstanceToWorld(const FGraphValue& Vector);

		/**
		 * The smaller of two values, component by component.
		 */
		FGraphValue Min(const FGraphValue& A, const FGraphValue& B);

		/**
		 * The larger of two values, component by component.
		 */
		FGraphValue Max(const FGraphValue& A, const FGraphValue& B);

		/**
		 * `lerp(A, B, Alpha)`.
		 */
		FGraphValue Lerp(const FGraphValue& A, const FGraphValue& B, const FGraphValue& Alpha);

		/**
		 * `saturate(X)`.
		 */
		FGraphValue Saturate(const FGraphValue& X);

		/**
		 * `abs(X)`.
		 */
		FGraphValue Abs(const FGraphValue& X);

		/**
		 * `floor(X)`.
		 */
		FGraphValue Floor(const FGraphValue& X);

		/**
		 * `frac(X)`.
		 */
		FGraphValue Frac(const FGraphValue& X);

		/**
		 * `pow(X, Exponent)`.
		 */
		FGraphValue Power(const FGraphValue& X, double Exponent);

		/**
		 * `dot(A, B)`.
		 */
		FGraphValue Dot(const FGraphValue& A, const FGraphValue& B);

		/**
		 * `length(X)`.
		 */
		FGraphValue Length(const FGraphValue& X);

		/**
		 * The smooth step from 0 at or below `Low` to 1 at or above `High`.
		 */
		FGraphValue SmoothStep(double Low, double High, const FGraphValue& X);

		/**
		 * Keeps the named components of a vector, in order: `Mask(X, true, false, true)` is `X.rb`.
		 */
		FGraphValue Mask(const FGraphValue& X, bool bKeepsRed, bool bKeepsGreen, bool bKeepsBlue = false, bool bKeepsAlpha = false);

		/**
		 * `float(A, B)`: B's components after A's.
		 */
		FGraphValue Append(const FGraphValue& A, const FGraphValue& B);

		/**
		 * The value's change across one pixel along the screen's x, computed analytically where Nanite shades without
		 * pixel quads.
		 */
		FGraphValue Ddx(const FGraphValue& X);

		/**
		 * The value's change across one pixel along the screen's y.
		 */
		FGraphValue Ddy(const FGraphValue& X);

		/**
		 * A custom expression: HLSL that the graph cannot say (generated screen content). It includes the shared shader
		 * files and its own, sees the show's enumerations as defines, gets the named inputs and every field of the
		 * show, gathered into `Show` before the body runs, and returns a value of the output type.
		 */
		FGraphValue Custom(const FString& Description, ECustomMaterialOutputType OutputType, const FString& Body, TConstArrayView<TPair<FName, FGraphValue>> Inputs, TConstArrayView<FString> Include);

		/**
		 * Feeds a property of the material, such as `MP_BaseColor`.
		 */
		void Connect(EMaterialProperty Property, const FGraphValue& Value);

		/**
		 * Feeds the normal of a clear coat's lower layer, under its smooth coat: the facets of a lens under its glass.
		 */
		void ConnectClearCoatBottomNormal(const FGraphValue& Value);

		/**
		 * What failed while the graph was built, empty when nothing did.
		 */
		const TArray<FString>& GetErrors() const;

	private:
		friend FGraphValue operator+(const FGraphValue& A, const FGraphValue& B);
		friend FGraphValue operator-(const FGraphValue& A, const FGraphValue& B);
		friend FGraphValue operator*(const FGraphValue& A, const FGraphValue& B);
		friend FGraphValue operator/(const FGraphValue& A, const FGraphValue& B);
		friend struct FGraphValue;

		/**
		 * Creates an expression of a class inside the material.
		 */
		template <typename TExpression> TExpression& Create();

		/**
		 * The value of an expression's output.
		 */
		FGraphValue Of(UMaterialExpression& Expression, int32 Output = 0);

		/**
		 * An expression of two inputs, `A` and `B`, such as an Add.
		 */
		template <typename TExpression> FGraphValue Binary(const FGraphValue& A, const FGraphValue& B);

		/**
		 * A field of the show's parameter collection, one expression per field however often it is read.
		 */
		FGraphValue ShowField(const TCHAR* Field);

		/**
		 * The material the expressions are made in.
		 */
		UMaterial& Material;

		/**
		 * The show's parameter collection, whose fields `ShowField` reads.
		 */
		UMaterialParameterCollection& ShowCollection;

		/**
		 * The expression that reads each field of the show, by the field's name.
		 */
		TMap<FString, FGraphValue> ShowFieldExpressions;

		/**
		 * What has failed so far, a sentence each.
		 */
		TArray<FString> Errors;
	};
}
