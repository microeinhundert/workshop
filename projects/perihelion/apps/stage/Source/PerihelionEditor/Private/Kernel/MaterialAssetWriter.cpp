#include "Kernel/MaterialAssetWriter.h"

#include "MaterialEditingLibrary.h"
#include "Materials/Material.h"
#include "Materials/MaterialAttributeDefinitionMap.h"
#include "Materials/MaterialExpressionCameraPositionWS.h"
#include "Materials/MaterialExpressionCollectionParameter.h"
#include "Materials/MaterialExpressionCustom.h"
#include "Materials/MaterialExpressionPerInstanceCustomData.h"
#include "Materials/MaterialExpressionPreSkinnedPosition.h"
#include "Materials/MaterialExpressionScalarParameter.h"
#include "Materials/MaterialExpressionTextureCoordinate.h"
#include "Materials/MaterialExpressionTextureObject.h"
#include "Materials/MaterialExpressionVectorParameter.h"
#include "Materials/MaterialExpressionVertexNormalWS.h"
#include "Materials/MaterialExpressionWorldPosition.h"
#include "Materials/MaterialInstanceConstant.h"
#include "Materials/MaterialParameterCollection.h"

#include "Kernel/GeneratorContext.h"
#include "ShaderDirectory.h"
#include "ShowParameters.h"
#include "StageAssets.h"

namespace Perihelion
{
	namespace
	{
		/** The stage's HLSL every custom expression includes. */
		const TCHAR* const SharedIncludes[] = {TEXT("PerihelionCommon.ush"), TEXT("StageSpace.ush"), TEXT("ShowState.ush")};

		/** Creates an expression of a class inside a material. */
		template <typename TExpression> TExpression& CreateExpression(UMaterial& Material)
		{
			return *CastChecked<TExpression>(UMaterialEditingLibrary::CreateMaterialExpression(&Material, TExpression::StaticClass()));
		}

		/** The name an input of the show has in the HLSL: `Show` and the field, `ShowBeat`. */
		FName ShowInputName(const TCHAR* Field)
		{
			return FName(FString::Printf(TEXT("Show%s"), Field));
		}

		/** The inputs that feed the show's fields from the parameter collection, scalars first, in `ShowParameters`' order. */
		TArray<FMaterialInput> ShowInputs(UMaterialParameterCollection& Collection)
		{
			TArray<FMaterialInput> Inputs;

			for (const TCHAR* const Field : ShowParameters::Scalars)
			{
				Inputs.Add({ShowInputName(Field), [&Collection, Field](UMaterial& Material) {
					UMaterialExpressionCollectionParameter& Parameter = CreateExpression<UMaterialExpressionCollectionParameter>(Material);
					Parameter.Collection = &Collection;
					Parameter.ParameterName = Field;
					Parameter.ParameterId = Collection.GetParameterId(Field);

					return &Parameter;
				}});
			}

			for (const TCHAR* const Field : ShowParameters::Vectors)
			{
				Inputs.Add({ShowInputName(Field), [&Collection, Field](UMaterial& Material) {
					UMaterialExpressionCollectionParameter& Parameter = CreateExpression<UMaterialExpressionCollectionParameter>(Material);
					Parameter.Collection = &Collection;
					Parameter.ParameterName = Field;
					Parameter.ParameterId = Collection.GetParameterId(Field);

					return &Parameter;
				}});
			}

			return Inputs;
		}

		/** The HLSL that opens every custom expression: the show's fields gathered into `Show`. */
		FString ShowPrologue()
		{
			TArray<FString> Arguments;

			for (const TCHAR* const Field : ShowParameters::Scalars)
			{
				Arguments.Add(ShowInputName(Field).ToString());
			}
			for (const TCHAR* const Field : ShowParameters::Vectors)
			{
				Arguments.Add(ShowInputName(Field).ToString());
			}

			return FString::Printf(TEXT("FPerihelionShow Show = PerihelionMakeShow(%s);\n"), *FString::Join(Arguments, TEXT(", ")));
		}

		/** The custom expression output type of a material property. */
		TOptional<ECustomMaterialOutputType> OutputType(const EMaterialProperty Property)
		{
			switch (FMaterialAttributeDefinitionMap::GetValueType(Property))
			{
				case MCT_Float1:
				case MCT_Float:
					return CMOT_Float1;
				case MCT_Float2:
					return CMOT_Float2;
				case MCT_Float3:
					return CMOT_Float3;
				case MCT_Float4:
					return CMOT_Float4;
				default:
					return {};
			}
		}
	}

	namespace MaterialInputs
	{
		FMaterialInput TextureCoordinate(const FName Name, const int32 Channel)
		{
			return {Name, [Channel](UMaterial& Material) {
				UMaterialExpressionTextureCoordinate& Expression = CreateExpression<UMaterialExpressionTextureCoordinate>(Material);
				Expression.CoordinateIndex = Channel;

				return &Expression;
			}};
		}

		FMaterialInput PerInstanceCustomData(const FName Name, const int32 Index)
		{
			return {Name, [Index](UMaterial& Material) {
				UMaterialExpressionPerInstanceCustomData& Expression = CreateExpression<UMaterialExpressionPerInstanceCustomData>(Material);
				Expression.DataIndex = Index;

				return &Expression;
			}};
		}

		FMaterialInput PerInstanceCustomData3(const FName Name, const int32 FirstIndex)
		{
			return {Name, [FirstIndex](UMaterial& Material) {
				UMaterialExpressionPerInstanceCustomData3Vector& Expression = CreateExpression<UMaterialExpressionPerInstanceCustomData3Vector>(Material);
				Expression.DataIndex = FirstIndex;

				return &Expression;
			}};
		}

		FMaterialInput CustomPrimitiveData(const FName Name, const int32 Index)
		{
			return {Name, [Name, Index](UMaterial& Material) {
				UMaterialExpressionScalarParameter& Expression = CreateExpression<UMaterialExpressionScalarParameter>(Material);
				Expression.ParameterName = Name;
				Expression.bUseCustomPrimitiveData = true;
				Expression.PrimitiveDataIndex = static_cast<uint8>(Index);

				return &Expression;
			}};
		}

		FMaterialInput WorldPosition(const FName Name, const EWorldPositionIncludedOffsets Offsets)
		{
			return {Name, [Offsets](UMaterial& Material) {
				UMaterialExpressionWorldPosition& Expression = CreateExpression<UMaterialExpressionWorldPosition>(Material);
				Expression.WorldPositionShaderOffset = Offsets;

				return &Expression;
			}};
		}

		FMaterialInput CameraPosition(const FName Name)
		{
			return {Name, [](UMaterial& Material) {
				return &CreateExpression<UMaterialExpressionCameraPositionWS>(Material);
			}};
		}

		FMaterialInput VertexNormal(const FName Name)
		{
			return {Name, [](UMaterial& Material) {
				return &CreateExpression<UMaterialExpressionVertexNormalWS>(Material);
			}};
		}

		FMaterialInput PreSkinnedPosition(const FName Name)
		{
			return {Name, [](UMaterial& Material) {
				return &CreateExpression<UMaterialExpressionPreSkinnedPosition>(Material);
			}};
		}

		FMaterialInput ScalarParameter(const FName Name, const float DefaultValue)
		{
			return {Name, [Name, DefaultValue](UMaterial& Material) {
				UMaterialExpressionScalarParameter& Expression = CreateExpression<UMaterialExpressionScalarParameter>(Material);
				Expression.ParameterName = Name;
				Expression.DefaultValue = DefaultValue;

				return &Expression;
			}};
		}

		FMaterialInput VectorParameter(const FName Name, const FLinearColor& DefaultValue)
		{
			return {Name, [Name, DefaultValue](UMaterial& Material) {
				UMaterialExpressionVectorParameter& Expression = CreateExpression<UMaterialExpressionVectorParameter>(Material);
				Expression.ParameterName = Name;
				Expression.DefaultValue = DefaultValue;

				return &Expression;
			}};
		}

		FMaterialInput TextureObject(const FName Name, UTexture& Texture)
		{
			return {Name, [&Texture](UMaterial& Material) {
				UMaterialExpressionTextureObject& Expression = CreateExpression<UMaterialExpressionTextureObject>(Material);
				Expression.Texture = &Texture;

				return &Expression;
			}};
		}
	}

	namespace MaterialAssetWriter
	{
		TValueOrError<UMaterial*, FString> WriteMaterial(FGeneratorContext& Context, const FStringView Name, const FMaterialSpec& Spec)
		{
			UMaterialParameterCollection* const Collection = Context.FindShowCollection();

			if (!Collection)
			{
				return MakeError(FString::Printf(TEXT("The material %.*s reads the show's parameter collection, which the run has not written."), Name.Len(), Name.GetData()));
			}

			const FString PackageName = StageAssets::MaterialPath(Name);
			UMaterial& Material = Context.NewAsset<UMaterial>(PackageName);

			Material.MaterialDomain = Spec.Domain;
			Material.BlendMode = Spec.Blend;
			Material.SetShadingModel(Spec.ShadingModel);
			Material.TwoSided = Spec.bIsTwoSided;

			// Every output reads every input: each input's expression is created once and wired into each custom expression.
			TArray<FMaterialInput> Inputs = Spec.Inputs;
			Inputs.Append(ShowInputs(*Collection));

			TArray<TPair<FName, UMaterialExpression*>> InputExpressions;

			for (const FMaterialInput& Input : Inputs)
			{
				InputExpressions.Emplace(Input.Name, Input.Create(Material));
			}

			TArray<FString> Includes;

			for (const TCHAR* const Include : SharedIncludes)
			{
				Includes.Add(FString::Printf(TEXT("%s/%s"), ShaderDirectory, Include));
			}
			for (const FString& Include : Spec.Include)
			{
				Includes.Add(FString::Printf(TEXT("%s/%s"), ShaderDirectory, *Include));
			}

			const FString Prologue = ShowPrologue();

			for (const FMaterialOutput& Output : Spec.Outputs)
			{
				const TOptional<ECustomMaterialOutputType> Type = OutputType(Output.Property);

				if (!Type)
				{
					return MakeError(FString::Printf(TEXT("The material %s computes a property that no custom expression can feed."), *PackageName));
				}

				UMaterialExpressionCustom& Custom = CreateExpression<UMaterialExpressionCustom>(Material);
				Custom.Description = FString::Printf(TEXT("%s_%d"), *FString(Name), static_cast<int32>(Output.Property));
				Custom.OutputType = *Type;
				Custom.IncludeFilePaths = Includes;
				Custom.Code = Prologue + Output.Code;
				Custom.Inputs.Reset();

				for (const TPair<FName, UMaterialExpression*>& Input : InputExpressions)
				{
					FCustomInput& CustomInput = Custom.Inputs.AddDefaulted_GetRef();
					CustomInput.InputName = Input.Key;
					CustomInput.Input.Connect(0, Input.Value);
				}

				if (!UMaterialEditingLibrary::ConnectMaterialProperty(&Custom, TEXT(""), Output.Property))
				{
					return MakeError(FString::Printf(TEXT("The material %s cannot feed property %d from a custom expression."), *PackageName, static_cast<int32>(Output.Property)));
				}
			}

			for (const EMaterialUsage Usage : Spec.Usages)
			{
				bool bNeedsRecompile = false;
				UMaterialEditingLibrary::SetMaterialUsage(&Material, Usage, bNeedsRecompile);
			}

			if (Spec.Configure)
			{
				Spec.Configure(Material);
			}

			// The engine draws every expression's identity at random; a key per expression keeps two runs' bytes and shader keys the same.
			const TConstArrayView<TObjectPtr<UMaterialExpression>> Expressions = Material.GetExpressions();

			for (int32 Index = 0; Index < Expressions.Num(); ++Index)
			{
				UMaterialExpression& Expression = *Expressions[Index];
				Expression.MaterialExpressionGuid = FGeneratorContext::StableGuid(FString::Printf(TEXT("%s/Expression/%d"), *PackageName, Index));

				if (Expression.bIsParameterExpression)
				{
					Expression.GetParameterExpressionId() = FGeneratorContext::StableGuid(FString::Printf(TEXT("%s/Parameter/%d"), *PackageName, Index));
				}
			}

			UMaterialEditingLibrary::LayoutMaterialExpressions(&Material);
			UMaterialEditingLibrary::RecompileMaterial(&Material);

			// Recompiling drew a new state at random: the material's key is set after it and the shaders compiled again under it.
			Material.StateId = FGeneratorContext::StableGuid(PackageName);
			Material.ForceRecompileForRendering();

			return MakeValue(&Material);
		}

		TValueOrError<UMaterialInstanceConstant*, FString> WriteMaterialInstance(FGeneratorContext& Context, const FStringView Name, const FStringView Parent, const FMaterialInstanceSpec& Spec)
		{
			UMaterialInterface* const ParentMaterial = Context.FindMaterial(Parent);

			if (!ParentMaterial)
			{
				return MakeError(FString::Printf(TEXT("The material instance %.*s needs its parent %.*s, which the run cannot find."), Name.Len(), Name.GetData(), Parent.Len(), Parent.GetData()));
			}

			UMaterialInstanceConstant& Instance = Context.NewAsset<UMaterialInstanceConstant>(StageAssets::MaterialPath(Name));
			Instance.SetParentEditorOnly(ParentMaterial);

			for (const TPair<FName, float>& Scalar : Spec.Scalars)
			{
				Instance.SetScalarParameterValueEditorOnly(FMaterialParameterInfo(Scalar.Key), Scalar.Value);
			}

			for (const TPair<FName, FLinearColor>& Vector : Spec.Vectors)
			{
				Instance.SetVectorParameterValueEditorOnly(FMaterialParameterInfo(Vector.Key), Vector.Value);
			}

			Instance.PostEditChange();

			return MakeValue(&Instance);
		}
	}
}
