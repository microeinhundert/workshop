#include "PerihelionStage.h"

#include "Components/SceneComponent.h"

#include "ShowParameters.h"
#include "Stage/StagePartClasses.h"
#include "StagePart.h"

APerihelionStage::APerihelionStage()
{
	PrimaryActorTick.bCanEverTick = true;
	PrimaryActorTick.bStartWithTickEnabled = true;

	SetRootComponent(CreateDefaultSubobject<USceneComponent>(TEXT("Root")));

	for (UClass* const PartClass : Perihelion::StagePartClasses::Discover())
	{
		UPerihelionStagePart* const Part = CastChecked<UPerihelionStagePart>(CreateDefaultSubobject(PartClass->GetFName(), UPerihelionStagePart::StaticClass(), PartClass, true, false));
		Part->SetupAttachment(GetRootComponent());
		Parts.Add(Part);
	}
}

void APerihelionStage::OnConstruction(const FTransform& Transform)
{
	Super::OnConstruction(Transform);

	for (UPerihelionStagePart* const Part : Parts)
	{
		Part->Assemble();
	}
}

void APerihelionStage::Tick(const float DeltaSeconds)
{
	Super::Tick(DeltaSeconds);

	if (UWorld* const World = GetWorld())
	{
		Perihelion::ShowParameters::PushToCollection(*World, Frame.Show);
	}

	for (UPerihelionStagePart* const Part : Parts)
	{
		Part->ApplyFrame(Frame);
	}
}

TConstArrayView<TObjectPtr<UPerihelionStagePart>> APerihelionStage::GetParts() const
{
	return Parts;
}
