#include "Kernel/MaterialAssetWriter.h"

#include "Engine/Texture.h"
#include "MaterialEditingLibrary.h"
#include "MaterialShared.h"
#include "MaterialStatsCommon.h"
#include "Materials/Material.h"
#include "Materials/MaterialInstanceConstant.h"
#include "Materials/MaterialParameterCollection.h"
#include "RHIStrings.h"

#include "Kernel/GeneratorContext.h"
#include "StageAssets.h"

namespace Perihelion
{
	namespace
	{
		/**
		 * Sets how the engine lights a material. Where the graph says so pixel by pixel, the setter refuses the value
		 * that means it, so the property is written itself, as the editor's details panel does.
		 */
		void SetShadingModel(UMaterial& Material, const EMaterialShadingModel Model)
		{
			if (Model < MSM_NUM)
			{
				Material.SetShadingModel(Model);
				return;
			}

			const FByteProperty* const Property = FindFProperty<FByteProperty>(UMaterial::StaticClass(), TEXT("ShadingModel"));
			checkf(Property, TEXT("UMaterial has no ShadingModel."));
			Property->SetPropertyValue_InContainer(&Material, static_cast<uint8>(Model));
		}

		/**
		 * Creates the material asset with its settings, ready for its expressions.
		 */
		UMaterial& NewMaterial(FGeneratorContext& Context, const FString& PackageName, const FMaterialSettings& Settings)
		{
			UMaterial& Material = Context.NewAsset<UMaterial>(PackageName);

			Material.MaterialDomain = Settings.Domain;
			Material.BlendMode = Settings.Blend;
			SetShadingModel(Material, Settings.ShadingModel);
			Material.TranslucencyLightingMode = Settings.TranslucencyLighting;
			Material.TwoSided = Settings.bIsTwoSided;
			Material.bTangentSpaceNormal = Settings.bHasTangentSpaceNormal;

			// The usages are set as flags before the one compile: the editor's way of setting one compiles the material
			// again under a key drawn at random.
			for (const EMaterialUsage Usage : Settings.Usages)
			{
				Material.SetUsageByFlag(Usage, true);
			}

			return Material;
		}

		/**
		 * Gives every expression a stable identity and the material's state one its graph gives. The engine draws both
		 * at random, and finds a material's translation and shaders in the cache by its state: from the path and the
		 * graph (the material, its outputs' wiring and every expression), it keeps two runs' bytes the same, lets the
		 * second find its shaders in the cache, and changes with the graph, so an edited graph never draws with what an
		 * earlier one compiled to.
		 */
		void Finish(UMaterial& Material, const FString& PackageName)
		{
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
			Material.UpdateCachedExpressionData();

			TArray<const UObject*> Graph = {&Material, Material.GetEditorOnlyData()};

			for (const UMaterialExpression* const Expression : Expressions)
			{
				Graph.Add(Expression);
			}

			Material.StateId = FGeneratorContext::ContentGuid(FString::Printf(TEXT("%s/StateId"), *PackageName), Graph);
		}

		/**
		 * The identity of a parent's state that an instance's own derives from: a material's state, an instance's
		 * parameter state.
		 */
		FGuid ParentState(const UMaterialInterface& Parent)
		{
			const UMaterialInstanceConstant* const Instance = Cast<UMaterialInstanceConstant>(&Parent);

			return Instance ? Instance->ParameterStateId : Parent.GetMaterial()->StateId;
		}

		/**
		 * One kind of parameter an instance sets.
		 */
		struct FParameterKind
		{
			/**
			 * The kind, as the engine names it.
			 */
			EMaterialParameterType Type;

			/**
			 * What an error calls it.
			 */
			const TCHAR* Noun;

			/**
			 * The parameters of the kind that the instance's spec sets.
			 */
			TArray<FName> Names;
		};

		/**
		 * The first parameter the spec sets that the parent does not have, by kind and name.
		 */
		TOptional<FString> MissingParameter(const UMaterialInterface& Parent, const FMaterialInstanceSpec& Spec)
		{
			FParameterKind Kinds[] = {
				{EMaterialParameterType::Scalar, TEXT("scalar"), {}},
				{EMaterialParameterType::Vector, TEXT("vector"), {}},
				{EMaterialParameterType::Texture, TEXT("texture"), {}},
				{EMaterialParameterType::StaticSwitch, TEXT("switch"), {}},
			};
			Spec.Scalars.GetKeys(Kinds[0].Names);
			Spec.Vectors.GetKeys(Kinds[1].Names);
			Spec.Textures.GetKeys(Kinds[2].Names);
			Spec.Switches.GetKeys(Kinds[3].Names);

			for (const FParameterKind& Kind : Kinds)
			{
				TArray<FMaterialParameterInfo> Infos;
				TArray<FGuid> Ids;
				Parent.GetAllParameterInfoOfType(Kind.Type, Infos, Ids);

				for (const FName Name : Kind.Names)
				{
					if (!Infos.ContainsByPredicate([Name](const FMaterialParameterInfo& Info) {
						return Info.Name == Name;
					}))
					{
						return FString::Printf(TEXT("%s %s"), Kind.Noun, *Name.ToString());
					}
				}
			}

			return {};
		}

		/**
		 * The shaders of one material or static permutation for `ShaderPlatform`, compiling through the statistics
		 * resource, which needs no renderer and keeps its shader map off the render thread.
		 */
		struct FPlatformCompile
		{
			/**
			 * The material, or the instance whose permutation it is.
			 */
			UMaterialInterface* Material;

			/**
			 * The resource its shaders compile through, which `Release` lets go.
			 */
			FMaterialResourceStats* Resource;
		};

		/**
		 * Releases a statistics resource on the render thread, always: a compile started asynchronously leaves its
		 * shader map's id on the render thread's side of the resource, which only the render thread clears before the
		 * resource may be deleted.
		 */
		void Release(FMaterialResourceStats& Resource)
		{
			Resource.PrepareDestroy_GameThread();

			TArray<TRefCountPtr<FMaterial>> Released = {TRefCountPtr<FMaterial>(&Resource)};
			FMaterial::DeleteMaterialsOnRenderThread(Released);
		}

		/**
		 * Whether a material has shaders of its own: a material, or an instance whose switches or overrides make its
		 * own permutation.
		 */
		bool HasOwnShaders(const UMaterialInterface& Material)
		{
			const UMaterialInstance* const Instance = Cast<UMaterialInstance>(&Material);

			return !Instance || Instance->bHasStaticPermutationResource;
		}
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

			Finish(Material, PackageName);

			return MakeValue(&Material);
		}

		TValueOrError<UMaterialInstanceConstant*, FString> WriteMaterialInstance(FGeneratorContext& Context, const FStringView Name, const FStringView Parent, const FMaterialInstanceSpec& Spec)
		{
			UMaterialInterface* const ParentMaterial = Context.FindMaterial(Parent);

			if (!ParentMaterial)
			{
				return MakeError(FString::Printf(TEXT("The material instance %.*s needs its parent %.*s, which the run cannot find."), Name.Len(), Name.GetData(), Parent.Len(), Parent.GetData()));
			}

			if (const TOptional<FString> Missing = MissingParameter(*ParentMaterial, Spec))
			{
				return MakeError(FString::Printf(TEXT("The material instance %.*s sets the %s, which its parent %.*s does not have."), Name.Len(), Name.GetData(), **Missing, Parent.Len(), Parent.GetData()));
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

			// Updates the static permutation the switches and overrides ask for, without compiling it: `Compile` does,
			// for the stage's platform.
			Instance.PostEditChange();

			// The edit drew the instance's parameter state at random; the engine keys what is built from the instance
			// by it and its parents' states, so it follows the parent and the parameters.
			Instance.ParameterStateId = FGeneratorContext::ContentGuid(FString::Printf(TEXT("%s/ParameterStateId/%s"), *Instance.GetPathName(), *ParentState(*ParentMaterial).ToString()), {&Instance, Instance.GetEditorOnlyData()});

			return MakeValue(&Instance);
		}

		TValueOrError<void, FString> Compile(const TConstArrayView<UMaterialInterface*> Materials)
		{
			TArray<FPlatformCompile> Compiles;

			for (UMaterialInterface* const Material : Materials)
			{
				if (!HasOwnShaders(*Material))
				{
					continue;
				}

				FMaterialResourceStats* const Resource = new FMaterialResourceStats();
				Resource->SetMaterial(Material->GetMaterial(), Cast<UMaterialInstance>(Material), ShaderPlatform);
				Resource->CacheShaders(EMaterialShaderPrecompileMode::Default);
				Compiles.Add({Material, Resource});
			}

			TOptional<FString> Error;

			for (const FPlatformCompile& Compile : Compiles)
			{
				Compile.Resource->FinishCompilation();

				if (!Error && !Compile.Resource->GetCompileErrors().IsEmpty())
				{
					Error = FString::Printf(TEXT("The material %s does not compile for %s: %s"), *Compile.Material->GetPathName(), *LexToString(ShaderPlatform), *FString::Join(Compile.Resource->GetCompileErrors(), TEXT("\n")));
				}

				Release(*Compile.Resource);
			}

			if (Error)
			{
				return MakeError(MoveTemp(*Error));
			}

			return MakeValue();
		}
	}
}
