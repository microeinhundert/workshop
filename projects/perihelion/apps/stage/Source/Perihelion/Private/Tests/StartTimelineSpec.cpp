#include "Misc/AutomationTest.h"

#include "Reporting/StartTimeline.h"

#if WITH_DEV_AUTOMATION_TESTS

/**
 * The parts the trace of the stage's start is made of.
 */
BEGIN_DEFINE_SPEC(FStartTimelineSpec, "Perihelion.StartTimeline", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)
END_DEFINE_SPEC(FStartTimelineSpec)

void FStartTimelineSpec::Define()
{
	using namespace Perihelion;

	It(TEXT("has a part from each moment to the next, with no gap between them"), [this]() {
		FStartTimeline Timeline;

		for (int32 Index = 0; Index < static_cast<int32>(EStartMoment::Count); ++Index)
		{
			Timeline.Note(static_cast<EStartMoment>(Index), 100.0 + Index);
		}

		const TArray<FStartPart> Parts = Timeline.Parts();
		TestEqual(TEXT("Parts"), Parts.Num(), static_cast<int32>(EStartMoment::Count) - 1);

		for (int32 Index = 0; Index < Parts.Num(); ++Index)
		{
			TestEqual(TEXT("Its beginning"), Parts[Index].Beginning, 100.0 + Index);
			TestEqual(TEXT("Its end"), Parts[Index].End, 101.0 + Index);
		}
	});

	It(TEXT("joins the time of a moment nobody noted to the part before it"), [this]() {
		FStartTimeline Timeline;
		Timeline.Note(EStartMoment::Process, 1.0);
		Timeline.Note(EStartMoment::MapOpened, 4.0);
		Timeline.Note(EStartMoment::Ready, 9.0);
		const TArray<FStartPart> Parts = Timeline.Parts();

		if (TestEqual(TEXT("Parts"), Parts.Num(), 2))
		{
			TestEqual(TEXT("The first part's end"), Parts[0].End, 4.0);
			TestEqual(TEXT("The second part's work"), FString(Parts[1].Operation), TEXT("map.load"));
			TestEqual(TEXT("The second part's end"), Parts[1].End, 9.0);
		}
	});

	It(TEXT("counts the first time a moment passes, as a map that is opened again passes it twice"), [this]() {
		FStartTimeline Timeline;
		Timeline.Note(EStartMoment::MapOpened, 4.0);
		Timeline.Note(EStartMoment::MapOpened, 50.0);
		Timeline.Note(EStartMoment::Ready, 9.0);
		const TArray<FStartPart> Parts = Timeline.Parts();

		TestTrue(TEXT("The beginning"), Parts.Num() == 1 && Parts[0].Beginning == 4.0);
	});
}

#endif
