#include "Misc/AutomationTest.h"

#include "Crowd/PersonLife.h"

#if WITH_DEV_AUTOMATION_TESTS

/**
 * What a person near the lens does on their own: eyes and a head that a body could move, blinks as often as people
 * blink, and never in step with a neighbour.
 */
BEGIN_DEFINE_SPEC(FPersonLifeSpec, "Perihelion.PersonLife", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)

/**
 * The people the cases ask about.
 */
static constexpr int32 PeopleCount = 24;

/**
 * The frames a second the cases look at the show in.
 */
static constexpr int32 FramesPerSecond = 60;

/**
 * How long the show lasts, seconds.
 */
static constexpr int32 ShowSeconds = 90;

END_DEFINE_SPEC(FPersonLifeSpec)

void FPersonLifeSpec::Define()
{
	using namespace Perihelion;

	Describe(TEXT("A person near the lens"), [this]() {
		It(TEXT("blinks ten to twenty-five times a minute, as people at a show do"), [this]() {
			for (int32 Person = 0; Person < PeopleCount; ++Person)
			{
				int32 Blinks = 0;
				bool bWasShut = false;

				for (int32 Frame = 0; Frame < ShowSeconds * FramesPerSecond; ++Frame)
				{
					const bool bIsShut = PersonLife::At(Person, static_cast<double>(Frame) / FramesPerSecond, 0.0, 0.5).Lids > 0.9;
					Blinks += bIsShut && !bWasShut ? 1 : 0;
					bWasShut = bIsShut;
				}

				const double PerMinute = Blinks * 60.0 / ShowSeconds;
				TestTrue(FString::Printf(TEXT("Person %d blinks %.1f times a minute"), Person, PerMinute), PerMinute >= 10.0 && PerMinute <= 25.0);
			}
		});

		It(TEXT("turns the head and the eyes no farther and no faster than a neck does"), [this]() {
			for (int32 Person = 0; Person < PeopleCount; ++Person)
			{
				PersonLife::FMoment Before = PersonLife::At(Person, 0.0, 20.0, 0.7);

				for (int32 Frame = 1; Frame < ShowSeconds * FramesPerSecond; ++Frame)
				{
					const PersonLife::FMoment Now = PersonLife::At(Person, static_cast<double>(Frame) / FramesPerSecond, 20.0, 0.7);
					const double Speed = FMath::Abs(Now.HeadYaw - Before.HeadYaw) * FramesPerSecond;

					if (FMath::Abs(Now.HeadYaw) > 65.0 || FMath::Abs(Now.EyeYaw) > 35.0 || FMath::Abs(Now.HeadPitch) > 35.0 || Speed > 400.0)
					{
						AddError(FString::Printf(TEXT("Person %d at frame %d: head %.0f and %.0f degrees at %.0f a second, eyes %.0f"), Person, Frame, Now.HeadYaw, Now.HeadPitch, Speed, Now.EyeYaw));

						return;
					}

					Before = Now;
				}
			}
		});

		It(TEXT("looks at the stage most of the time"), [this]() {
			int32 OnStage = 0;
			int32 Asked = 0;

			for (int32 Person = 0; Person < PeopleCount; ++Person)
			{
				for (int32 Second = 0; Second < ShowSeconds; ++Second)
				{
					const PersonLife::FMoment Moment = PersonLife::At(Person, Second + 0.5, 0.0, 0.5);
					OnStage += FMath::Abs(Moment.HeadYaw + Moment.EyeYaw) < 30.0 ? 1 : 0;
					++Asked;
				}
			}

			TestTrue(FString::Printf(TEXT("%d of %d glances at the stage, at least three in four"), OnStage, Asked), OnStage * 4 >= Asked * 3);
		});

		It(TEXT("never moves in step with another"), [this]() {
			for (int32 Person = 0; Person + 1 < PeopleCount; ++Person)
			{
				double Apart = 0.0;

				for (int32 Second = 0; Second < ShowSeconds; ++Second)
				{
					Apart += FMath::Abs(PersonLife::At(Person, Second, 0.0, 0.5).HeadYaw - PersonLife::At(Person + 1, Second, 0.0, 0.5).HeadYaw) / ShowSeconds;
				}

				TestTrue(FString::Printf(TEXT("Heads %d and %d are %.1f degrees apart on average, over 3"), Person, Person + 1, Apart), Apart > 3.0);
			}
		});

		It(TEXT("opens the mouth only where the moment is loud"), [this]() {
			double Quiet = 0.0;
			double Loud = 0.0;

			for (int32 Person = 0; Person < PeopleCount; ++Person)
			{
				for (int32 Second = 0; Second < ShowSeconds; ++Second)
				{
					Quiet = FMath::Max(Quiet, PersonLife::At(Person, Second, 0.0, 0.2).Jaw);
					Loud = FMath::Max(Loud, PersonLife::At(Person, Second, 0.0, 1.0).Jaw);
				}
			}

			TestTrue(FString::Printf(TEXT("The widest mouth in a quiet moment is %.2f open, under a tenth"), Quiet), Quiet < 0.1);
			TestTrue(FString::Printf(TEXT("The widest in a loud one is %.2f, over half"), Loud), Loud > 0.5);
		});

		It(TEXT("does the same at the same moment"), [this]() {
			TestEqual(TEXT("The head's turn"), PersonLife::At(7, 33.25, 4.0, 0.6).HeadYaw, PersonLife::At(7, 33.25, 4.0, 0.6).HeadYaw);
		});
	});
}

#endif
