#include "Kernel/GeneratorContext.h"

#include "AssetCompilingManager.h"
#include "AssetRegistry/AssetRegistryModule.h"
#include "Components/LightComponentBase.h"
#include "Engine/Level.h"
#include "Engine/Texture.h"
#include "Engine/World.h"
#include "GameFramework/Actor.h"
#include "HAL/FileManager.h"
#include "Logging/StructuredLog.h"
#include "MaterialShared.h"
#include "Materials/Material.h"
#include "Materials/MaterialInstanceConstant.h"
#include "Materials/MaterialInterface.h"
#include "Materials/MaterialParameterCollection.h"
#include "Misc/PackageName.h"
#include "RHIGlobals.h"
#include "UObject/Package.h"
#include "UObject/SavePackage.h"

#include "PerihelionGenerateLog.h"
#include "StageAssets.h"

namespace Perihelion
{
	namespace
	{
		/** The flags of an asset that lives in its own package and is saved with it. */
		constexpr EObjectFlags AssetFlags = RF_Public | RF_Standalone;

		/** The first error a material's shaders for this machine report, if any. */
		TOptional<FString> CompileError(UMaterial& Material)
		{
			const FMaterialResource* const Resource = Material.GetMaterialResource(GMaxRHIShaderPlatform);

			if (!Resource || Resource->GetCompileErrors().IsEmpty())
			{
				return {};
			}

			return FString::Join(Resource->GetCompileErrors(), TEXT("\n"));
		}

		/** Sets a GUID property of an object, whatever its access, to a value derived from the object's path and the property's name. */
		void SetStableGuid(UObject& Object, const UClass& Owner, const TCHAR* Property)
		{
			const FStructProperty* const Field = CastFieldChecked<FStructProperty>(Owner.FindPropertyByName(Property));
			*Field->ContainerPtrToValuePtr<FGuid>(&Object) = FGeneratorContext::StableGuid(FString::Printf(TEXT("%s/%s"), *Object.GetPathName(), Property));
		}

		/**
		 * Replaces the identities the engine draws at random when an asset is created or edited (a material's and a texture's lighting key, an instance's parameter state, a level's build
		 * data, an actor's and a light's identity) with values derived from their paths, so two runs write the same bytes.
		 */
		void Stabilise(UObject& Asset)
		{
			if (UMaterialInterface* const Material = Cast<UMaterialInterface>(&Asset))
			{
				SetStableGuid(*Material, *UMaterialInterface::StaticClass(), TEXT("LightingGuid"));
			}

			if (UTexture* const Texture = Cast<UTexture>(&Asset))
			{
				Texture->SetLightingGuid(FGeneratorContext::StableGuid(FString::Printf(TEXT("%s/LightingGuid"), *Texture->GetPathName())));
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

					for (ULightComponentBase* const Light : TInlineComponentArray<ULightComponentBase*>(Actor))
					{
						SetStableGuid(*Light, *ULightComponentBase::StaticClass(), TEXT("LightGuid"));
						SetStableGuid(*Light, *ULightComponentBase::StaticClass(), TEXT("OriginalLightGuid"));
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

		for (; SavedAssets < Assets.Num(); ++SavedAssets)
		{
			UObject& Asset = *Assets[SavedAssets];

			if (UMaterial* const Material = Cast<UMaterial>(&Asset))
			{
				if (const TOptional<FString> Error = CompileError(*Material))
				{
					return MakeError(FString::Printf(TEXT("The material %s does not compile: %s"), *Material->GetPathName(), **Error));
				}
			}

			TValueOrError<void, FString> Saved = Save(Asset);

			if (Saved.HasError())
			{
				return Saved;
			}
		}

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

	UPackage& FGeneratorContext::CreateAssetPackage(const FString& PackageName)
	{
		// The engine refuses to save a new package over a file it has not loaded, and an earlier run's asset must not survive into this one.
		for (const FString& Extension : {FPackageName::GetAssetPackageExtension(), FPackageName::GetMapPackageExtension()})
		{
			IFileManager::Get().Delete(*FPackageName::LongPackageNameToFilename(PackageName, Extension), false, true, true);
		}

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

		FSavePackageArgs Arguments;
		Arguments.TopLevelFlags = AssetFlags;

		if (!UPackage::SavePackage(Package, &Asset, *Filename, Arguments))
		{
			return MakeError(FString::Printf(TEXT("The engine could not save %s to %s."), *Package->GetName(), *Filename));
		}

		UE_LOGFMT(LogPerihelionGenerate, Display, "Saved {Package}", Package->GetName());

		return MakeValue();
	}
}
