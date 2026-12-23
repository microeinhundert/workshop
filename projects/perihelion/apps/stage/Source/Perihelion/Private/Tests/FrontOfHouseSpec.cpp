#include "Misc/AutomationTest.h"

#include "Crowd/CrowdLayout.h"
#include "Crowd/CrowdMotion.h"
#include "FrontOfHouse.h"
#include "VenueLayout.h"
#include "Views.h"

#if WITH_DEV_AUTOMATION_TESTS

namespace
{

	/**
	 * The front-of-house position against where an arena tour stands, the Views and the crowd round it. Positions are
	 * metres in the stage plan's frame.
	 */
	BEGIN_DEFINE_SPEC(FFrontOfHouseSpec, "Perihelion.FrontOfHouse", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)

	/**
	 * Where the position stands, and what it keeps clear of.
	 */
	void DescribePlace();

	/**
	 * Who works in it.
	 */
	void DescribeCrew();

	END_DEFINE_SPEC(FFrontOfHouseSpec)

	void FFrontOfHouseSpec::Define()
	{
		DescribePlace();
		DescribeCrew();
	}

	void FFrontOfHouseSpec::DescribePlace()
	{
		using namespace Perihelion;

		It(TEXT("stands on the centre line, 110 feet from the front of the stage, on the flat of the floor"), [this]() {
			const FBox Footprint = FrontOfHouse::Footprint();

			TestEqual(TEXT("Its middle across"), Footprint.GetCenter().X, 0.0, 1e-9);
			TestEqual(TEXT("From the stage to the mix"), FrontOfHouse::FrontZ - VenueLayout::ApronEdge, 33.5, 0.5);
			TestTrue(TEXT("Its back on the flat, before the rake"), Footprint.Max.Z < VenueLayout::RakeStart);
		});

		It(TEXT("never stands between a camera and the stage, nor in a camera's way, at any moment of the show"), [this]() {
			const FBox Footprint = FrontOfHouse::Footprint();

			for (int32 Index = 0; Index < ViewCount; ++Index)
			{
				for (int32 Moment = 0; Moment < 180; ++Moment)
				{
					const double Seconds = 0.5 * Moment;

					for (const int32 Act : {0, 5})
					{
						const FVector Camera = Views::At(static_cast<EPerihelionView>(Index), Act, Seconds, 0.0, 0.0, 0.0).Position;
						TestFalse(FString::Printf(TEXT("View %d's camera in it at %.1f s"), Index, Seconds), Footprint.IsInsideOrOn(Camera));
						TestTrue(FString::Printf(TEXT("View %d's camera before it, or over it, at %.1f s"), Index, Seconds), Camera.Z < Footprint.Min.Z || Camera.Y > 2.0 * Footprint.Max.Y);
					}
				}
			}
		});

		It(TEXT("is kept clear by the crowd, barriers and leaning room and all"), [this]() {
			const FBox Footprint = FrontOfHouse::Footprint();
			const TArray<CrowdLayout::FPerson> Crowd = CrowdLayout::Lay(2026, {1.80, 1.67});
			int32 Inside = 0;
			int32 Beside = 0;

			for (const CrowdLayout::FPerson& Person : Crowd)
			{
				Inside += Footprint.IsInsideOrOn(Person.Position) ? 1 : 0;
				Beside += Footprint.ExpandBy(FVector(1.0, 0.0, 1.0)).IsInsideOrOn(Person.Position) ? 1 : 0;
			}

			TestEqual(TEXT("People in it"), Inside, 0);
			TestTrue(FString::Printf(TEXT("%d people within a metre of it: the crowd closes round it"), Beside), Beside > 15);
		});

		It(TEXT("closes its barriers round the desks but for one section at the back, each held against the crowd outside"), [this]() {
			const TArray<FTransform> Barriers = FrontOfHouse::Barriers();
			const FVector Middle = FrontOfHouse::Footprint().GetCenter();
			TestEqual(TEXT("Sections"), Barriers.Num(), 19);

			for (const FTransform& Section : Barriers)
			{
				// A section's braced foot stands on its -z side.
				const FVector Outward = Section.TransformVectorNoScale(FVector::ZAxisVector);
				TestTrue(FString::Printf(TEXT("The section at %s"), *Section.GetTranslation().ToCompactString()), Outward.Dot(Section.GetTranslation() - FVector(Middle.X, 0.0, Middle.Z)) > 0.0);
			}
		});
	}

	void FFrontOfHouseSpec::DescribeCrew()
	{
		using namespace Perihelion;

		It(TEXT("has its crew of four at the desks, in black, on the floor and on the riser"), [this]() {
			const TArray<CrowdLayout::FPerson> Crew = CrowdLayout::Crew(2026, {1.80, 1.67});
			TestEqual(TEXT("People"), Crew.Num(), 4);

			for (const CrowdLayout::FPerson& Person : Crew)
			{
				TestTrue(TEXT("Inside the barriers"), FrontOfHouse::Footprint().IsInsideOrOn(Person.Position));
				TestEqual(TEXT("Their feet's height"), Person.Position.Y, Person.Position.Z > FrontOfHouse::RiserZ ? FrontOfHouse::RiserHeight : 0.0, 1e-9);
				TestFalse(TEXT("A phone up"), Person.bHoldsPhone);
				const double Eagerness = CrowdMotion::Character(CrowdMotion::TracksOf(MakeArrayView(&Person, 1))[0]).Eagerness;

				for (int32 Index = CrowdMotion::PhoneTracksPerBand; Index < CrowdMotion::TracksPerBand; ++Index)
				{
					const double Other = CrowdMotion::Character(CrowdMotion::BandOf(Person.Position.Z) * CrowdMotion::TracksPerBand + Index).Eagerness;
					TestTrue(FString::Printf(TEXT("As calm as anyone empty-handed round them, %.2f against %.2f"), Eagerness, Other), Eagerness <= Other);
				}

				TestTrue(TEXT("In black"), Person.Look[static_cast<int32>(EPerihelionCrowdLook::TopRed)] < 0.03f);
			}
		});
	}
}

#endif
