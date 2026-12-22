#include "Kernel/MaterialGraph.h"

#include "Engine/Texture.h"
#include "MaterialEditingLibrary.h"
#include "Materials/Material.h"
#include "Materials/MaterialAttributeDefinitionMap.h"
#include "Materials/MaterialExpressionAbs.h"
#include "Materials/MaterialExpressionAdd.h"
#include "Materials/MaterialExpressionAppendVector.h"
#include "Materials/MaterialExpressionCameraVectorWS.h"
#include "Materials/MaterialExpressionClearCoatNormalCustomOutput.h"
#include "Materials/MaterialExpressionCollectionParameter.h"
#include "Materials/MaterialExpressionComponentMask.h"
#include "Materials/MaterialExpressionConstant.h"
#include "Materials/MaterialExpressionConstant2Vector.h"
#include "Materials/MaterialExpressionConstant3Vector.h"
#include "Materials/MaterialExpressionCustom.h"
#include "Materials/MaterialExpressionDDX.h"
#include "Materials/MaterialExpressionDDY.h"
#include "Materials/MaterialExpressionDivide.h"
#include "Materials/MaterialExpressionDotProduct.h"
#include "Materials/MaterialExpressionFloor.h"
#include "Materials/MaterialExpressionFrac.h"
#include "Materials/MaterialExpressionLength.h"
#include "Materials/MaterialExpressionLinearInterpolate.h"
#include "Materials/MaterialExpressionLocalPosition.h"
#include "Materials/MaterialExpressionMax.h"
#include "Materials/MaterialExpressionMin.h"
#include "Materials/MaterialExpressionMultiply.h"
#include "Materials/MaterialExpressionPerInstanceCustomData.h"
#include "Materials/MaterialExpressionPower.h"
#include "Materials/MaterialExpressionSaturate.h"
#include "Materials/MaterialExpressionScalarParameter.h"
#include "Materials/MaterialExpressionSmoothStep.h"
#include "Materials/MaterialExpressionStaticSwitchParameter.h"
#include "Materials/MaterialExpressionSubtract.h"
#include "Materials/MaterialExpressionTextureCoordinate.h"
#include "Materials/MaterialExpressionTextureObject.h"
#include "Materials/MaterialExpressionTextureSampleParameter2D.h"
#include "Materials/MaterialExpressionTransform.h"
#include "Materials/MaterialExpressionVectorParameter.h"
#include "Materials/MaterialExpressionVertexNormalWS.h"
#include "Materials/MaterialExpressionWorldPosition.h"
#include "Materials/MaterialParameterCollection.h"

#include "ShaderDirectory.h"
#include "ShowParameters.h"

namespace Perihelion
{
	namespace
	{
		/**
		 * The stage's HLSL every custom expression includes.
		 */
		const TCHAR* const SharedIncludes[] = {TEXT("PerihelionCommon.ush"), TEXT("ShowState.ush")};

		/**
		 * The name an input of the show has in the HLSL: `Show` and the field, `ShowBeat`.
		 */
		FName ShowInputName(const TCHAR* Field)
		{
			return FName(FString::Printf(TEXT("Show%s"), Field));
		}

		/**
		 * Every field of the show, scalars first, in `ShowParameters`' order.
		 */
		TArray<const TCHAR*> ShowFields()
		{
			TArray<const TCHAR*> Fields;

			for (const ShowParameters::FScalarField& Field : ShowParameters::Scalars)
			{
				Fields.Add(Field.Name);
			}

			Fields.Append(ShowParameters::Vectors, UE_ARRAY_COUNT(ShowParameters::Vectors));

			return Fields;
		}

		/**
		 * The HLSL that opens every custom expression: the show's fields gathered into `Show`.
		 */
		FString ShowPrologue()
		{
			return FString::Printf(TEXT("FPerihelionShow Show = PerihelionMakeShow(%s);\n"), *FString::JoinBy(ShowFields(), TEXT(", "), [](const TCHAR* Field) {
				return ShowInputName(Field).ToString();
			}));
		}

		/**
		 * The include paths of a custom expression: the shared files, then its own.
		 */
		TArray<FString> IncludePaths(const TConstArrayView<FString> Include)
		{
			TArray<FString> Paths;

			for (const TCHAR* const Shared : SharedIncludes)
			{
				Paths.Add(FString::Printf(TEXT("%s/%s"), ShaderDirectory, Shared));
			}
			for (const FString& Own : Include)
			{
				Paths.Add(FString::Printf(TEXT("%s/%s"), ShaderDirectory, *Own));
			}

			return Paths;
		}

		/**
		 * Connects an input of an expression to a value.
		 */
		void Feed(FExpressionInput& Input, const FGraphValue& Value)
		{
			Input.Connect(Value.Output, Value.Expression);
		}

		/**
		 * A constant the operators with a number build in the value's graph.
		 */
		FGraphValue ConstantOf(const FGraphValue& Value, const double Number)
		{
			return Value.Graph->Constant(Number);
		}
	}

	FGraphValue FGraphValue::Channel(const int32 Index) const
	{
		return {Graph, Expression, Index};
	}

	FGraphValue FGraphValue::X() const
	{
		return Graph->Mask(*this, true, false);
	}

	FGraphValue FGraphValue::Y() const
	{
		return Graph->Mask(*this, false, true);
	}

	FGraphValue FGraphValue::Z() const
	{
		return Graph->Mask(*this, false, false, true);
	}

	FGraphValue FGraphValue::XY() const
	{
		return Graph->Mask(*this, true, true);
	}

	FGraphValue operator+(const FGraphValue& A, const FGraphValue& B)
	{
		return A.Graph->Binary<UMaterialExpressionAdd>(A, B);
	}

	FGraphValue operator-(const FGraphValue& A, const FGraphValue& B)
	{
		return A.Graph->Binary<UMaterialExpressionSubtract>(A, B);
	}

	FGraphValue operator*(const FGraphValue& A, const FGraphValue& B)
	{
		return A.Graph->Binary<UMaterialExpressionMultiply>(A, B);
	}

	FGraphValue operator/(const FGraphValue& A, const FGraphValue& B)
	{
		return A.Graph->Binary<UMaterialExpressionDivide>(A, B);
	}

	FGraphValue operator+(const FGraphValue& A, const double B)
	{
		return A + ConstantOf(A, B);
	}

	FGraphValue operator-(const FGraphValue& A, const double B)
	{
		return A - ConstantOf(A, B);
	}

	FGraphValue operator*(const FGraphValue& A, const double B)
	{
		return A * ConstantOf(A, B);
	}

	FGraphValue operator/(const FGraphValue& A, const double B)
	{
		return A / ConstantOf(A, B);
	}

	FGraphValue operator+(const double A, const FGraphValue& B)
	{
		return ConstantOf(B, A) + B;
	}

	FGraphValue operator-(const double A, const FGraphValue& B)
	{
		return ConstantOf(B, A) - B;
	}

	FGraphValue operator*(const double A, const FGraphValue& B)
	{
		return ConstantOf(B, A) * B;
	}

	FGraphValue operator/(const double A, const FGraphValue& B)
	{
		return ConstantOf(B, A) / B;
	}

	FGraphValue operator-(const FGraphValue& A)
	{
		return A * -1.0;
	}

	FMaterialGraph::FMaterialGraph(UMaterial& Material, UMaterialParameterCollection& ShowCollection) : Material(Material), ShowCollection(ShowCollection)
	{
	}

	UMaterial& FMaterialGraph::GetMaterial() const
	{
		return Material;
	}

	template <typename TExpression> TExpression& FMaterialGraph::Create()
	{
		return *CastChecked<TExpression>(UMaterialEditingLibrary::CreateMaterialExpression(&Material, TExpression::StaticClass()));
	}

	FGraphValue FMaterialGraph::Of(UMaterialExpression& Expression, const int32 Output)
	{
		return {this, &Expression, Output};
	}

	template <typename TExpression> FGraphValue FMaterialGraph::Binary(const FGraphValue& A, const FGraphValue& B)
	{
		TExpression& Expression = Create<TExpression>();
		Feed(Expression.A, A);
		Feed(Expression.B, B);

		return Of(Expression);
	}

	FGraphValue FMaterialGraph::Constant(const double Value)
	{
		UMaterialExpressionConstant& Expression = Create<UMaterialExpressionConstant>();
		Expression.R = static_cast<float>(Value);

		return Of(Expression);
	}

	FGraphValue FMaterialGraph::Constant(const FVector2D& Value)
	{
		UMaterialExpressionConstant2Vector& Expression = Create<UMaterialExpressionConstant2Vector>();
		Expression.R = static_cast<float>(Value.X);
		Expression.G = static_cast<float>(Value.Y);

		return Of(Expression);
	}

	FGraphValue FMaterialGraph::Constant(const FLinearColor& Value)
	{
		UMaterialExpressionConstant3Vector& Expression = Create<UMaterialExpressionConstant3Vector>();
		Expression.Constant = Value;

		return Of(Expression);
	}

	FGraphValue FMaterialGraph::Scalar(const FName Name, const float DefaultValue)
	{
		UMaterialExpressionScalarParameter& Expression = Create<UMaterialExpressionScalarParameter>();
		Expression.ParameterName = Name;
		Expression.DefaultValue = DefaultValue;

		return Of(Expression);
	}

	FGraphValue FMaterialGraph::Colour(const FName Name, const FLinearColor& DefaultValue)
	{
		UMaterialExpressionVectorParameter& Expression = Create<UMaterialExpressionVectorParameter>();
		Expression.ParameterName = Name;
		Expression.DefaultValue = DefaultValue;

		return Mask(Of(Expression), true, true, true);
	}

	FGraphValue FMaterialGraph::Texture(const FName Name, UTexture& Texture, const EMaterialSamplerType SamplerType, const FGraphValue& Coordinates)
	{
		UMaterialExpressionTextureSampleParameter2D& Expression = Create<UMaterialExpressionTextureSampleParameter2D>();
		Expression.ParameterName = Name;
		Expression.Texture = &Texture;
		Expression.SamplerType = SamplerType;
		Feed(Expression.Coordinates, Coordinates);

		return Of(Expression, TextureChannel::Rgb);
	}

	FGraphValue FMaterialGraph::Texture(const FName Name, UTexture& Texture, const EMaterialSamplerType SamplerType, const FGraphValue& Coordinates, const FTextureDerivatives& Derivatives)
	{
		const FGraphValue Sample = this->Texture(Name, Texture, SamplerType, Coordinates);
		UMaterialExpressionTextureSampleParameter2D& Expression = *CastChecked<UMaterialExpressionTextureSampleParameter2D>(Sample.Expression);
		Expression.MipValueMode = TMVM_Derivative;
		Feed(Expression.CoordinatesDX, Derivatives.AlongX);
		Feed(Expression.CoordinatesDY, Derivatives.AlongY);

		return Sample;
	}

	FGraphValue FMaterialGraph::TextureObject(UTexture& Texture)
	{
		UMaterialExpressionTextureObject& Expression = Create<UMaterialExpressionTextureObject>();
		Expression.Texture = &Texture;

		return Of(Expression);
	}

	FGraphValue FMaterialGraph::Switch(const FName Name, const bool bDefaultValue, const FGraphValue& WhenOn, const FGraphValue& WhenOff)
	{
		UMaterialExpressionStaticSwitchParameter& Expression = Create<UMaterialExpressionStaticSwitchParameter>();
		Expression.ParameterName = Name;
		Expression.DefaultValue = bDefaultValue;
		Feed(Expression.A, WhenOn);
		Feed(Expression.B, WhenOff);

		return Of(Expression);
	}

	FGraphValue FMaterialGraph::ShowField(const TCHAR* Field)
	{
		if (const FGraphValue* const Created = ShowFieldExpressions.Find(Field))
		{
			return *Created;
		}

		UMaterialExpressionCollectionParameter& Expression = Create<UMaterialExpressionCollectionParameter>();
		Expression.Collection = &ShowCollection;
		Expression.ParameterName = Field;
		Expression.ParameterId = ShowCollection.GetParameterId(Field);

		if (!Expression.ParameterId.IsValid())
		{
			Errors.Add(FString::Printf(TEXT("The show's parameter collection has no field %s."), Field));
		}

		return ShowFieldExpressions.Add(Field, Of(Expression));
	}

	FGraphValue FMaterialGraph::ShowScalar(const TCHAR* Field)
	{
		return ShowField(Field);
	}

	FGraphValue FMaterialGraph::ShowColour(const TCHAR* Field)
	{
		return Mask(ShowField(Field), true, true, true);
	}

	FGraphValue FMaterialGraph::TextureCoordinate(const int32 Channel)
	{
		UMaterialExpressionTextureCoordinate& Expression = Create<UMaterialExpressionTextureCoordinate>();
		Expression.CoordinateIndex = Channel;

		return Of(Expression);
	}

	FGraphValue FMaterialGraph::WorldPosition()
	{
		return Of(Create<UMaterialExpressionWorldPosition>());
	}

	FGraphValue FMaterialGraph::LocalPosition()
	{
		UMaterialExpressionLocalPosition& Expression = Create<UMaterialExpressionLocalPosition>();
		Expression.IncludedOffsets = EPositionIncludedOffsets::ExcludeOffsets;

		return Of(Expression);
	}

	FGraphValue FMaterialGraph::CameraVector()
	{
		return Of(Create<UMaterialExpressionCameraVectorWS>());
	}

	FGraphValue FMaterialGraph::VertexNormal()
	{
		return Of(Create<UMaterialExpressionVertexNormalWS>());
	}

	FGraphValue FMaterialGraph::PerInstanceCustomData(const int32 Index, const float Default)
	{
		UMaterialExpressionPerInstanceCustomData& Expression = Create<UMaterialExpressionPerInstanceCustomData>();
		Expression.DataIndex = Index;
		Expression.ConstDefaultValue = Default;

		return Of(Expression);
	}

	FGraphValue FMaterialGraph::CustomData(const int32 Index)
	{
		check(Index >= 0 && Index < FCustomPrimitiveData::NumCustomPrimitiveDataFloats);

		// The primitive's float reads through a scalar parameter bound to it, which stands in as the instance data's
		// default where a mesh draws no instances.
		UMaterialExpressionScalarParameter& Primitive = Create<UMaterialExpressionScalarParameter>();
		Primitive.ParameterName = *FString::Printf(TEXT("CustomData%d"), Index);
		Primitive.bUseCustomPrimitiveData = true;
		Primitive.PrimitiveDataIndex = static_cast<uint8>(Index);

		UMaterialExpressionPerInstanceCustomData& Instance = Create<UMaterialExpressionPerInstanceCustomData>();
		Instance.DataIndex = Index;
		Feed(Instance.DefaultValue, Of(Primitive));

		return Of(Instance);
	}

	FGraphValue FMaterialGraph::PerInstanceCustomData3(const int32 FirstIndex, const FLinearColor& Default)
	{
		UMaterialExpressionPerInstanceCustomData3Vector& Expression = Create<UMaterialExpressionPerInstanceCustomData3Vector>();
		Expression.DataIndex = FirstIndex;
		Expression.ConstDefaultValue = Default;

		return Of(Expression);
	}

	FGraphValue FMaterialGraph::WorldToTangent(const FGraphValue& Direction)
	{
		UMaterialExpressionTransform& Expression = Create<UMaterialExpressionTransform>();
		Expression.TransformSourceType = TRANSFORMSOURCE_World;
		Expression.TransformType = TRANSFORM_Tangent;
		Feed(Expression.Input, Direction);

		return Of(Expression);
	}

	FGraphValue FMaterialGraph::InstanceToWorld(const FGraphValue& Vector)
	{
		UMaterialExpressionTransform& Expression = Create<UMaterialExpressionTransform>();
		Expression.TransformSourceType = TRANSFORMSOURCE_Instance;
		Expression.TransformType = TRANSFORM_World;
		Feed(Expression.Input, Vector);

		return Of(Expression);
	}

	FGraphValue FMaterialGraph::Min(const FGraphValue& A, const FGraphValue& B)
	{
		return Binary<UMaterialExpressionMin>(A, B);
	}

	FGraphValue FMaterialGraph::Max(const FGraphValue& A, const FGraphValue& B)
	{
		return Binary<UMaterialExpressionMax>(A, B);
	}

	FGraphValue FMaterialGraph::Lerp(const FGraphValue& A, const FGraphValue& B, const FGraphValue& Alpha)
	{
		UMaterialExpressionLinearInterpolate& Expression = Create<UMaterialExpressionLinearInterpolate>();
		Feed(Expression.A, A);
		Feed(Expression.B, B);
		Feed(Expression.Alpha, Alpha);

		return Of(Expression);
	}

	FGraphValue FMaterialGraph::Saturate(const FGraphValue& X)
	{
		UMaterialExpressionSaturate& Expression = Create<UMaterialExpressionSaturate>();
		Feed(Expression.Input, X);

		return Of(Expression);
	}

	FGraphValue FMaterialGraph::Abs(const FGraphValue& X)
	{
		UMaterialExpressionAbs& Expression = Create<UMaterialExpressionAbs>();
		Feed(Expression.Input, X);

		return Of(Expression);
	}

	FGraphValue FMaterialGraph::Floor(const FGraphValue& X)
	{
		UMaterialExpressionFloor& Expression = Create<UMaterialExpressionFloor>();
		Feed(Expression.Input, X);

		return Of(Expression);
	}

	FGraphValue FMaterialGraph::Frac(const FGraphValue& X)
	{
		UMaterialExpressionFrac& Expression = Create<UMaterialExpressionFrac>();
		Feed(Expression.Input, X);

		return Of(Expression);
	}

	FGraphValue FMaterialGraph::Power(const FGraphValue& X, const double Exponent)
	{
		UMaterialExpressionPower& Expression = Create<UMaterialExpressionPower>();
		Feed(Expression.Base, X);
		Expression.ConstExponent = static_cast<float>(Exponent);

		return Of(Expression);
	}

	FGraphValue FMaterialGraph::Dot(const FGraphValue& A, const FGraphValue& B)
	{
		return Binary<UMaterialExpressionDotProduct>(A, B);
	}

	FGraphValue FMaterialGraph::Length(const FGraphValue& X)
	{
		UMaterialExpressionLength& Expression = Create<UMaterialExpressionLength>();
		Feed(Expression.Input, X);

		return Of(Expression);
	}

	FGraphValue FMaterialGraph::SmoothStep(const double Low, const double High, const FGraphValue& X)
	{
		UMaterialExpressionSmoothStep& Expression = Create<UMaterialExpressionSmoothStep>();
		Expression.ConstMin = static_cast<float>(Low);
		Expression.ConstMax = static_cast<float>(High);
		Feed(Expression.Value, X);

		return Of(Expression);
	}

	FGraphValue FMaterialGraph::Mask(const FGraphValue& X, const bool bKeepsRed, const bool bKeepsGreen, const bool bKeepsBlue, const bool bKeepsAlpha)
	{
		UMaterialExpressionComponentMask& Expression = Create<UMaterialExpressionComponentMask>();
		Feed(Expression.Input, X);
		Expression.R = bKeepsRed;
		Expression.G = bKeepsGreen;
		Expression.B = bKeepsBlue;
		Expression.A = bKeepsAlpha;

		return Of(Expression);
	}

	FGraphValue FMaterialGraph::Append(const FGraphValue& A, const FGraphValue& B)
	{
		return Binary<UMaterialExpressionAppendVector>(A, B);
	}

	FGraphValue FMaterialGraph::Ddx(const FGraphValue& X)
	{
		UMaterialExpressionDDX& Expression = Create<UMaterialExpressionDDX>();
		Feed(Expression.Value, X);

		return Of(Expression);
	}

	FGraphValue FMaterialGraph::Ddy(const FGraphValue& X)
	{
		UMaterialExpressionDDY& Expression = Create<UMaterialExpressionDDY>();
		Feed(Expression.Value, X);

		return Of(Expression);
	}

	FGraphValue FMaterialGraph::Custom(const FString& Description, const ECustomMaterialOutputType OutputType, const FString& Body, const TConstArrayView<TPair<FName, FGraphValue>> Inputs, const TConstArrayView<FString> Include)
	{
		UMaterialExpressionCustom& Expression = Create<UMaterialExpressionCustom>();
		Expression.Description = Description;
		Expression.OutputType = OutputType;
		Expression.IncludeFilePaths = IncludePaths(Include);
		Expression.Code = ShowPrologue() + Body;
		Expression.Inputs.Reset();

		for (const TPair<FString, int32>& Define : ShowParameters::ShaderDefines())
		{
			Expression.AdditionalDefines.Add({Define.Key, FString::FromInt(Define.Value)});
		}

		for (const TPair<FName, FGraphValue>& Input : Inputs)
		{
			FCustomInput& CustomInput = Expression.Inputs.AddDefaulted_GetRef();
			CustomInput.InputName = Input.Key;
			Feed(CustomInput.Input, Input.Value);
		}

		for (const TCHAR* const Field : ShowFields())
		{
			FCustomInput& CustomInput = Expression.Inputs.AddDefaulted_GetRef();
			CustomInput.InputName = ShowInputName(Field);
			Feed(CustomInput.Input, ShowField(Field));
		}

		return Of(Expression);
	}

	void FMaterialGraph::Connect(const EMaterialProperty Property, const FGraphValue& Value)
	{
		const FString OutputName = Value.Expression->GetOutputs().IsValidIndex(Value.Output) ? Value.Expression->GetOutputs()[Value.Output].OutputName.ToString() : FString();

		if (!UMaterialEditingLibrary::ConnectMaterialProperty(Value.Expression, OutputName, Property))
		{
			Errors.Add(FString::Printf(TEXT("The material %s cannot feed its %s from %s."), *Material.GetName(), *FMaterialAttributeDefinitionMap::GetAttributeName(Property), *Value.Expression->GetName()));
		}
	}

	void FMaterialGraph::ConnectClearCoatBottomNormal(const FGraphValue& Value)
	{
		Feed(Create<UMaterialExpressionClearCoatNormalCustomOutput>().Input, Value);
	}

	const TArray<FString>& FMaterialGraph::GetErrors() const
	{
		return Errors;
	}
}
