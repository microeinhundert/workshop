#include "Misc/AutomationTest.h"

#include "Components/InstancedStaticMeshComponent.h"
#include "Engine/Texture2D.h"
#include "Engine/World.h"
#include "GameFramework/Actor.h"
#include "GeometryScript/MeshPrimitiveFunctions.h"
#include "HAL/FileManager.h"
#include "Materials/Material.h"
#include "Misc/FileHelper.h"
#include "Misc/PackageName.h"
#include "UDynamicMesh.h"
#include "UObject/Package.h"

#include "Finish.h"
#include "Kernel/DynamicMeshAssetWriter.h"
#include "Kernel/GeneratorContext.h"
#include "Kernel/MeshAssetWriter.h"
#include "Kernel/TransientDynamicMesh.h"
#include "StageAssets.h"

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

/** The bytes of a file, empty where there is none. */
static TArray<uint8> BytesOf(const FString& File)
{
	TArray<uint8> Bytes;
	FFileHelper::LoadFileToArray(Bytes, *File, FILEREAD_Silent);

	return Bytes;
}

/** Saves what one run writes, in a run of its own, and gives back the bytes of the file it saved. */
TArray<uint8> SavedBytes(const FString& File, TFunctionRef<void(Perihelion::FGeneratorContext&)> Write)
{
	Perihelion::FGeneratorContext Run;
	Write(Run);
	const TValueOrError<void, FString> Saved = Run.SaveAll();

	if (Saved.HasError())
	{
		AddError(Saved.GetError());
	}

	return BytesOf(File);
}

/** Checks that two runs saved the same bytes, naming the first that differs. */
void TestSameBytes(const TCHAR* What, const TArray<uint8>& First, const TArray<uint8>& Second)
{
	if (!TestTrue(FString::Printf(TEXT("%s was saved"), What), !First.IsEmpty()))
	{
		return;
	}

	int32 Differs = INDEX_NONE;

	for (int32 Byte = 0; Byte < FMath::Min(First.Num(), Second.Num()) && Differs == INDEX_NONE; ++Byte)
	{
		Differs = First[Byte] == Second[Byte] ? INDEX_NONE : Byte;
	}

	TestEqual(FString::Printf(TEXT("%s's size"), What), Second.Num(), First.Num());
	TestEqual(FString::Printf(TEXT("%s's first byte that differs"), What), Differs, static_cast<int32>(INDEX_NONE));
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

	Describe(TEXT("SaveAll in two runs"), [this]() {
		It(TEXT("saves a mesh byte for byte the same"), [this]() {
			const FString Name = TEXT("SM_GeneratorContextSpec");
			const FString File = FileOf(Perihelion::StageAssets::MeshPath(Name));
			const auto Write = [this, &Name](Perihelion::FGeneratorContext& Run) {
				const Perihelion::FTransientDynamicMesh Box;
				FGeometryScriptPrimitiveOptions Options;
				Options.MaterialID = Perihelion::FinishMaterialId(Perihelion::EFinish::CoatedBody);
				UGeometryScriptLibrary_MeshPrimitiveFunctions::AppendBox(Box.Get(), Options, FTransform::Identity, 60.0f, 90.0f, 50.0f, 0, 0, 0, EGeometryScriptPrimitiveOriginMode::Base, Box.Debug());
				const TValueOrError<UStaticMesh*, FString> Written = Perihelion::DynamicMeshAssetWriter::WriteStaticMesh(Run, Name, Box, Perihelion::MeshAssetWriter::FinishSlots(), {});

				if (Written.HasError())
				{
					AddError(Written.GetError());
				}
			};

			const TArray<uint8> First = SavedBytes(File, Write);
			const TArray<uint8> Second = SavedBytes(File, Write);
			IFileManager::Get().Delete(*File, false, true, true);

			TestSameBytes(TEXT("The mesh"), First, Second);
		});

		It(TEXT("saves a texture byte for byte the same"), [this]() {
			const FString Package = FString(SpecFolder) + TEXT("/T_Twice");
			const auto Write = [&Package](Perihelion::FGeneratorContext& Run) {
				TArray<uint8> Texels;
				Texels.Init(0x80, 4 * 4 * 4);
				UTexture2D& Texture = Run.NewAsset<UTexture2D>(Package);
				Texture.Source.Init(4, 4, 1, 1, TSF_BGRA8, Texels.GetData());
				Texture.PostEditChange();
			};

			TestSameBytes(TEXT("The texture"), SavedBytes(FileOf(Package), Write), SavedBytes(FileOf(Package), Write));
		});

		It(TEXT("saves a map with an instanced mesh byte for byte the same"), [this]() {
			const FString Package = FString(SpecFolder) + TEXT("/Twice");
			const FString File = FPackageName::LongPackageNameToFilename(Package, FPackageName::GetMapPackageExtension());
			const auto Write = [&Package](Perihelion::FGeneratorContext& Run) {
				UWorld& Map = Run.NewMap(Package);
				AActor* const Actor = Map.SpawnActor<AActor>();
				UInstancedStaticMeshComponent* const Instances = NewObject<UInstancedStaticMeshComponent>(Actor, TEXT("Instances"));
				Actor->SetRootComponent(Instances);
				Actor->AddInstanceComponent(Instances);
			};

			TestSameBytes(TEXT("The map"), SavedBytes(File, Write), SavedBytes(File, Write));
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
