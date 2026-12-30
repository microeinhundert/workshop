#include "Misc/AutomationTest.h"

#include "Animation/AnimCurveMetadata.h"
#include "Components/InstancedStaticMeshComponent.h"
#include "Engine/Texture2D.h"
#include "Engine/World.h"
#include "GameFramework/Actor.h"
#include "GeometryScript/MeshPrimitiveFunctions.h"
#include "HAL/FileManager.h"
#include "Materials/Material.h"
#include "Misc/FileHelper.h"
#include "Misc/PackageName.h"
#include "Misc/Paths.h"
#include "UDynamicMesh.h"
#include "UObject/Package.h"
#include "UObject/UObjectHash.h"

#include "Finish.h"
#include "Kernel/DynamicMeshAssetWriter.h"
#include "Kernel/GeneratorContext.h"
#include "Kernel/MaterialAssetWriter.h"
#include "Kernel/MaterialGraph.h"
#include "Kernel/MeshAssetWriter.h"
#include "Kernel/TransientDynamicMesh.h"
#include "StageAssets.h"
#include "Tests/TwoRuns.h"

#if WITH_DEV_AUTOMATION_TESTS

/**
 * What a run of the Generator leaves under `Content/`: the same bytes each time, nothing of a run that failed, and none
 * of the files an earlier run wrote and this one no longer does.
 */
BEGIN_DEFINE_SPEC(FGeneratorContextSpec, "Perihelion.GeneratorContext", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)

/**
 * The folder the Specs save stray packages in, which no step of the Generator writes.
 */
static constexpr const TCHAR* SpecFolder = TEXT("/Game/GeneratorContextSpec");

/**
 * Deletes the files the Specs saved.
 */
static void DeleteSpecFiles()
{
	IFileManager::Get().DeleteDirectory(*FPackageName::LongPackageNameToFilename(FString(SpecFolder) + TEXT("/"), TEXT("")), false, true);
}

/**
 * Saves a material at a package path in a run of its own, then drops it from memory,
 * so that the next to ask for it loads it from `Content/` as an earlier run left it.
 */
void SaveAndUnload(const FString& PackageName)
{
	{
		Perihelion::FGeneratorContext Run;
		Run.NewAsset<UMaterial>(PackageName);

		if (const TValueOrError<void, FString> Saved = Run.SaveAll(); Saved.HasError())
		{
			AddError(Saved.GetError());
		}
	}

	if (UPackage* const Package = FindPackage(nullptr, *PackageName))
	{
		ForEachObjectWithPackage(Package, [](UObject* const Object) {
			Object->ClearFlags(RF_Standalone);

			return true;
		});
		Package->ClearFlags(RF_Standalone);
		Package->MarkAsGarbage();
	}

	CollectGarbage(GARBAGE_COLLECTION_KEEPFLAGS);
	TestNull(TEXT("The saved material, still in memory"), FindObject<UMaterial>(nullptr, *Perihelion::StageAssets::ObjectPath(PackageName)));
}

/**
 * The bytes one run saves of one file.
 */
TArray<uint8> SavedBytes(const FString& File, const TFunctionRef<void(Perihelion::FGeneratorContext&)>& Write)
{
	return Perihelion::TwoRuns::SavedBytes(*this, {File}, Write)[0];
}

/**
 * Checks that two runs saved the same bytes, naming the first that differs.
 */
void TestSameBytes(const TCHAR* What, const TArray<uint8>& First, const TArray<uint8>& Second)
{
	Perihelion::TwoRuns::TestSameBytes(*this, What, First, Second);
}

END_DEFINE_SPEC(FGeneratorContextSpec)

void FGeneratorContextSpec::Define()
{
	using Perihelion::FGeneratorContext;
	using Perihelion::TwoRuns::FileOf;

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

		It(TEXT("fails, naming the material, the platform and the compiler's words, and saves nothing, where a material's graph does not compile"), [this]() {
			using namespace Perihelion;

			const FString Texture = FString(SpecFolder) + TEXT("/T_Unsaved");
			FGeneratorContext Run;
			TArray<uint8> Texels;
			Texels.Init(0x80, 4 * 4 * 4);
			Run.NewAsset<UTexture2D>(Texture).Source.Init(4, 4, 1, 1, TSF_BGRA8, Texels.GetData());

			// A colour with a number appended has four channels, and a second number would
			// make five, which no shader type holds: the graph wires it without complaint,
			// and only the compiler refuses it ("Can't append float4 to float").
			const TValueOrError<UMaterial*, FString> Broken = MaterialAssetWriter::WriteGraphMaterial(Run, TEXT("M_GeneratorContextSpecBroken"), {}, [](FMaterialGraph& Graph) -> TValueOrError<void, FString> {
				Graph.Connect(MP_EmissiveColor, Graph.Append(Graph.Append(Graph.Constant(FLinearColor::White), Graph.Constant(1.0)), Graph.Constant(1.0)));

				return MakeValue();
			});

			if (!TestFalse(Broken.HasError() ? Broken.GetError() : FString(TEXT("The graph is not written")), Broken.HasError()))
			{
				return;
			}

			AddExpectedErrorPlain(TEXT("M_GeneratorContextSpecBroken"), EAutomationExpectedErrorFlags::Contains, 0);
			const TValueOrError<void, FString> Saved = Run.SaveAll();

			if (TestTrue(TEXT("The run fails"), Saved.HasError()))
			{
				TestTrue(TEXT("It names the material"), Saved.GetError().Contains(TEXT("M_GeneratorContextSpecBroken")));
				TestTrue(TEXT("It names the platform"), Saved.GetError().Contains(LexToString(MaterialAssetWriter::ShaderPlatform)));
				TestTrue(TEXT("It quotes the compiler"), Saved.GetError().Contains(TEXT("append"), ESearchCase::IgnoreCase));
			}

			// The material's file is under the Generator's own folder:
			// a run that saved it anyway leaves no stray asset behind.
			const FString MaterialFile = FileOf(StageAssets::MaterialPath(TEXT("M_GeneratorContextSpecBroken")));
			TestFalse(TEXT("The run saved the texture written before the material"), IFileManager::Get().FileExists(*FileOf(Texture)));
			TestFalse(TEXT("The run saved the material"), IFileManager::Get().FileExists(*MaterialFile));
			IFileManager::Get().Delete(*MaterialFile, false, true, true);
		});
	});

	Describe(TEXT("SaveAll in two runs"), [this]() {
		It(TEXT("saves a mesh byte for byte the same"), [this]() {
			const FString Name = TEXT("SM_GeneratorContextSpec");
			const FString File = FileOf(Perihelion::StageAssets::MeshPath(Name));

			/**
			 * Writes a box as a mesh in a run, a failure being the test's error.
			 */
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

			/**
			 * Writes a grey texture of 4 by 4 texels in a run.
			 */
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

			/**
			 * Writes a map whose one actor holds an instanced mesh in a run.
			 */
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

	Describe(TEXT("ContentGuid"), [this]() {
		/**
		 * Curve metadata with curves added in the order given: a map, filled in that order.
		 */
		const auto Curves = [](const TArray<FName>& Names) {
			UAnimCurveMetaData* const Metadata = NewObject<UAnimCurveMetaData>(GetTransientPackage(), NAME_None, RF_Transient);
			IInterface_AnimCurveMetaData& Curves = *Metadata;

			for (const FName Name : Names)
			{
				Curves.AddCurveMetaData(Name, false);
			}

			return Metadata;
		};

		It(TEXT("is the same for the same content, however its maps were filled"), [this, Curves]() {
			TestEqual(TEXT("The GUID"), FGeneratorContext::ContentGuid(TEXT("Key"), {Curves({TEXT("Brow"), TEXT("Jaw")})}), FGeneratorContext::ContentGuid(TEXT("Key"), {Curves({TEXT("Jaw"), TEXT("Brow")})}));
		});

		It(TEXT("differs when the content differs, and when the key does"), [this, Curves]() {
			const FGuid Both = FGeneratorContext::ContentGuid(TEXT("Key"), {Curves({TEXT("Brow"), TEXT("Jaw")})});

			TestNotEqual(TEXT("The GUID of other content"), FGeneratorContext::ContentGuid(TEXT("Key"), {Curves({TEXT("Jaw")})}), Both);
			TestNotEqual(TEXT("The GUID of another key"), FGeneratorContext::ContentGuid(TEXT("Other"), {Curves({TEXT("Brow"), TEXT("Jaw")})}), Both);
		});
	});

	Describe(TEXT("EndStep"), [this]() {
		It(TEXT("fails, naming the step and each package, where the step loaded an asset from Content/ that no step of the run wrote"), [this]() {
			const FString Earlier = FString(SpecFolder) + TEXT("/M_Earlier");
			SaveAndUnload(Earlier);

			FGeneratorContext Run;
			Run.BeginStep(TEXT("Reader"));
			const UObject* const Loaded = LoadObject<UMaterial>(nullptr, *Perihelion::StageAssets::ObjectPath(Earlier), nullptr, LOAD_NoWarn | LOAD_Quiet);
			const TValueOrError<void, FString> Ended = Run.EndStep();

			TestNotNull(TEXT("The earlier run's material, loaded"), Loaded);
			TestEqual(
				TEXT("The failure"), Ended.HasError() ? Ended.GetError() : FString(), FString::Printf(TEXT("The step Reader read %s, which no step of this run wrote: name the step that writes it among Reader's needs (PERIHELION_GENERATOR_STEP)."), *Earlier));
		});

		It(TEXT("passes where the step read only what the run wrote, and checks no load after it ends"), [this]() {
			const FString Earlier = FString(SpecFolder) + TEXT("/M_Earlier");
			const FString Own = FString(SpecFolder) + TEXT("/M_Own");
			SaveAndUnload(Earlier);

			FGeneratorContext Run;
			Run.BeginStep(TEXT("Writer"));
			Run.NewAsset<UMaterial>(Own);
			const TValueOrError<void, FString> Written = Run.EndStep();
			Run.BeginStep(TEXT("Reader"));
			const UMaterial* const Found = Run.Find<UMaterial>(Own);
			const TValueOrError<void, FString> Read = Run.EndStep();
			const UObject* const Between = LoadObject<UMaterial>(nullptr, *Perihelion::StageAssets::ObjectPath(Earlier), nullptr, LOAD_NoWarn | LOAD_Quiet);
			Run.BeginStep(TEXT("Later"));
			const TValueOrError<void, FString> Later = Run.EndStep();

			TestNotNull(TEXT("The run's own material, found"), Found);
			TestNotNull(TEXT("The earlier run's material, loaded between the steps"), Between);
			TestFalse(Written.HasError() ? Written.GetError() : FString(TEXT("The writer fails")), Written.HasError());
			TestFalse(Read.HasError() ? Read.GetError() : FString(TEXT("The reader fails")), Read.HasError());
			TestFalse(Later.HasError() ? Later.GetError() : FString(TEXT("The step after the load fails")), Later.HasError());
		});
	});

	Describe(TEXT("WriteSavedList"), [this]() {
		It(TEXT("lists the files the run saved, by their paths below Content/, sorted"), [this]() {
			const FString List = FPaths::ProjectSavedDir() / TEXT("GeneratorContextSpec/Saved.txt");
			FGeneratorContext Run;
			Run.NewAsset<UMaterial>(FString(SpecFolder) + TEXT("/SM_Listed"));
			Run.NewAsset<UMaterial>(FString(SpecFolder) + TEXT("/Meshes/SM_Also"));
			TestFalse(TEXT("The run fails to save"), Run.SaveAll().HasError());

			const TValueOrError<void, FString> Written = Run.WriteSavedList(List);
			FString Text;
			FFileHelper::LoadFileToString(Text, *List);
			IFileManager::Get().DeleteDirectory(*FPaths::GetPath(List), false, true);

			TestFalse(Written.HasError() ? Written.GetError() : FString(TEXT("Fails")), Written.HasError());
			TestEqual(TEXT("The list"), Text, FString(TEXT("GeneratorContextSpec/Meshes/SM_Also.uasset\nGeneratorContextSpec/SM_Listed.uasset\n")));
		});
	});

	Describe(TEXT("RemoveUnsaved"), [this]() {
		It(TEXT("deletes a file an earlier run saved and recorded that the run did not save, and keeps those it did"), [this]() {
			const FString Stale = FString(SpecFolder) + TEXT("/SM_Stale");
			const FString Saved = FString(SpecFolder) + TEXT("/SM_Saved");

			{
				FGeneratorContext Earlier;
				Earlier.NewAsset<UMaterial>(Stale);
				TestFalse(TEXT("The earlier run fails to save"), Earlier.SaveAll().HasError());
				TestFalse(TEXT("The earlier run fails to record"), Earlier.RecordSaved(SpecFolder).HasError());
			}

			FGeneratorContext Run;
			Run.NewAsset<UMaterial>(Saved);
			TestFalse(TEXT("The run fails to save"), Run.SaveAll().HasError());

			const TValueOrError<void, FString> Removed = Run.RemoveUnsaved(SpecFolder);

			TestFalse(Removed.HasError() ? Removed.GetError() : FString(TEXT("Fails")), Removed.HasError());
			TestFalse(TEXT("The stale file is there"), IFileManager::Get().FileExists(*FileOf(Stale)));
			TestTrue(TEXT("The saved file is there"), IFileManager::Get().FileExists(*FileOf(Saved)));
		});

		It(TEXT("keeps a file under the folder that no run recorded, such as one put there by hand"), [this]() {
			// No asset by its name either: every engine that has the
			// project open reads those, and calls this one broken.
			const FString Planted = FPackageName::LongPackageNameToFilename(FString(SpecFolder) + TEXT("/Planted"), TEXT(".txt"));
			FFileHelper::SaveStringToFile(TEXT("planted"), *Planted);

			FGeneratorContext Run;
			Run.NewAsset<UMaterial>(FString(SpecFolder) + TEXT("/SM_Saved"));
			TestFalse(TEXT("The run fails to save"), Run.SaveAll().HasError());
			TestFalse(TEXT("Fails"), Run.RemoveUnsaved(SpecFolder).HasError());

			TestTrue(TEXT("The planted file is there"), IFileManager::Get().FileExists(*Planted));
		});

		It(TEXT("keeps a file the manifest names outside the folder"), [this]() {
			const FString Outside = FPackageName::LongPackageNameToFilename(FString(SpecFolder) + TEXT("Outside/Outside"), TEXT(".txt"));
			FFileHelper::SaveStringToFile(TEXT("outside"), *Outside);
			const FString Sibling = FPaths::GetPathLeaf(FPaths::GetPath(Outside));
			FFileHelper::SaveStringToFile(FString::Printf(TEXT("../%s/Outside.txt\n%s\n"), *Sibling, *Outside), *FGeneratorContext::ManifestOf(SpecFolder));

			FGeneratorContext Run;
			Run.NewAsset<UMaterial>(FString(SpecFolder) + TEXT("/SM_Saved"));
			TestFalse(TEXT("The run fails to save"), Run.SaveAll().HasError());
			TestFalse(TEXT("Fails"), Run.RemoveUnsaved(SpecFolder).HasError());

			TestTrue(TEXT("The file outside is there"), IFileManager::Get().FileExists(*Outside));
			IFileManager::Get().DeleteDirectory(*FPaths::GetPath(Outside), false, true);
		});

		It(TEXT("deletes what any earlier run recorded, a run of some steps adding to the record"), [this]() {
			const FString First = FString(SpecFolder) + TEXT("/SM_First");
			const FString Second = FString(SpecFolder) + TEXT("/Meshes/SM_Second");

			for (const FString& Package : {First, Second})
			{
				FGeneratorContext Earlier;
				Earlier.NewAsset<UMaterial>(Package);
				TestFalse(TEXT("The earlier run fails to save"), Earlier.SaveAll().HasError());
				TestFalse(TEXT("The earlier run fails to record"), Earlier.RecordSaved(SpecFolder).HasError());
			}

			const FGeneratorContext Run;
			TestFalse(TEXT("Fails"), Run.RemoveUnsaved(SpecFolder).HasError());

			TestFalse(TEXT("The first run's file is there"), IFileManager::Get().FileExists(*FileOf(First)));
			TestFalse(TEXT("The second run's file is there"), IFileManager::Get().FileExists(*FileOf(Second)));
		});

		It(TEXT("leaves the manifest naming the files the run saved, by their paths below the folder"), [this]() {
			FGeneratorContext Earlier;
			Earlier.NewAsset<UMaterial>(FString(SpecFolder) + TEXT("/SM_Gone"));
			TestFalse(TEXT("The earlier run fails to save"), Earlier.SaveAll().HasError());
			TestFalse(TEXT("The earlier run fails to record"), Earlier.RecordSaved(SpecFolder).HasError());

			FGeneratorContext Run;
			Run.NewAsset<UMaterial>(FString(SpecFolder) + TEXT("/Meshes/SM_Kept"));
			Run.NewAsset<UMaterial>(FString(SpecFolder) + TEXT("/SM_Also"));
			TestFalse(TEXT("The run fails to save"), Run.SaveAll().HasError());
			TestFalse(TEXT("Fails"), Run.RemoveUnsaved(SpecFolder).HasError());

			FString Manifest;
			FFileHelper::LoadFileToString(Manifest, *FGeneratorContext::ManifestOf(SpecFolder));
			TestEqual(TEXT("The manifest"), Manifest, FString(TEXT("Meshes/SM_Kept.uasset\nSM_Also.uasset\n")));
		});
	});
}

#endif
