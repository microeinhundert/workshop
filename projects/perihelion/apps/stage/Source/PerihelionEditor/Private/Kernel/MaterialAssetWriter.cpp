#include "Kernel/MaterialAssetWriter.h"

#include "Engine/Texture.h"
#include "MaterialEditingLibrary.h"
#include "Materials/Material.h"
#include "Materials/MaterialAttributeDefinitionMap.h"
#include "Materials/MaterialExpressionAdd.h"
#include "Materials/MaterialExpressionAppendVector.h"
#include "Materials/MaterialExpressionCameraPositionWS.h"
#include "Materials/MaterialExpressionCollectionParameter.h"
#include "Materials/MaterialExpressionComponentMask.h"
#include "Materials/MaterialExpressionConstant.h"
#include "Materials/MaterialExpressionConstant2Vector.h"
#include "Materials/MaterialExpressionConstant3Vector.h"
#include "Materials/MaterialExpressionCustom.h"
#include "Materials/MaterialExpressionDDX.h"
#include "Materials/MaterialExpressionDDY.h"
#include "Materials/MaterialExpressionDivide.h"
#include "Materials/MaterialExpressionLinearInterpolate.h"
#include "Materials/MaterialExpressionMultiply.h"
#include "Materials/MaterialExpressionOneMinus.h"
#include "Materials/MaterialExpressionPerInstanceCustomData.h"
#include "Materials/MaterialExpressionPreSkinnedPosition.h"
#include "Materials/MaterialExpressionSaturate.h"
#include "Materials/MaterialExpressionScalarParameter.h"
#include "Materials/MaterialExpressionStaticSwitchParameter.h"
#include "Materials/MaterialExpressionSubtract.h"
#include "Materials/MaterialExpressionTextureCoordinate.h"
#include "Materials/MaterialExpressionTextureObject.h"
#include "Materials/MaterialExpressionTextureSampleParameter2D.h"
#include "Materials/MaterialExpressionTransform.h"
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

		/** Every field of the show, scalars first, in `ShowParameters`' order. */
		TArray<const TCHAR*> ShowFields()
		{
			TArray<const TCHAR*> Fields(ShowParameters::Scalars, UE_ARRAY_COUNT(ShowParameters::Scalars));
			Fields.Append(ShowParameters::Vectors, UE_ARRAY_COUNT(ShowParameters::Vectors));

			return Fields;
		}

		/** The HLSL that opens every custom expression: the show's fields gathered into `Show`. */
		FString ShowPrologue()
		{
			return FString::Printf(TEXT("FPerihelionShow Show = PerihelionMakeShow(%s);\n"), *FString::JoinBy(ShowFields(), TEXT(", "), [](const TCHAR* Field) {
				return ShowInputName(Field).ToString();
			}));
		}

		/** The include paths of a custom expression: the shared files, then its own. */
		TArray<FString> IncludePaths(const TArray<FString>& Include)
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

		/** Connects an input of an expression to a value. */
		void Feed(FExpressionInput& Input, const FMaterialValue Value)
		{
			Input.Connect(Value.Output, Value.Expression);
		}

		/** Creates the material asset with its settings, ready for its expressions. */
		UMaterial& NewMaterial(FGeneratorContext& Context, const FString& PackageName, const FMaterialSettings& Settings)
		{
			UMaterial& Material = Context.NewAsset<UMaterial>(PackageName);

			Material.MaterialDomain = Settings.Domain;
			Material.BlendMode = Settings.Blend;
			Material.SetShadingModel(Settings.ShadingModel);
			Material.TwoSided = Settings.bIsTwoSided;
			Material.bTangentSpaceNormal = Settings.bHasTangentSpaceNormal;

			return Material;
		}

		/** Sets the usages, gives every expression a stable identity and compiles: the engine draws identities at random, and a key per expression keeps two runs' bytes and shaders the same. */
		void Finish(UMaterial& Material, const FString& PackageName, const TArray<EMaterialUsage>& Usages)
		{
			for (const EMaterialUsage Usage : Usages)
			{
				bool bNeedsRecompile = false;
				UMaterialEditingLibrary::SetMaterialUsage(&Material, Usage, bNeedsRecompile);
			}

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

	FMaterialGraph::FMaterialGraph(UMaterial& Material, UMaterialParameterCollection& ShowCollection) : Material(Material), ShowCollection(ShowCollection)
	{
	}

	UMaterial& FMaterialGraph::GetMaterial() const
	{
		return Material;
	}

	template <typename TExpression> TExpression& FMaterialGraph::Create()
	{
		return CreateExpression<TExpression>(Material);
	}

	FMaterialValue FMaterialGraph::Constant(const float Value)
	{
		UMaterialExpressionConstant& Expression = Create<UMaterialExpressionConstant>();
		Expression.R = Value;

		return {&Expression};
	}

	FMaterialValue FMaterialGraph::Constant(const FLinearColor& Value)
	{
		UMaterialExpressionConstant3Vector& Expression = Create<UMaterialExpressionConstant3Vector>();
		Expression.Constant = Value;

		return {&Expression};
	}

	FMaterialValue FMaterialGraph::Constant(const FVector2D& Value)
	{
		UMaterialExpressionConstant2Vector& Expression = Create<UMaterialExpressionConstant2Vector>();
		Expression.R = static_cast<float>(Value.X);
		Expression.G = static_cast<float>(Value.Y);

		return {&Expression};
	}

	FMaterialValue FMaterialGraph::Scalar(const FName Name, const float DefaultValue)
	{
		UMaterialExpressionScalarParameter& Expression = Create<UMaterialExpressionScalarParameter>();
		Expression.ParameterName = Name;
		Expression.DefaultValue = DefaultValue;

		return {&Expression};
	}

	FMaterialValue FMaterialGraph::Colour(const FName Name, const FLinearColor& DefaultValue)
	{
		UMaterialExpressionVectorParameter& Expression = Create<UMaterialExpressionVectorParameter>();
		Expression.ParameterName = Name;
		Expression.DefaultValue = DefaultValue;

		return Mask({&Expression}, true, true, true);
	}

	FMaterialValue FMaterialGraph::Texture(const FName Name, UTexture& Texture, const EMaterialSamplerType SamplerType, const FMaterialValue Coordinates)
	{
		UMaterialExpressionTextureSampleParameter2D& Expression = Create<UMaterialExpressionTextureSampleParameter2D>();
		Expression.ParameterName = Name;
		Expression.Texture = &Texture;
		Expression.SamplerType = SamplerType;
		Feed(Expression.Coordinates, Coordinates);

		return {&Expression, TextureChannel::Rgb};
	}

	FMaterialValue FMaterialGraph::TextureObject(UTexture& Texture)
	{
		UMaterialExpressionTextureObject& Expression = Create<UMaterialExpressionTextureObject>();
		Expression.Texture = &Texture;

		return {&Expression};
	}

	FMaterialValue FMaterialGraph::Channel(const FMaterialValue Sample, const int32 Output)
	{
		return {Sample.Expression, Output};
	}

	FMaterialValue FMaterialGraph::WorldToTangent(const FMaterialValue Direction)
	{
		UMaterialExpressionTransform& Expression = Create<UMaterialExpressionTransform>();
		Expression.TransformSourceType = TRANSFORMSOURCE_World;
		Expression.TransformType = TRANSFORM_Tangent;
		Feed(Expression.Input, Direction);

		return {&Expression};
	}

	FMaterialValue FMaterialGraph::Switch(const FName Name, const bool bDefaultValue, const FMaterialValue WhenOn, const FMaterialValue WhenOff)
	{
		UMaterialExpressionStaticSwitchParameter& Expression = Create<UMaterialExpressionStaticSwitchParameter>();
		Expression.ParameterName = Name;
		Expression.DefaultValue = bDefaultValue;
		Feed(Expression.A, WhenOn);
		Feed(Expression.B, WhenOff);

		return {&Expression};
	}

	FMaterialValue FMaterialGraph::ShowField(const TCHAR* Field)
	{
		if (const FMaterialValue* const Created = ShowFieldExpressions.Find(Field))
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

		return ShowFieldExpressions.Add(Field, {&Expression});
	}

	FMaterialValue FMaterialGraph::ShowScalar(const TCHAR* Field)
	{
		return ShowField(Field);
	}

	FMaterialValue FMaterialGraph::ShowColour(const TCHAR* Field)
	{
		return Mask(ShowField(Field), true, true, true);
	}

	FMaterialValue FMaterialGraph::TextureCoordinate(const int32 Channel)
	{
		UMaterialExpressionTextureCoordinate& Expression = Create<UMaterialExpressionTextureCoordinate>();
		Expression.CoordinateIndex = Channel;

		return {&Expression};
	}

	FMaterialValue FMaterialGraph::WorldPosition()
	{
		return {&Create<UMaterialExpressionWorldPosition>()};
	}

	FMaterialValue FMaterialGraph::PerInstanceCustomData3(const int32 FirstIndex)
	{
		UMaterialExpressionPerInstanceCustomData3Vector& Expression = Create<UMaterialExpressionPerInstanceCustomData3Vector>();
		Expression.DataIndex = FirstIndex;
		Expression.ConstDefaultValue = FLinearColor::Black;

		return {&Expression};
	}

	FMaterialValue FMaterialGraph::Add(const FMaterialValue A, const FMaterialValue B)
	{
		UMaterialExpressionAdd& Expression = Create<UMaterialExpressionAdd>();
		Feed(Expression.A, A);
		Feed(Expression.B, B);

		return {&Expression};
	}

	FMaterialValue FMaterialGraph::Subtract(const FMaterialValue A, const FMaterialValue B)
	{
		UMaterialExpressionSubtract& Expression = Create<UMaterialExpressionSubtract>();
		Feed(Expression.A, A);
		Feed(Expression.B, B);

		return {&Expression};
	}

	FMaterialValue FMaterialGraph::Multiply(const FMaterialValue A, const FMaterialValue B)
	{
		UMaterialExpressionMultiply& Expression = Create<UMaterialExpressionMultiply>();
		Feed(Expression.A, A);
		Feed(Expression.B, B);

		return {&Expression};
	}

	FMaterialValue FMaterialGraph::Divide(const FMaterialValue A, const FMaterialValue B)
	{
		UMaterialExpressionDivide& Expression = Create<UMaterialExpressionDivide>();
		Feed(Expression.A, A);
		Feed(Expression.B, B);

		return {&Expression};
	}

	FMaterialValue FMaterialGraph::Lerp(const FMaterialValue A, const FMaterialValue B, const FMaterialValue Alpha)
	{
		UMaterialExpressionLinearInterpolate& Expression = Create<UMaterialExpressionLinearInterpolate>();
		Feed(Expression.A, A);
		Feed(Expression.B, B);
		Feed(Expression.Alpha, Alpha);

		return {&Expression};
	}

	FMaterialValue FMaterialGraph::Saturate(const FMaterialValue X)
	{
		UMaterialExpressionSaturate& Expression = Create<UMaterialExpressionSaturate>();
		Feed(Expression.Input, X);

		return {&Expression};
	}

	FMaterialValue FMaterialGraph::OneMinus(const FMaterialValue X)
	{
		UMaterialExpressionOneMinus& Expression = Create<UMaterialExpressionOneMinus>();
		Feed(Expression.Input, X);

		return {&Expression};
	}

	FMaterialValue FMaterialGraph::Mask(const FMaterialValue X, const bool bKeepsRed, const bool bKeepsGreen, const bool bKeepsBlue, const bool bKeepsAlpha)
	{
		UMaterialExpressionComponentMask& Expression = Create<UMaterialExpressionComponentMask>();
		Feed(Expression.Input, X);
		Expression.R = bKeepsRed;
		Expression.G = bKeepsGreen;
		Expression.B = bKeepsBlue;
		Expression.A = bKeepsAlpha;

		return {&Expression};
	}

	FMaterialValue FMaterialGraph::Append(const FMaterialValue A, const FMaterialValue B)
	{
		UMaterialExpressionAppendVector& Expression = Create<UMaterialExpressionAppendVector>();
		Feed(Expression.A, A);
		Feed(Expression.B, B);

		return {&Expression};
	}

	FMaterialValue FMaterialGraph::Ddx(const FMaterialValue X)
	{
		UMaterialExpressionDDX& Expression = Create<UMaterialExpressionDDX>();
		Feed(Expression.Value, X);

		return {&Expression};
	}

	FMaterialValue FMaterialGraph::Ddy(const FMaterialValue X)
	{
		UMaterialExpressionDDY& Expression = Create<UMaterialExpressionDDY>();
		Feed(Expression.Value, X);

		return {&Expression};
	}

	FMaterialValue FMaterialGraph::Custom(const FString& Description, const ECustomMaterialOutputType OutputType, const FString& Body, const TArray<TPair<FName, FMaterialValue>>& Inputs, const TArray<FString>& Include)
	{
		UMaterialExpressionCustom& Expression = Create<UMaterialExpressionCustom>();
		Expression.Description = Description;
		Expression.OutputType = OutputType;
		Expression.IncludeFilePaths = IncludePaths(Include);
		Expression.Code = ShowPrologue() + Body;
		Expression.Inputs.Reset();

		for (const TPair<FName, FMaterialValue>& Input : Inputs)
		{
			FCustomInput& CustomInput = Expression.Inputs.AddDefaulted_GetRef();
			CustomInput.InputName = Input.Key;
			Feed(CustomInput.Input, Input.Value);
		}

		for (const TCHAR* const Field : Perihelion::ShowFields())
		{
			FCustomInput& CustomInput = Expression.Inputs.AddDefaulted_GetRef();
			CustomInput.InputName = ShowInputName(Field);
			Feed(CustomInput.Input, ShowField(Field));
		}

		return {&Expression};
	}

	void FMaterialGraph::Connect(const EMaterialProperty Property, const FMaterialValue Value)
	{
		const FString OutputName = Value.Expression->GetOutputs().IsValidIndex(Value.Output) ? Value.Expression->GetOutputs()[Value.Output].OutputName.ToString() : FString();

		if (!UMaterialEditingLibrary::ConnectMaterialProperty(Value.Expression, OutputName, Property))
		{
			Errors.Add(FString::Printf(TEXT("The material %s cannot feed property %d from %s."), *Material.GetName(), static_cast<int32>(Property), *Value.Expression->GetName()));
		}
	}

	const TArray<FString>& FMaterialGraph::GetErrors() const
	{
		return Errors;
	}

	namespace MaterialAssetWriter
	{
		TValueOrError<UMaterial*, FString> WriteGraphMaterial(FGeneratorContext& Context, const FStringView Name, const FMaterialSettings& Settings, const FBuildGraph Build)
		{
			UMaterialParameterCollection* const Collection = Context.FindShowCollection();

			if (!Collection)
			{
				return MakeError(FString::Printf(TEXT("The material %.*s reads the show's parameter collection, which the run has not written."), Name.Len(), Name.GetData()));
			}

			const FString PackageName = StageAssets::MaterialPath(Name);
			UMaterial& Material = NewMaterial(Context, PackageName, Settings);
			FMaterialGraph Graph(Material, *Collection);
			const TValueOrError<void, FString> Built = Build(Graph);

			if (Built.HasError())
			{
				return MakeError(FString::Printf(TEXT("The material %s cannot be built: %s"), *PackageName, *Built.GetError()));
			}

			if (!Graph.GetErrors().IsEmpty())
			{
				return MakeError(FString::Join(Graph.GetErrors(), TEXT("\n")));
			}

			Finish(Material, PackageName, Settings.Usages);

			return MakeValue(&Material);
		}

		TValueOrError<UMaterial*, FString> WriteMaterial(FGeneratorContext& Context, const FStringView Name, const FMaterialSpec& Spec)
		{
			const FMaterialSettings Settings = {.Domain = Spec.Domain, .Blend = Spec.Blend, .ShadingModel = Spec.ShadingModel, .bIsTwoSided = Spec.bIsTwoSided, .Usages = Spec.Usages};

			return WriteGraphMaterial(Context, Name, Settings, [&Spec, Name](FMaterialGraph& Graph) -> TValueOrError<void, FString> {
				UMaterial& Material = Graph.GetMaterial();

				// Every output reads every input: each input's expression is created once and wired into each custom expression.
				TArray<TPair<FName, FMaterialValue>> Inputs;

				for (const FMaterialInput& Input : Spec.Inputs)
				{
					Inputs.Emplace(Input.Name, FMaterialValue{Input.Create(Material)});
				}

				for (const FMaterialOutput& Output : Spec.Outputs)
				{
					const TOptional<ECustomMaterialOutputType> Type = OutputType(Output.Property);

					if (!Type)
					{
						return MakeError(FString::Printf(TEXT("An output feeds property %d, which no custom expression can."), static_cast<int32>(Output.Property)));
					}

					Graph.Connect(Output.Property, Graph.Custom(FString::Printf(TEXT("%s_%d"), *FString(Name), static_cast<int32>(Output.Property)), *Type, Output.Code, Inputs, Spec.Include));
				}

				if (Spec.Configure)
				{
					Spec.Configure(Material);
				}

				return MakeValue();
			});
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

			for (const TPair<FName, FString>& Texture : Spec.Textures)
			{
				UTexture* const Found = Context.Find<UTexture>(StageAssets::TexturePath(Texture.Value));

				if (!Found)
				{
					return MakeError(FString::Printf(TEXT("The material instance %.*s needs the texture %s, which the run cannot find."), Name.Len(), Name.GetData(), *Texture.Value));
				}

				Instance.SetTextureParameterValueEditorOnly(FMaterialParameterInfo(Texture.Key), Found);
			}

			for (const TPair<FName, bool>& Switch : Spec.Switches)
			{
				Instance.SetStaticSwitchParameterValueEditorOnly(FMaterialParameterInfo(Switch.Key), Switch.Value);
			}

			if (Spec.ShadingModel)
			{
				Instance.BasePropertyOverrides.bOverride_ShadingModel = true;
				Instance.BasePropertyOverrides.ShadingModel = *Spec.ShadingModel;
			}

			if (!Spec.Switches.IsEmpty() || Spec.ShadingModel)
			{
				Instance.UpdateStaticPermutation();
			}

			Instance.PostEditChange();

			return MakeValue(&Instance);
		}
	}
}
