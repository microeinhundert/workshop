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
	 * One run of the Generator: creates each asset in its own package, finds the assets a step needs (written earlier
	 * in the run or, when a run writes only some steps, read from `Content/`), and saves everything once the steps are
	 * done. An asset is written whole each run: its earlier file is replaced only when the new one is saved, so a run
	 * that fails leaves `Content/` as the earlier run wrote it.
	 */
	class FGeneratorContext
	{
	public:
		/**
		 * A run that has written nothing yet.
		 */
		FGeneratorContext();

		/**
		 * A run is one: a copy would save its assets and delete its maps twice.
		 */
		FGeneratorContext(const FGeneratorContext&) = delete;

		/**
		 * Not assigned, for the same reason.
		 */
		FGeneratorContext& operator=(const FGeneratorContext&) = delete;

		/**
		 * Deletes the worlds the run made and lets the garbage collector take the assets.
		 */
		~FGeneratorContext();

		/**
		 * Creates an asset of a class in a new package at a path such as `/Game/Generated/Meshes/SM_Truss_900`, named
		 * after the path's last part, to be saved with the run.
		 */
		template <typename TAsset> TAsset& NewAsset(const FString& PackageName)
		{
			return *CastChecked<TAsset>(&NewAssetOfClass(PackageName, *TAsset::StaticClass()));
		}

		/**
		 * Creates an asset of a class in a new package at a path, to be saved with the run.
		 */
		UObject& NewAssetOfClass(const FString& PackageName, UClass& Class);

		/**
		 * Creates an empty, non-partitioned map at a package path such as `/Game/Maps/Stage`, to be saved with the run.
		 */
		UWorld& NewMap(const FString& PackageName);

		/**
		 * Starts watching what a step of the Generator reads, until `EndStep`: every asset a step reads is one the run
		 * wrote, by the step or by a step it needs, so an asset it loads from `Content/` is one an earlier run left
		 * there, which the step would build on as it stands.
		 */
		void BeginStep(const FString& Name);

		/**
		 * Stops watching the step `BeginStep` named. Fails, naming the step and each package below `/Game` it loaded
		 * from `Content/` meanwhile, where it loaded any: the step needs the step that writes it
		 * (`FGeneratorStep::Needs`), which then runs before it in every run that runs it.
		 */
		TValueOrError<void, FString> EndStep();

		/**
		 * The asset of a class at a package path: the run's own, else the one saved under `Content/`; null where there
		 * is neither.
		 */
		template <typename TAsset> TAsset* Find(const FString& PackageName)
		{
			return Cast<TAsset>(FindOfClass(PackageName, *TAsset::StaticClass()));
		}

		/**
		 * The asset of a class at a package path: the run's own, else the one saved under `Content/`; null where there
		 * is neither.
		 */
		static UObject* FindOfClass(const FString& PackageName, UClass& Class);

		/**
		 * The material or material instance named as `StageAssets` names it, found as `Find` finds an asset.
		 */
		UMaterialInterface* FindMaterial(FStringView Name);

		/**
		 * The show's parameter collection, which the `ShowCollection` step writes; null before it has.
		 */
		UMaterialParameterCollection* FindShowCollection();

		/**
		 * Saves every asset the run created since the last call, once every shader and mesh build they wait on has
		 * finished, and deletes the run's maps. Fails, saying why and saving none of them, where a material or a
		 * material instance's own permutation does not compile for the stage's platform
		 * (`MaterialAssetWriter::Compile`, naming the material, the platform and the compiler's words), and at a
		 * package the engine cannot write.
		 */
		TValueOrError<void, FString> SaveAll();

		/**
		 * Adds the files the run has saved under a content folder (such as `/Game/Generated`) to the folder's manifest,
		 * the record of the files the Generator's runs saved there, keeping what it records already. Fails, naming the
		 * manifest, where it cannot be written.
		 */
		TValueOrError<void, FString> RecordSaved(const TCHAR* Folder) const;

		/**
		 * Deletes every file the manifest of a content folder (such as `/Game/Generated`) records that the run has not
		 * saved: what an earlier run wrote and this one no longer does. A file the manifest does not name (one put
		 * there by hand or by a tool) is kept, as is one it names outside the folder. The manifest then names the files
		 * the run saved there. Fails, naming the file, where one cannot be deleted, and naming the manifest where it
		 * cannot be written.
		 */
		TValueOrError<void, FString> RemoveUnsaved(const TCHAR* Folder) const;

		/**
		 * Writes the files the run has saved under `Content/` to a file, one on each line by its path below `Content/`
		 * (`Generated/Meshes/SM_Truss.uasset`) and in their sorted order: what `unreal:generate -- --twice` compares of
		 * two runs. Fails, naming the file, where it cannot be written.
		 */
		TValueOrError<void, FString> WriteSavedList(const FString& File) const;

		/**
		 * The manifest of a content folder: a dot file in the folder (which neither the engine nor
		 * `unreal:generate -- --twice` reads as content) naming a file on each line by its path below the folder.
		 */
		static FString ManifestOf(const TCHAR* Folder);

		/**
		 * A GUID that a key always gives, for the identities the engine would otherwise draw at random (packages,
		 * parameters, materials' states), so the same run writes the same bytes.
		 */
		static FGuid StableGuid(FStringView Key);

		/**
		 * A GUID that a key and the saved content of some objects give: the same in every run for the same content,
		 * another where a saved property differs. It is what an identity the engine keys a cache by needs (a material's
		 * state, an instance's parameter state), which a key alone would leave pointing at what an earlier content
		 * compiled to. The content is each object's reflected, saved properties but its GUIDs (identities, not
		 * content); an object of the list is named by its place in it and any other by its path, and a map's or a set's
		 * elements are taken sorted, so neither an address nor the order of earlier work reaches the GUID.
		 */
		static FGuid ContentGuid(FStringView Key, TConstArrayView<const UObject*> Content);

		/**
		 * Replaces the identities the engine draws at random when an asset is created or edited (a material's and a
		 * texture's lighting key, a texture's and a static or skeletal mesh's source bulk data, a skeleton's GUID, the
		 * signatures of an animation sequence's tracks, a Niagara system's emitter handles' ids, a level's build data,
		 * an actor's and a light's identity, an instanced mesh's seed, the lighting key of a material inside a map's
		 * actors) with values derived from their paths, and where the engine keys derived data by one, from the content
		 * too, so two runs write the same bytes. Every save stabilises its asset; a step stabilises one before anything
		 * copies or compiles from its identities: a Niagara system before compiling it, a skeleton once its bones are
		 * merged, before an animation or a mirror table copies its GUID. A material's state and an instance's parameter
		 * state are the material writer's, from their content (`ContentGuid`).
		 */
		static void Stabilise(UObject& Asset);

	private:
		/**
		 * Creates a package at a path, giving it a GUID its path derives; an asset of the same name an earlier `Find`
		 * loaded gives way to the new one.
		 */
		static UPackage& CreateAssetPackage(const FString& PackageName);

		/**
		 * Saves an asset's package to its file under `Content/`, replacing the earlier run's.
		 */
		TValueOrError<void, FString> Save(UObject& Asset);

		/**
		 * The full path on disk of a content folder, ending in a slash.
		 */
		static FString DiskFolderOf(const TCHAR* Folder);

		/**
		 * The files the run has saved under a content folder, by their paths below it.
		 */
		TSet<FString> SavedBelow(const TCHAR* Folder) const;

		/**
		 * The files a content folder's manifest records, by their paths below the folder; none where it has no
		 * manifest.
		 */
		static TSet<FString> ReadManifest(const TCHAR* Folder);

		/**
		 * Writes the paths given to a file, one on each line in their sorted order. Fails, naming the file, where it
		 * cannot be written.
		 */
		static TValueOrError<void, FString> WriteList(const FString& File, const TSet<FString>& Paths);

		/**
		 * The run's assets, kept from the garbage collector until the run ends.
		 */
		TArray<TStrongObjectPtr<UObject>> Assets;

		/**
		 * How many of the run's assets `SaveAll` has saved.
		 */
		int32 SavedAssets = 0;

		/**
		 * The run's maps, which are deleted once saved.
		 */
		TArray<TStrongObjectPtr<UWorld>> Maps;

		/**
		 * The full paths of the files the run has saved, which `RemoveUnsaved` keeps.
		 */
		TSet<FString> SavedFiles;

		/**
		 * The step `BeginStep` named, empty outside a step.
		 */
		FString Step;

		/**
		 * The packages below `/Game` the step has loaded from `Content/`, in the order it loaded them.
		 */
		TArray<FString> LoadedFromContent;

		/**
		 * The engine's notice of each package load, which fills `LoadedFromContent` during a step.
		 */
		FDelegateHandle PackageLoads;
	};
}
