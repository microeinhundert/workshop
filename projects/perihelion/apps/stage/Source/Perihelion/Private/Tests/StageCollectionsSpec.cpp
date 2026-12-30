#include "Misc/AutomationTest.h"

#include "Engine/Engine.h"
#include "Engine/World.h"
#include "Materials/MaterialParameterCollection.h"
#include "Materials/MaterialParameterCollectionInstance.h"

#include "PerihelionStage.h"
#include "PlumeBlock.h"
#include "Score.h"
#include "StageAssets.h"
#include "StagePart.h"

#if WITH_DEV_AUTOMATION_TESTS

/**
 * The parameter collections the stage writes for its materials, over a run long
 * enough for the engine to collect its garbage, which a game does about every minute.
 */
BEGIN_DEFINE_SPEC(FStageCollectionsSpec, "Perihelion.StageCollections", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)

private:
/**
 * The world the stage stands in while a test runs.
 */
UWorld* World = nullptr;

/**
 * The stage.
 */
APerihelionStage* Stage = nullptr;

/**
 * A collection as the Generator wrote it, held by nobody here.
 */
static TWeakObjectPtr<UMaterialParameterCollection> Written(const TCHAR* const Name)
{
	const FString Path = Perihelion::StageAssets::ObjectPath(Perihelion::StageAssets::MaterialPath(Name));

	return LoadObject<UMaterialParameterCollection>(nullptr, *Path, nullptr, LOAD_NoWarn | LOAD_Quiet);
}

/**
 * Collects garbage as a game does: an asset stays only where something holds it. An editor, which runs the tests, would
 * keep every asset it has loaded (`GARBAGE_COLLECTION_KEEPFLAGS`).
 */
static void CollectAsAGameDoes()
{
	CollectGarbage(RF_NoFlags);
}

/**
 * Shows every part of the stage a moment of the score, as its tick does.
 */
void ShowAt(const double Seconds) const
{
	const Perihelion::FShowFrame Frame = Perihelion::Score::FrameAt(Seconds);

	for (UPerihelionStagePart* const Part : TInlineComponentArray<UPerihelionStagePart*>(Stage))
	{
		Part->ShowFrame(Frame);
	}
}

END_DEFINE_SPEC(FStageCollectionsSpec)

void FStageCollectionsSpec::Define()
{
	using namespace Perihelion;

	Describe(TEXT("The collections the stage writes"), [this]() {
		BeforeEach([this]() {
			World = UWorld::CreateWorld(EWorldType::Game, false, TEXT("StageCollectionsSpec"));
			GEngine->CreateNewWorldContext(EWorldType::Game).SetCurrentWorld(World);
			World->InitializeActorsForPlay(FURL());
			Stage = World->SpawnActor<APerihelionStage>();
			Stage->DispatchBeginPlay();
		});

		AfterEach([this]() {
			// Ends its play, which gives back its routes and its camera before the world goes.
			Stage->Destroy();
			GEngine->DestroyWorldContext(World);
			World->DestroyWorld(false);
			World = nullptr;
			Stage = nullptr;
		});

		It(TEXT("still take a jet's plume once the engine has collected its garbage"), [this]() {
			const TWeakObjectPtr<UMaterialParameterCollection> Plumes = Written(PlumeBlock::Collection);
			TestTrue(TEXT("the plumes' collection, as the Generator writes it"), Plumes.IsValid());
			ShowAt(61.0);
			CollectAsAGameDoes();

			// Writing into an instance whose collection is gone stops the engine, and every test with it.
			if (!TestTrue(TEXT("the stage holds the plumes' collection"), Plumes.IsValid()))
			{
				return;
			}

			ShowAt(61.1);
			float Count = -1.0f;
			World->GetParameterCollectionInstance(Plumes.Get())->GetScalarParameterValue(PlumeBlock::Count, Count);
			TestEqual(TEXT("plumes in act 4's blast"), Count, 6.0f);
		});

		It(TEXT("still take the show's state once the engine has collected its garbage"), [this]() {
			const TWeakObjectPtr<UMaterialParameterCollection> Show = Written(StageAssets::ShowCollection);
			TestTrue(TEXT("the show's collection, as the Generator writes it"), Show.IsValid());
			CollectAsAGameDoes();
			TestTrue(TEXT("the stage holds the show's collection"), Show.IsValid());
		});
	});
}

#endif
