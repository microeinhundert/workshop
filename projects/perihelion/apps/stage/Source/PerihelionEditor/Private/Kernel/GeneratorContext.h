#pragma once

#include "CoreMinimal.h"
#include "Templates/Casts.h"
#include "Templates/ValueOrError.h"
#include "UObject/StrongObjectPtr.h"

class UMaterialInterface;
class UMaterialParameterCollection;
class UObject;
class UPackage;
class UWorld;

namespace Perihelion
{
	/**
	 * One run of the Generator: creates each asset in its own package, finds the assets a step needs (written earlier in the run or, when a run writes only some steps, read from `Content/`), and
	 * saves everything once the steps are done. An asset is written whole each run: its earlier file is deleted when its package is created, so nothing of an earlier run lingers in it.
	 */
	class FGeneratorContext
	{
	public:
		FGeneratorContext();

		FGeneratorContext(const FGeneratorContext&) = delete;
		FGeneratorContext& operator=(const FGeneratorContext&) = delete;

		/** Deletes the worlds the run made and lets the garbage collector take the assets. */
		~FGeneratorContext();

		/** Creates an asset of a class in a new package at a path such as `/Game/Generated/Meshes/SM_Truss_900`, named after the path's last part, to be saved with the run. */
		template <typename TAsset> TAsset& NewAsset(const FString& PackageName)
		{
			return *CastChecked<TAsset>(&NewAssetOfClass(PackageName, *TAsset::StaticClass()));
		}

		/** Creates an asset of a class in a new package at a path, to be saved with the run. */
		UObject& NewAssetOfClass(const FString& PackageName, UClass& Class);

		/** Creates an empty, non-partitioned map at a package path such as `/Game/Maps/Stage`, to be saved with the run. */
		UWorld& NewMap(const FString& PackageName);

		/** The asset of a class at a package path: the run's own, else the one saved under `Content/`; null where there is neither. */
		template <typename TAsset> TAsset* Find(const FString& PackageName)
		{
			return Cast<TAsset>(FindOfClass(PackageName, *TAsset::StaticClass()));
		}

		/** The asset of a class at a package path: the run's own, else the one saved under `Content/`; null where there is neither. */
		UObject* FindOfClass(const FString& PackageName, UClass& Class);

		/** The material or material instance named as `StageAssets` names it, found as `Find` finds an asset. */
		UMaterialInterface* FindMaterial(FStringView Name);

		/** The show's parameter collection, which the `ShowCollection` step writes; null before it has. */
		UMaterialParameterCollection* FindShowCollection();

		/**
		 * Saves every asset the run created since the last call, once every shader and mesh build they wait on has finished, and deletes the run's maps. Fails, saying why, at a material that does
		 * not compile or a package the engine cannot write.
		 */
		TValueOrError<void, FString> SaveAll();

		/** A GUID that a key always gives, for the identities the engine would otherwise draw at random (packages, parameters, materials' states), so the same run writes the same bytes. */
		static FGuid StableGuid(FStringView Key);

	private:
		/** Creates a package at a path, deleting the file of an earlier run. */
		UPackage& CreateAssetPackage(const FString& PackageName);

		/** Saves an asset's package to its file under `Content/`. */
		static TValueOrError<void, FString> Save(UObject& Asset);

		/** The run's assets, kept from the garbage collector until the run ends. */
		TArray<TStrongObjectPtr<UObject>> Assets;

		/** How many of the run's assets `SaveAll` has saved. */
		int32 SavedAssets = 0;

		/** The run's maps, which are deleted once saved. */
		TArray<TStrongObjectPtr<UWorld>> Maps;
	};
}
