#include "Reporting/PerihelionReporting.h"

#include "CoreGlobals.h"
#include "Engine/World.h"
#include "EngineUtils.h"
#include "HAL/PlatformTime.h"
#include "Misc/App.h"
#include "Misc/CoreDelegates.h"
#include "UObject/UObjectGlobals.h"

#include "PerihelionStage.h"
#include "Reporting/Reporter.h"
#include "Reporting/StartTimeline.h"
#include "StageMoment.h"

namespace
{
	/**
	 * How many seconds pass between two looks at what the stage shows, by which a report may be out.
	 */
	constexpr float SecondsPerMoment = 1.0f;

	/**
	 * Notes that the start passes a moment now.
	 */
	void Pass(const Perihelion::EStartMoment Moment)
	{
		Perihelion::FStartTimeline::OfThisProcess().Note(Moment, FPlatformTime::Seconds());
	}
}

bool UPerihelionReporting::ShouldCreateSubsystem(UObject* const Outer) const
{
	return Super::ShouldCreateSubsystem(Outer) && FApp::IsGame() && !GIsEditor && !IsRunningCommandlet();
}

void UPerihelionReporting::Initialize(FSubsystemCollectionBase& Collection)
{
	using namespace Perihelion;

	Super::Initialize(Collection);

	if (FApp::IsUnattended() || GIsAutomationTesting)
	{
		return;
	}

	FStartTimeline::OfThisProcess().Note(EStartMoment::Process, GStartTime);
	Pass(EStartMoment::Loaded);
	Reporter = MakeShareable(IReporter::Start(Collection).Release());

	if (!Reporter.IsValid())
	{
		return;
	}

	FCoreDelegates::GetOnPostEngineInit().AddWeakLambda(this, []() {
		Pass(EStartMoment::Started);
	});
	FCoreUObjectDelegates::PreLoadMap.AddWeakLambda(this, [](const FString&) {
		Pass(EStartMoment::MapOpened);
	});
	FCoreUObjectDelegates::PostLoadMapWithWorld.AddUObject(this, &UPerihelionReporting::Follow);
	FCoreDelegates::OnEndFrame.AddUObject(this, &UPerihelionReporting::FinishStart);
	MomentTicker = FTSTicker::GetCoreTicker().AddTicker(FTickerDelegate::CreateUObject(this, &UPerihelionReporting::NoteMoment), SecondsPerMoment);
}

void UPerihelionReporting::Deinitialize()
{
	FCoreDelegates::GetOnPostEngineInit().RemoveAll(this);
	FCoreUObjectDelegates::PreLoadMap.RemoveAll(this);
	FCoreUObjectDelegates::PostLoadMapWithWorld.RemoveAll(this);
	FCoreDelegates::OnEndFrame.RemoveAll(this);
	FTSTicker::RemoveTicker(MomentTicker);
	Reporter.Reset();

	Super::Deinitialize();
}

void UPerihelionReporting::Follow(UWorld* const World)
{
	// A map that failed to load has no world.
	if (!World)
	{
		return;
	}

	if (const TActorIterator<APerihelionStage> Found(World); Found)
	{
		Stage = *Found;
		Pass(Perihelion::EStartMoment::MapLoaded);
		NoteMoment(0.0f);
	}
}

void UPerihelionReporting::FinishStart()
{
	if (!Stage.IsValid())
	{
		return;
	}

	Pass(Perihelion::EStartMoment::Ready);
	FCoreDelegates::OnEndFrame.RemoveAll(this);
	Reporter->ReportStart(Perihelion::FStartTimeline::OfThisProcess());
}

bool UPerihelionReporting::NoteMoment(const float /*DeltaSeconds*/)
{
	if (Stage.IsValid())
	{
		Reporter->SetMoment(Stage->Moment());
	}

	return true;
}
