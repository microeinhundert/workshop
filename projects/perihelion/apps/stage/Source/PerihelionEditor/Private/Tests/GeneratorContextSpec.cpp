#include "Misc/AutomationTest.h"

#include "HAL/FileManager.h"
#include "Materials/Material.h"
#include "Misc/PackageName.h"
#include "UObject/Package.h"

#include "Kernel/GeneratorContext.h"

#if WITH_DEV_AUTOMATION_TESTS

BEGIN_DEFINE_SPEC(FGeneratorContextSpec, "Perihelion.GeneratorContext", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)

/** The folder the Specs save stray packages in, which no step of the Generator writes. */
static constexpr const TCHAR* SpecFolder = TEXT("/Game/GeneratorContextSpec");

/** The file a package is saved to. */
static FString FileOf(const FString& PackageName)
{
	return FPackageName::LongPackageNameToFilename(PackageName, FPackageName::GetAssetPackageExtension());
}

/** Deletes the files the Specs saved. */
static void DeleteSpecFiles()
{
	IFileManager::Get().DeleteDirectory(*FPackageName::LongPackageNameToFilename(FString(SpecFolder) + TEXT("/"), TEXT("")), false, true);
}

END_DEFINE_SPEC(FGeneratorContextSpec)

void FGeneratorContextSpec::Define()
{
	using Perihelion::FGeneratorContext;

	AfterEach([]() {
		DeleteSpecFiles();
	});

	Describe(TEXT("SaveAll"), [this]() {
		It(TEXT("keeps the earlier run's file of an asset until the run saves its replacement"), [this]() {
			const FString Package = FString(SpecFolder) + TEXT("/SM_Kept");

			{
				FGeneratorContext Earlier;
				Earlier.NewAsset<UMaterial>(Package);

				if (!TestFalse(TEXT("The earlier run fails to save"), Earlier.SaveAll().HasError()))
				{
					return;
				}
			}

			FGeneratorContext Later;
			Later.NewAsset<UMaterial>(Package);

			TestTrue(TEXT("The earlier file is there while the replacement is unsaved"), IFileManager::Get().FileExists(*FileOf(Package)));
			TestFalse(TEXT("The replacement fails to save"), Later.SaveAll().HasError());
			TestTrue(TEXT("The replacement is saved"), IFileManager::Get().FileExists(*FileOf(Package)));
		});

		It(TEXT("saves the same package GUID for an asset of the same path in every run"), [this]() {
			const FString Package = FString(SpecFolder) + TEXT("/SM_Stable");
			FGeneratorContext First;
			const FGuid FirstGuid = First.NewAsset<UMaterial>(Package).GetPackage()->GetPersistentGuid();
			FGeneratorContext Second;
			const FGuid SecondGuid = Second.NewAsset<UMaterial>(Package).GetPackage()->GetPersistentGuid();

			TestEqual(TEXT("The package's GUID"), FirstGuid, SecondGuid);
			TestEqual(TEXT("The key's GUID"), FGeneratorContext::StableGuid(Package), FirstGuid);
		});
	});

	Describe(TEXT("RemoveUnsaved"), [this]() {
		It(TEXT("deletes the files under a folder that the run did not save, and keeps those it did"), [this]() {
			const FString Stale = FString(SpecFolder) + TEXT("/SM_Stale");
			const FString Saved = FString(SpecFolder) + TEXT("/SM_Saved");

			{
				FGeneratorContext Earlier;
				Earlier.NewAsset<UMaterial>(Stale);
				TestFalse(TEXT("The earlier run fails to save"), Earlier.SaveAll().HasError());
			}

			FGeneratorContext Run;
			Run.NewAsset<UMaterial>(Saved);
			TestFalse(TEXT("The run fails to save"), Run.SaveAll().HasError());

			const TValueOrError<void, FString> Removed = Run.RemoveUnsaved({SpecFolder});

			TestFalse(TEXT("Fails"), Removed.HasError());
			TestFalse(TEXT("The stale file is there"), IFileManager::Get().FileExists(*FileOf(Stale)));
			TestTrue(TEXT("The saved file is there"), IFileManager::Get().FileExists(*FileOf(Saved)));
		});
	});
}

#endif
