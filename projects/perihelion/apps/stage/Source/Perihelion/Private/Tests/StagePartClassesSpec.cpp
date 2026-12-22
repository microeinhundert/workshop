#include "Misc/AutomationTest.h"

#include "Components/BoxComponent.h"
#include "Components/SceneComponent.h"
#include "Components/StaticMeshComponent.h"

#include "Stage/StagePartClasses.h"
#include "StagePart.h"

#if WITH_DEV_AUTOMATION_TESTS

/**
 * Which of the stage part classes the engine finds the stage actor makes components of, and in what order.
 */
BEGIN_DEFINE_SPEC(FStagePartClassesSpec, "Perihelion.StagePartClasses", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)
END_DEFINE_SPEC(FStagePartClassesSpec)

void FStagePartClassesSpec::Define()
{
	Describe(TEXT("Select"), [this]() {
		It(TEXT("leaves out an abstract class"), [this]() {
			const TArray<UClass*> Selected = Perihelion::StagePartClasses::Select({UPerihelionStagePart::StaticClass(), USceneComponent::StaticClass()});

			TestEqual(TEXT("Selected"), Selected, TArray<UClass*>{USceneComponent::StaticClass()});
		});

		It(TEXT("orders the classes by name, whatever order they come in"), [this]() {
			const TArray<UClass*> Selected = Perihelion::StagePartClasses::Select({UStaticMeshComponent::StaticClass(), USceneComponent::StaticClass(), UBoxComponent::StaticClass()});

			TestEqual(TEXT("Selected"), Selected, TArray<UClass*>{UBoxComponent::StaticClass(), USceneComponent::StaticClass(), UStaticMeshComponent::StaticClass()});
		});
	});
}

#endif
