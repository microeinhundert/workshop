#include "Kernel/GeneratorContext.h"

#include "AssetCompilingManager.h"
#include "AssetRegistry/AssetRegistryModule.h"
#include "Components/InstancedStaticMeshComponent.h"
#include "Components/LightComponentBase.h"
#include "Engine/Level.h"
#include "Engine/StaticMesh.h"
#include "Engine/StaticMeshSourceData.h"
#include "Engine/Texture.h"
#include "Engine/World.h"
#include "GameFramework/Actor.h"
#include "HAL/FileManager.h"
#include "Logging/StructuredLog.h"
#include "MaterialShared.h"
#include "Materials/Material.h"
#include "Materials/MaterialInstance.h"
#include "Materials/MaterialInstanceConstant.h"
#include "Materials/MaterialInterface.h"
#include "Materials/MaterialParameterCollection.h"
#include "MeshDescription.h"
#include "Misc/DateTime.h"
#include "Misc/DefinePrivateMemberPtr.h"
#include "Misc/PackageName.h"
#include "Misc/Paths.h"
#include "Misc/ScopeExit.h"
#include "RHIGlobals.h"
#include "RenderingThread.h"
#include "Serialization/EditorBulkData.h"
#include "UObject/AssetRegistryTagsContext.h"
#include "UObject/Package.h"
#include "UObject/SavePackage.h"
#include "UObject/UObjectHash.h"

#include "PerihelionGenerateLog.h"
#include "StageAssets.h"

// The editor draws an asset's bulk data identifier at random when the bulk data first gets a payload (`FEditorBulkData::UpdatePayloadImpl`) and offers no way to set it: the identifier, the
// functions that keep the bulk data registry in step with it, and the bulk data of a texture's and a mesh's source are reached past their access, with the engine's own means for it.
UE_DEFINE_PRIVATE_MEMBER_PTR(FGuid, PerihelionBulkDataId, UE::Serialization::FEditorBulkData, BulkDataId);
UE_DEFINE_PRIVATE_MEMBER_PTR(void(), PerihelionUnregisterBulkData, UE::Serialization::FEditorBulkData, Unregister);
UE_DEFINE_PRIVATE_MEMBER_PTR(void(UObject*, const TCHAR*, bool), PerihelionRegisterBulkData, UE::Serialization::FEditorBulkData, Register);
UE_DEFINE_PRIVATE_MEMBER_PTR(UE::Serialization::FEditorBulkData, PerihelionTextureSourceBulkData, FTextureSource, BulkData);
UE_DEFINE_PRIVATE_MEMBER_PTR(UE::Serialization::FEditorBulkData, PerihelionMeshDescriptionBulkData, FMeshDescriptionBulkData, BulkData);

namespace Perihelion
{
	namespace
	{
		/** The flags of an asset that lives in its own package and is saved with it. */
		constexpr EObjectFlags AssetFlags = RF_Public | RF_Standalone;

		/**
		 * The errors of compiling a material's shaders for this machine, if any. A commandlet renders nothing, so the engine compiles no material while the Generator runs: each is compiled
		 * here, to completion, in a resource of its own. An instance with its own static permutation (a switch, a shading model) is compiled as itself; one without draws with its parent's
		 * shaders, which are checked as the parent.
		 */
		TOptional<FString> CompileError(UMaterialInterface& Material)
		{
			UMaterialInstance* const Instance = Cast<UMaterialInstance>(&Material);

			if (Instance && !Instance->bHasStaticPermutationResource)
			{
				return {};
			}

			FMaterialResource* const Resource = new FMaterialResource();
			Resource->SetMaterial(Material.GetMaterial(), Instance, GMaxRHIShaderPlatform);
			Resource->CacheShaders(GMaxRHIShaderPlatform, EMaterialShaderPrecompileMode::Synchronous);

			// The compiled shader map reaches the resource by a command to the rendering thread, which must have run before the resource can go.
			FlushRenderingCommands();
			const TArray<FString> Errors = Resource->GetCompileErrors();
			FMaterial::DeferredDelete(Resource);
			FlushRenderingCommands();

			if (Errors.IsEmpty())
			{
				return {};
			}

			return FString::Join(Errors, TEXT("\n"));
		}

		/** Sets a GUID property of an object, whatever its access, to a value derived from the object's path and the property's name. */
		void SetStableGuid(UObject& Object, const UClass& Owner, const TCHAR* Property)
		{
			const FStructProperty* const Field = CastFieldChecked<FStructProperty>(Owner.FindPropertyByName(Property));
			*Field->ContainerPtrToValuePtr<FGuid>(&Object) = FGeneratorContext::StableGuid(FString::Printf(TEXT("%s/%s"), *Object.GetPathName(), Property));
		}

		/** Gives an asset's bulk data an identifier its owner's path and a name derive, re-registered under it; bulk data without a payload has none to give. */
		void SetStableBulkDataId(UE::Serialization::FEditorBulkData& BulkData, UObject& Owner, const TCHAR* Name)
		{
			if (!BulkData.HasPayloadData())
			{
				return;
			}

			(BulkData.*PerihelionUnregisterBulkData)();
			BulkData.*PerihelionBulkDataId = FGeneratorContext::StableGuid(FString::Printf(TEXT("%s/%s"), *Owner.GetPathName(), Name));
			(BulkData.*PerihelionRegisterBulkData)(&Owner, TEXT("FGeneratorContext::Stabilise"), false);
		}

		/**
		 * Replaces the identities the engine draws at random when an asset is created or edited (a material's and a texture's lighting key, an instance's parameter state, a texture's and a
		 * mesh's source bulk data, a level's build data, an actor's and a light's identity, an instanced mesh's seed) with values derived from their paths, so two runs write the same bytes.
		 */
		void Stabilise(UObject& Asset)
		{
			if (UStaticMesh* const Mesh = Cast<UStaticMesh>(&Asset))
			{
				for (int32 Model = 0; Model < Mesh->GetNumSourceModels(); ++Model)
				{
					if (FMeshDescriptionBulkData* const Source = Mesh->GetSourceModel(Model).GetMeshDescriptionBulkData())
					{
						SetStableBulkDataId(Source->*PerihelionMeshDescriptionBulkData, *Mesh, *FString::Printf(TEXT("SourceModel%d"), Model));
					}
				}
			}

			if (UMaterialInterface* const Material = Cast<UMaterialInterface>(&Asset))
			{
				SetStableGuid(*Material, *UMaterialInterface::StaticClass(), TEXT("LightingGuid"));
			}

			if (UTexture* const Texture = Cast<UTexture>(&Asset))
			{
				Texture->SetLightingGuid(FGeneratorContext::StableGuid(FString::Printf(TEXT("%s/LightingGuid"), *Texture->GetPathName())));
				SetStableBulkDataId(Texture->Source.*PerihelionTextureSourceBulkData, *Texture, TEXT("Source"));
			}

			if (UMaterialInstanceConstant* const Instance = Cast<UMaterialInstanceConstant>(&Asset))
			{
				Instance->ParameterStateId = FGeneratorContext::StableGuid(FString::Printf(TEXT("%s/ParameterStateId"), *Instance->GetPathName()));
			}

			if (const UWorld* const World = Cast<UWorld>(&Asset))
			{
				World->PersistentLevel->LevelBuildDataId = FGeneratorContext::StableGuid(FString::Printf(TEXT("%s/LevelBuildDataId"), *World->PersistentLevel->GetPathName()));

				for (AActor* const Actor : World->PersistentLevel->Actors)
				{
					if (!Actor)
					{
						continue;
					}

					SetStableGuid(*Actor, *AActor::StaticClass(), TEXT("ActorGuid"));

					// A material instance an actor's part makes as it is built (the haze's) is saved with the map, its lighting key drawn at random like an asset's.
					ForEachObjectWithOuter(Actor, [](UObject* const Inner) {
						if (UMaterialInterface* const Material = Cast<UMaterialInterface>(Inner))
						{
							SetStableGuid(*Material, *UMaterialInterface::StaticClass(), TEXT("LightingGuid"));
						}
					}, true);

					for (ULightComponentBase* const Light : TInlineComponentArray<ULightComponentBase*>(Actor))
					{
						SetStableGuid(*Light, *ULightComponentBase::StaticClass(), TEXT("LightGuid"));
						SetStableGuid(*Light, *ULightComponentBase::StaticClass(), TEXT("OriginalLightGuid"));
					}

					// The save draws a seed at random for a component without one, and draws again for one equal to the hash of its path, so the seed derives from the path another way.
					for (UInstancedStaticMeshComponent* const Instances : TInlineComponentArray<UInstancedStaticMeshComponent*>(Actor))
					{
						const FGuid Seed = FGeneratorContext::StableGuid(FString::Printf(TEXT("%s/InstancingRandomSeed"), *Instances->GetPathName()));
						Instances->InstancingRandomSeed = static_cast<int32>(Seed.A | 1u);
					}
				}
			}
		}
	}

	FGeneratorContext::FGeneratorContext() = default;

	FGeneratorContext::~FGeneratorContext()
	{
		for (const TStrongObjectPtr<UWorld>& Map : Maps)
		{
			Map->DestroyWorld(false);
		}
	}

	FGuid FGeneratorContext::StableGuid(const FStringView Key)
	{
		return FGuid::NewDeterministicGuid(Key);
	}

	UObject& FGeneratorContext::NewAssetOfClass(const FString& PackageName, UClass& Class)
	{
		UPackage& Package = CreateAssetPackage(PackageName);
		UObject* const Asset = NewObject<UObject>(&Package, &Class, FName(FPackageName::GetShortName(PackageName)), AssetFlags);

		FAssetRegistryModule::AssetCreated(Asset);
		Assets.Emplace(Asset);

		return *Asset;
	}

	UWorld& FGeneratorContext::NewMap(const FString& PackageName)
	{
		UPackage& Package = CreateAssetPackage(PackageName);
		const FWorldInitializationValues Values = FWorldInitializationValues().CreateAISystem(false).CreateNavigation(false).CreateWorldPartition(false).ShouldSimulatePhysics(false);
		UWorld* const World = UWorld::CreateWorld(EWorldType::Inactive, false, FName(FPackageName::GetShortName(PackageName)), &Package, true, ERHIFeatureLevel::Num, &Values);
		World->SetFlags(AssetFlags);

		FAssetRegistryModule::AssetCreated(World);
		Maps.Emplace(World);

		return *World;
	}

	UObject* FGeneratorContext::FindOfClass(const FString& PackageName, UClass& Class)
	{
		const FString ObjectPath = StageAssets::ObjectPath(PackageName);
		UObject* Asset = FindObject<UObject>(nullptr, *ObjectPath);

		if (!Asset)
		{
			Asset = StaticLoadObject(&Class, nullptr, *ObjectPath, nullptr, LOAD_NoWarn | LOAD_Quiet);
		}

		return Asset && Asset->IsA(&Class) ? Asset : nullptr;
	}

	UMaterialInterface* FGeneratorContext::FindMaterial(const FStringView Name)
	{
		return Find<UMaterialInterface>(StageAssets::MaterialPath(Name));
	}

	UMaterialParameterCollection* FGeneratorContext::FindShowCollection()
	{
		return Find<UMaterialParameterCollection>(StageAssets::MaterialPath(StageAssets::ShowCollection));
	}

	TValueOrError<void, FString> FGeneratorContext::SaveAll()
	{
		FAssetCompilingManager::Get().FinishAllCompilation();

		const TArrayView<const TStrongObjectPtr<UObject>> Unsaved = MakeArrayView(Assets).RightChop(SavedAssets);

		// Every material is checked before any asset is saved, so a step that fails leaves `Content/` as the earlier run wrote it.
		for (const TStrongObjectPtr<UObject>& Asset : Unsaved)
		{
			if (UMaterialInterface* const Material = Cast<UMaterialInterface>(Asset.Get()))
			{
				if (const TOptional<FString> Error = CompileError(*Material))
				{
					return MakeError(FString::Printf(TEXT("The material %s does not compile: %s"), *Material->GetPathName(), **Error));
				}
			}
		}

		for (const TStrongObjectPtr<UObject>& Asset : Unsaved)
		{
			TValueOrError<void, FString> Saved = Save(*Asset);

			if (Saved.HasError())
			{
				return Saved;
			}
		}

		SavedAssets = Assets.Num();

		for (const TStrongObjectPtr<UWorld>& Map : Maps)
		{
			TValueOrError<void, FString> Saved = Save(*Map);
			Map->DestroyWorld(false);

			if (Saved.HasError())
			{
				Maps.Reset();

				return Saved;
			}
		}

		Maps.Reset();

		return MakeValue();
	}

	TValueOrError<void, FString> FGeneratorContext::RemoveUnsaved(const TConstArrayView<const TCHAR*> Folders) const
	{
		for (const TCHAR* const Folder : Folders)
		{
			TArray<FString> Files;
			IFileManager::Get().FindFilesRecursive(Files, *FPackageName::LongPackageNameToFilename(FString(Folder) + TEXT("/")), TEXT("*.*"), true, false);
			Files.Sort();

			for (const FString& File : Files)
			{
				if (SavedFiles.Contains(FPaths::ConvertRelativePathToFull(File)))
				{
					continue;
				}

				if (!IFileManager::Get().Delete(*File, false, true, true))
				{
					return MakeError(FString::Printf(TEXT("The run could not delete %s, which an earlier run wrote and this one does not."), *File));
				}

				UE_LOGFMT(LogPerihelionGenerate, Display, "Deleted {File}, which this run does not write", File);
			}
		}

		return MakeValue();
	}

	UPackage& FGeneratorContext::CreateAssetPackage(const FString& PackageName)
	{
		UPackage* const Package = CreatePackage(*PackageName);
		Package->SetPersistentGuid(StableGuid(PackageName));

		// An asset of this name loaded earlier in the run (by `Find`) gives way to the new one.
		if (UObject* const Existing = StaticFindObjectFast(UObject::StaticClass(), Package, FName(FPackageName::GetShortName(PackageName))))
		{
			Existing->Rename(nullptr, GetTransientPackage(), REN_DontCreateRedirectors | REN_NonTransactional);
		}

		return *Package;
	}

	TValueOrError<void, FString> FGeneratorContext::Save(UObject& Asset)
	{
		UPackage* const Package = Asset.GetPackage();
		const FString& Extension = Asset.IsA<UWorld>() ? FPackageName::GetMapPackageExtension() : FPackageName::GetAssetPackageExtension();
		const FString Filename = FPackageName::LongPackageNameToFilename(Package->GetName(), Extension);

		Stabilise(Asset);

		// A map's registry tags carry the time it is saved at (`DateModified`): the run writes the date the engine itself gives a save that must not depend on time, the earliest there is.
		const FDelegateHandle DateModified = FWorldDelegates::GetAssetTagsWithContext.AddLambda([](const UWorld*, FAssetRegistryTagsContext Tags) {
			Tags.AddTag(UObject::FAssetRegistryTag(TEXT("DateModified"), FDateTime::MinValue().ToString(), UObject::FAssetRegistryTag::TT_Chronological, UObject::FAssetRegistryTag::TD_Date));
		});
		ON_SCOPE_EXIT
		{
			FWorldDelegates::GetAssetTagsWithContext.Remove(DateModified);
		};

		// The engine refuses to save a new package over a file it has not loaded: the earlier run's file gives way only now, once its replacement is ready to be written.
		IFileManager::Get().Delete(*Filename, false, true, true);

		FSavePackageArgs Arguments;
		Arguments.TopLevelFlags = AssetFlags;

		if (!UPackage::SavePackage(Package, &Asset, *Filename, Arguments))
		{
			return MakeError(FString::Printf(TEXT("The engine could not save %s to %s."), *Package->GetName(), *Filename));
		}

		SavedFiles.Add(FPaths::ConvertRelativePathToFull(Filename));
		UE_LOGFMT(LogPerihelionGenerate, Display, "Saved {Package}", Package->GetName());

		return MakeValue();
	}
}
