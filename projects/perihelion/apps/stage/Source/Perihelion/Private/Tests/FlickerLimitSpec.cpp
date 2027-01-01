#include "Misc/AutomationTest.h"

#include "Algo/BinarySearch.h"
#include "Algo/MinElement.h"

#include "Flash.h"
#include "Stage/FlashCount.h"
#include "Stage/FlickerLimit.h"
#include "Tests/MostWithin.h"

#if WITH_DEV_AUTOMATION_TESTS

namespace
{
	using namespace Perihelion;

	/**
	 * The step the limit is played in here, seconds: a lighting desk sends its levels 44 times a second.
	 */
	constexpr double DeskStep = 1.0 / 44.0;

	/**
	 * How many equal sources the room of these specs has.
	 */
	constexpr int32 SourceCount = 100;

	/**
	 * How long a flash of these specs lasts at most, seconds.
	 */
	constexpr double FlashSeconds = 0.05;

	/**
	 * What a source does over the time of a spec: whether it is lit at a moment, and since when.
	 */
	using FProgram = TFunctionRef<FFlickerLimit::FSource(int32 Source, double Seconds)>;

	/**
	 * A source of the room as it flashes evenly at a rate from a moment on, for a
	 * quarter of the time at most, so that the desk's steps see it dark between.
	 */
	FFlickerLimit::FSource Flashing(const double Rate, const double From, const double Seconds)
	{
		const double Cycle = FMath::FloorToDouble((Seconds - From) * Rate + 1e-9);
		const double Began = From + Cycle / Rate;
		const bool bIsLit = Cycle >= 0.0 && Seconds - Began < FMath::Min(FlashSeconds, 0.25 / Rate) + DeskStep - 1e-9;

		return {.Light = bIsLit ? 1.0 / SourceCount : 0.0, .BeganAt = Cycle >= 0.0 ? TOptional<FDeviceSeconds>(FDeviceSeconds(Began)) : TOptional<FDeviceSeconds>()};
	}

	/**
	 * What the room played of a program.
	 */
	struct FRoom
	{
		/**
		 * The room's light at each step.
		 */
		TArray<double> Light;

		/**
		 * The moments a flash of it began, seconds: a rise by half the room's most light.
		 */
		TArray<double> Flashes;

		/**
		 * How many flashes were left out.
		 */
		int32 LeftOut = 0;
	};

	/**
	 * Plays a program through a limit for a time, the devices' clock at a speed.
	 */
	FRoom Play(const double Seconds, const FProgram& Program, const double Rise = 0.5, const double DeviceSpeed = 1.0)
	{
		FFlickerLimit Limit;
		FRoom Room;
		TArray<FFlickerLimit::FSource> Asked;
		Asked.SetNum(SourceCount);

		for (int32 Step = 0; Step * DeskStep / DeviceSpeed < Seconds; ++Step)
		{
			const double Now = Step * DeskStep;

			for (int32 Source = 0; Source < SourceCount; ++Source)
			{
				Asked[Source] = Program(Source, Now);
			}

			Limit.Play({.DeviceSeconds = FDeviceSeconds(Now), .WorldSeconds = DeskStep / DeviceSpeed, .DeviceSpeed = DeviceSpeed}, Asked);

			double Light = 0.0;

			for (int32 Source = 0; Source < SourceCount; ++Source)
			{
				Light += Asked[Source].Light * Limit.Passed(Source);
			}

			if (!Room.Light.IsEmpty() && Room.Light.Last() < Rise && Light >= Rise)
			{
				Room.Flashes.Add(Now / DeviceSpeed);
			}

			Room.Light.Add(Light);
		}

		Room.LeftOut = Limit.HeldBack();

		return Room;
	}

	/**
	 * The most steps of the desk that a rise of the light may take to be a flash.
	 */
	const int32 RiseSteps = FMath::FloorToInt32(FlashLimits::LeastSeconds / DeskStep);

	/**
	 * The step at which the light of a top had last risen by a swing, looking back from it; none where it took
	 * too long. A rise without a halt that is no longer than one may take is one flash, from its first swing on.
	 */
	TOptional<int32> RoseTo(const TConstArrayView<double> Light, const int32 Top)
	{
		/**
		 * The first step after one at which the light is a swing brighter than at that.
		 */
		const auto SwingAfter = [&Light](const int32 From) {
			int32 Step = From;

			while (Light[Step] - Light[From] < FFlashCount::Swing)
			{
				++Step;
			}

			return Step;
		};

		int32 Foot = Top;
		int32 Below = Top;

		while (Foot > 0 && Light[Foot - 1] < Light[Foot])
		{
			--Foot;
		}

		if (Light[Top] - Light[Foot] >= FFlashCount::Swing && Top - SwingAfter(Foot) <= RiseSteps)
		{
			return SwingAfter(Foot);
		}

		while (Below >= 0 && Light[Top] - Light[Below] < FFlashCount::Swing)
		{
			--Below;
		}

		return Below >= 0 && Top - Below <= RiseSteps ? SwingAfter(Below) : TOptional<int32>();
	}

	/**
	 * When a light flashed, step by step, seconds, and how soon at the least it rose by a swing after the last rise of
	 * the flash before. Read off its turns afterwards, so that it knows nothing of how the limit follows it.
	 */
	TPair<TArray<double>, double> FlashesIn(const TConstArrayView<double> Light)
	{
		TPair<TArray<double>, double> Found(TArray<double>(), 1.0);
		TOptional<int32> Rose;
		TOptional<int32> Fell(0);
		int32 Top = 0;

		for (int32 Step = 1; Step < Light.Num(); ++Step)
		{
			if (!Fell)
			{
				Top = Light[Step] > Light[Top] ? Step : Top;

				if (Light[Step] <= Light[Top] - FFlashCount::Swing)
				{
					Rose = RoseTo(Light, Top);
					Fell = Step;
				}

				continue;
			}

			const int32 From = FMath::Max(*Fell, Step - RiseSteps);

			if (Step > From && Light[Step] - *Algo::MinElement(Light.Slice(From, Step - From)) >= FFlashCount::Swing)
			{
				Found.Key.Add(Step * DeskStep);
				Found.Value = Rose ? FMath::Min(Found.Value, (Step - *Rose) * DeskStep) : Found.Value;
				Top = Step;
				Fell.Reset();
			}
		}

		return Found;
	}

	/**
	 * What each of some groups of one source played, step by step, of the light it was asked for at each moment.
	 */
	TArray<TArray<double>> Grouped(const double Seconds, const int32 GroupCount, const TFunctionRef<double(int32 Group, double Seconds)>& Program)
	{
		FFlickerLimit Limit;
		TArray<TArray<double>> Lights;
		Lights.SetNum(GroupCount);

		for (int32 Step = 0; Step * DeskStep < Seconds; ++Step)
		{
			TArray<FFlickerLimit::FSource> Asked;

			for (int32 Group = 0; Group < GroupCount; ++Group)
			{
				Asked.Add({.Light = Program(Group, Step * DeskStep), .Group = Group});
			}

			Limit.Play({.DeviceSeconds = FDeviceSeconds(Step * DeskStep), .WorldSeconds = DeskStep}, Asked);

			for (int32 Group = 0; Group < GroupCount; ++Group)
			{
				Lights[Group].Add(Asked[Group].Light * Limit.Passed(Group));
			}
		}

		return Lights;
	}

	/**
	 * The moments a light that is on or off came on, seconds.
	 */
	TArray<double> RisesOf(const TConstArrayView<double> Lights)
	{
		TArray<double> Rises;

		for (int32 Step = 1; Step < Lights.Num(); ++Step)
		{
			if (Lights[Step - 1] <= 0.0 && Lights[Step] > 0.0)
			{
				Rises.Add(Step * DeskStep);
			}
		}

		return Rises;
	}

	/**
	 * The least time between the beginnings of two flashes, seconds.
	 */
	double LeastApart(const TConstArrayView<double> Flashes)
	{
		double Least = TNumericLimits<double>::Max();

		for (int32 Next = 1; Next < Flashes.Num(); ++Next)
		{
			Least = FMath::Min(Least, Flashes[Next] - Flashes[Next - 1]);
		}

		return Least;
	}
}

/**
 * The limit on flicker by itself: what it leaves of a room that
 * asks for more than `FlashLimits` allow, and what it lets pass.
 */
BEGIN_DEFINE_SPEC(FFlickerLimitSpec, "Perihelion.FlickerLimit", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)
END_DEFINE_SPEC(FFlickerLimitSpec)

void FFlickerLimitSpec::Define()
{
	Describe(TEXT("a room that flashes in step"), [this]() {
		for (const double Rate : {4.0, 10.0, 16.0, 20.0})
		{
			It(FString::Printf(TEXT("plays three flashes in any second and eleven in any five of the %.0f a second it is asked for, 334 ms apart and more"), Rate), [this, Rate]() {
				const FRoom Room = Play(12.0, [Rate](int32 /*Source*/, const double Seconds) {
					return Flashing(Rate, 1.0, Seconds);
				});

				TestTrue(FString::Printf(TEXT("%d in a second"), MostWithin(Room.Flashes, 1.0)), MostWithin(Room.Flashes, 1.0) <= 3);
				// A flash is played or left out whole, so those played are a whole number of the asked ones apart.
				const double Apart = FMath::CeilToDouble(FlashLimits::LeastSeconds * Rate) / Rate;
				TestEqual(TEXT("In any five seconds"), MostWithin(Room.Flashes, 5.0), FMath::Min(FlashLimits::MostInFiveSeconds, FMath::CeilToInt32(5.0 / Apart)));
				TestTrue(FString::Printf(TEXT("%.3f s apart"), LeastApart(Room.Flashes)), LeastApart(Room.Flashes) >= 0.334 - DeskStep);
				TestTrue(TEXT("Some were left out"), Room.LeftOut > 0);
			});
		}

		It(TEXT("plays the first flash as it is asked for, and those it leaves on the beat they were asked for"), [this]() {
			const FRoom Room = Play(4.0, [](int32 /*Source*/, const double Seconds) {
				return Flashing(10.0, 1.0, Seconds);
			});

			if (TestTrue(TEXT("There are flashes"), Room.Flashes.Num() >= 3))
			{
				TestEqual(TEXT("The first"), Room.Flashes[0], 1.0, DeskStep);
				TestEqual(TEXT("The second, on the fourth beat after"), Room.Flashes[1], 1.4, DeskStep);
				TestEqual(TEXT("The third"), Room.Flashes[2], 1.8, DeskStep);
			}
		});

		It(TEXT("leaves a flash out whole: the room is dark for as long as it lasts"), [this]() {
			const FRoom Room = Play(2.0, [](int32 /*Source*/, const double Seconds) {
				return Flashing(4.0, 1.0, Seconds);
			});

			for (int32 Step = FMath::RoundToInt32(1.2 / DeskStep); Step < FMath::RoundToInt32(1.45 / DeskStep); ++Step)
			{
				TestEqual(FString::Printf(TEXT("The room's light at %.2f s"), Step * DeskStep), Room.Light[Step], 0.0, 1e-9);
			}
		});

		It(TEXT("plays every flash of one a second"), [this]() {
			const FRoom Room = Play(12.0, [](int32 /*Source*/, const double Seconds) {
				return Flashing(1.0, 1.0, Seconds);
			});

			TestEqual(TEXT("Flashes"), Room.Flashes.Num(), 11);
			TestEqual(TEXT("Left out"), Room.LeftOut, 0);
		});

		It(TEXT("plays a flash on every beat at 128 BPM for a whole minute, and of one on every half beat only those on the beat"), [this]() {
			const double BeatsASecond = 128.0 / 60.0;
			const FRoom OnTheBeat = Play(61.0, [BeatsASecond](int32 /*Source*/, const double Seconds) {
				return Flashing(BeatsASecond, 1.0, Seconds);
			});
			const FRoom OnTheHalf = Play(61.0, [BeatsASecond](int32 /*Source*/, const double Seconds) {
				return Flashing(2.0 * BeatsASecond, 1.0, Seconds);
			});

			TestEqual(TEXT("Flashes on the beat"), OnTheBeat.Flashes.Num(), 128);
			TestEqual(TEXT("Left out on the beat"), OnTheBeat.LeftOut, 0);
			TestEqual(TEXT("In any five seconds on the beat"), MostWithin(OnTheBeat.Flashes, 5.0), FlashLimits::MostInFiveSeconds);
			TestEqual(TEXT("Flashes on the half beat"), OnTheHalf.Flashes.Num(), 128);
			TestEqual(TEXT("Left out on the half beat"), OnTheHalf.LeftOut, 128);
			TestTrue(FString::Printf(TEXT("%d in a second on the half beat"), MostWithin(OnTheHalf.Flashes, 1.0)), MostWithin(OnTheHalf.Flashes, 1.0) <= FlashLimits::MostASecond);
		});

		It(TEXT("counts the world's seconds, however fast the devices' clock runs"), [this]() {
			const FRoom Room = Play(6.0, [](int32 /*Source*/, const double Seconds) {
				return Flashing(2.0, 1.0, Seconds);
			}, 0.5, 4.0);

			TestTrue(FString::Printf(TEXT("%.3f s apart"), LeastApart(Room.Flashes)), LeastApart(Room.Flashes) >= 0.334 - DeskStep);
			TestTrue(TEXT("Some were left out"), Room.LeftOut > 0);
		});
	});

	Describe(TEXT("a room whose parts flash in turn"), [this]() {
		It(TEXT("counts two halves out of step as one room"), [this]() {
			const FRoom Room = Play(3.0, [](const int32 Source, const double Seconds) {
				return Flashing(2.5, Source % 2 == 0 ? 1.0 : 1.2, Seconds);
			}, 0.4);

			TestTrue(FString::Printf(TEXT("%d in a second"), MostWithin(Room.Flashes, 1.0)), MostWithin(Room.Flashes, 1.0) <= 3);
			TestTrue(FString::Printf(TEXT("%.3f s apart"), LeastApart(Room.Flashes)), LeastApart(Room.Flashes) >= 0.334 - DeskStep);
		});

		It(TEXT("counts the first flash over a light that has come up to stay"), [this]() {
			const FRoom Room = Play(5.0, [](const int32 Source, const double Seconds) {
				return Source < 30 ? FFlickerLimit::FSource{.Light = Seconds >= 1.0 ? 1.0 / SourceCount : 0.0} : Flashing(5.0, 2.0, Seconds);
			}, 0.6);

			TestTrue(TEXT("It flashes"), Room.Flashes.Num() >= 3);
			TestTrue(FString::Printf(TEXT("%.3f s apart"), LeastApart(Room.Flashes)), LeastApart(Room.Flashes) >= 0.334 - DeskStep);
		});

		It(TEXT("counts a flash that brightens in two steps from the second"), [this]() {
			const FRoom Room = Play(4.0, [](const int32 Source, const double Seconds) {
				return Source < 30 ? FFlickerLimit::FSource{.Light = Seconds >= 1.0 && Seconds < 1.3 ? 1.0 / SourceCount : 0.0, .BeganAt = FDeviceSeconds(1.0)} : Flashing(5.0, 1.2, Seconds);
			}, 0.6);

			TestTrue(TEXT("It flashes"), Room.Flashes.Num() >= 3);
			TestTrue(FString::Printf(TEXT("%.3f s apart"), LeastApart(Room.Flashes)), LeastApart(Room.Flashes) >= 0.334 - DeskStep);
		});

		It(TEXT("lets a room come up part after part, a tenth of it and more on every beat"), [this]() {
			const FRoom Room = Play(6.0, [](const int32 Source, const double Seconds) {
				const int32 Part = Source / 12;

				return FFlickerLimit::FSource{.Light = Seconds >= 1.0 + 0.47 * Part ? 1.0 / SourceCount : 0.0};
			});

			TestEqual(TEXT("Left out"), Room.LeftOut, 0);
			TestEqual(TEXT("All of it is lit"), Room.Light.Last(), 1.0, 1e-9);
		});

		It(TEXT("lets a chase of single lights pass however fast it runs"), [this]() {
			const FRoom Room = Play(4.0, [](const int32 Source, const double Seconds) {
				return Flashing(1.0, 1.0 + 0.01 * Source, Seconds);
			});

			TestEqual(TEXT("Left out"), Room.LeftOut, 0);
			TestTrue(TEXT("It was lit"), FMath::Max(Room.Light) > 0.02);
		});

		It(TEXT("lets one light of the hundred flash twenty times a second"), [this]() {
			const FRoom Room = Play(4.0, [](const int32 Source, const double Seconds) {
				return Source == 0 ? Flashing(20.0, 1.0, Seconds) : FFlickerLimit::FSource();
			});

			TestEqual(TEXT("Left out"), Room.LeftOut, 0);
		});
	});

	Describe(TEXT("groups that are switched on and off ten times a second"), [this]() {
		/**
		 * Whether a source that flashes in one half of each round, or in the other, is lit.
		 */
		const auto IsLit = [](const double Seconds, const bool bIsFirstHalf) {
			return (FMath::Frac(Seconds * 10.0 + 1e-6) < 0.5) == bIsFirstHalf;
		};

		It(TEXT("are held each by itself where one flashes against another and the room's light stays as it is"), [this, IsLit]() {
			const TArray<TArray<double>> Lights = Grouped(12.0, 2, [IsLit](const int32 Group, const double Seconds) {
				return IsLit(Seconds, Group == 0) ? 0.5 : 0.0;
			});

			for (int32 Group = 0; Group < Lights.Num(); ++Group)
			{
				const TArray<double> Flashes = RisesOf(Lights[Group]);
				TestTrue(FString::Printf(TEXT("Group %d: %d in a second"), Group, MostWithin(Flashes, 1.0)), MostWithin(Flashes, 1.0) <= 3);
				TestTrue(FString::Printf(TEXT("Group %d: %d in five"), Group, MostWithin(Flashes, 5.0)), Flashes.Num() >= 3 && MostWithin(Flashes, 5.0) <= FlashLimits::MostInFiveSeconds);
			}
		});

		It(TEXT("are held where two that are too small to flash by themselves do so together against two others"), [this, IsLit]() {
			const TArray<TArray<double>> Lights = Grouped(12.0, 4, [IsLit](const int32 Group, const double Seconds) {
				return IsLit(Seconds, Group < 2) ? 0.06 : 0.0;
			});
			TArray<double> Together;

			for (int32 Step = 0; Step < Lights[0].Num(); ++Step)
			{
				Together.Add(Lights[0][Step] + Lights[1][Step]);
			}

			const TArray<double> Flashes = RisesOf(Together);
			TestTrue(FString::Printf(TEXT("%d in a second"), MostWithin(Flashes, 1.0)), MostWithin(Flashes, 1.0) <= 3);
			TestTrue(FString::Printf(TEXT("%d in five"), MostWithin(Flashes, 5.0)), Flashes.Num() >= 3 && MostWithin(Flashes, 5.0) <= FlashLimits::MostInFiveSeconds);
		});

		It(TEXT("leave a group that burns as it is, and one that brightens slowly"), [this, IsLit]() {
			/**
			 * What each group is asked for: the first flashes, the second burns and the third brightens slowly.
			 */
			const auto Program = [IsLit](const int32 Group, const double Seconds) {
				const double Asked[] = {IsLit(Seconds, true) ? 0.3 : 0.0, 0.3, 0.004 * Seconds};

				return Asked[Group];
			};
			const TArray<TArray<double>> Lights = Grouped(6.0, 3, Program);

			for (int32 Step = 0; Step < Lights[0].Num(); ++Step)
			{
				if (Lights[1][Step] != Program(1, Step * DeskStep))
				{
					AddError(FString::Printf(TEXT("The one that burns gave %.3f at %.2f s"), Lights[1][Step], Step * DeskStep));
					return;
				}
			}

			TestTrue(TEXT("The first was held"), RisesOf(Lights[0]).Num() < 20);
			TestEqual(TEXT("The slow one in the end"), Lights[2].Last(), Program(2, (Lights[2].Num() - 1) * DeskStep), 1e-3);
		});

		It(TEXT("pass where all of a group is less than a flash"), [this, IsLit]() {
			const TArray<TArray<double>> Lights = Grouped(6.0, 2, [IsLit](const int32 Group, const double Seconds) {
				return Group == 0 && IsLit(Seconds, true) ? 0.09 : 0.0;
			});

			TestTrue(TEXT("Every one"), RisesOf(Lights[0]).Num() >= 58);
		});
	});

	Describe(TEXT("lights that are switched"), [this]() {
		It(TEXT("holds a room that is switched on and off ten times a second to the same count"), [this]() {
			const FRoom Room = Play(12.0, [](int32 /*Source*/, const double Seconds) {
				return FFlickerLimit::FSource{.Light = FMath::Frac(Seconds * 10.0) < 0.5 ? 1.0 / SourceCount : 0.0};
			});

			TestTrue(FString::Printf(TEXT("%d in a second"), MostWithin(Room.Flashes, 1.0)), MostWithin(Room.Flashes, 1.0) <= 3);
			TestTrue(FString::Printf(TEXT("%d in five"), MostWithin(Room.Flashes, 5.0)), MostWithin(Room.Flashes, 5.0) <= FlashLimits::MostInFiveSeconds);
		});

		It(TEXT("brings a light that was switched on too soon up as soon as it may"), [this]() {
			const FRoom Room = Play(3.0, [](int32 /*Source*/, const double Seconds) {
				return FFlickerLimit::FSource{.Light = Seconds > 1.0 && (Seconds <= 1.1 || Seconds >= 1.2) ? 1.0 / SourceCount : 0.0};
			});

			TestEqual(TEXT("Dark where it came too soon"), Room.Light[FMath::RoundToInt32(1.25 / DeskStep)], 0.0, 1e-9);
			TestEqual(TEXT("Lit from then on"), Room.Light[FMath::RoundToInt32(1.4 / DeskStep)], 1.0, 1e-9);
		});

		It(TEXT("lets a swell of a second and a half pass, up and down for as long as it is asked"), [this]() {
			const FRoom Room = Play(20.0, [](int32 /*Source*/, const double Seconds) {
				return FFlickerLimit::FSource{.Light = 0.2 * (0.5 - 0.5 * FMath::Cos(Seconds * UE_DOUBLE_TWO_PI / 1.5)) / SourceCount};
			});

			TestEqual(TEXT("Left out"), Room.LeftOut, 0);
		});
	});

	Describe(TEXT("a flash that swells for a fifth of a second"), [this]() {
		/**
		 * The steps some lights are on, from the first to the one before the last.
		 */
		using FSteps = FInt32Interval;

		/**
		 * How a light that is on its way to its highest goes on: all of it as it begins, and then a step of it.
		 */
		const auto SwellAt = [](const double Light, const double Highest, const bool bIsFirst) {
			const double Next = FMath::Min(Light + Highest * DeskStep / 0.2, Highest);

			return bIsFirst ? FFlickerLimit::FSwell{.Light = Highest, .Seconds = 0.2 * FMath::Min(FFlashCount::Swing / Highest, 1.0)} : FFlickerLimit::FSwell{.Light = Next, .Seconds = 0.2 * (Next - Light) / Highest};
		};

		/**
		 * The most that was played of each of some bursts, which begin at a step,
		 * swell to a light and last ten steps, beside what is asked for at each step.
		 */
		const auto BurstsBeside = [SwellAt](const TConstArrayView<int32> From, const double Highest, const TFunctionRef<FFlickerLimit::FSource(int32)>& Beside) {
			FFlickerLimit Limit;
			TArray<double> Most;
			Most.Init(0.0, From.Num());

			for (int32 Step = 0; Step < From.Last() + 22; ++Step)
			{
				const int32 Burst = Algo::UpperBound(From, Step) - 1;
				const int32 Since = Burst >= 0 ? Step - From[Burst] : MAX_int32;
				FFlickerLimit::FSource Swelling;

				if (Since < 10)
				{
					Swelling = {.Light = Highest * FMath::Min(Since * DeskStep / 0.2, 1.0), .BeganAt = FDeviceSeconds(From[Burst] * DeskStep)};
					Swelling.Swell = SwellAt(Swelling.Light, Highest, Since == 0);
				}

				Limit.Play({.DeviceSeconds = FDeviceSeconds(Step * DeskStep), .WorldSeconds = DeskStep}, {Beside(Step), Swelling});

				if (Burst >= 0)
				{
					Most[Burst] = FMath::Max(Most[Burst], Swelling.Light * Limit.Passed(1));
				}
			}

			return Most;
		};

		/**
		 * What was played of a light that swells to 0.3 from a step on, the most of
		 * it, and the least that passed of the second of two lights of a half beside it.
		 */
		const auto Played = [SwellAt](const FSteps& First, const FSteps& Second, const int32 From) {
			FFlickerLimit Limit;
			double Most = 0.0;
			double Least = 1.0;

			for (int32 Step = 0; Step < 88; ++Step)
			{
				constexpr double Highest = 0.3;
				const double Swell = (Step - From) * DeskStep / 0.2;

				/**
				 * Whether a light is on in this step.
				 */
				const auto IsOn = [Step](const FSteps& Steps) {
					return Step >= Steps.Min && Step < Steps.Max;
				};

				FFlickerLimit::FSource Swelling;

				if (Swell >= 0.0)
				{
					Swelling = {.Light = Highest * FMath::Min(Swell, 1.0), .BeganAt = FDeviceSeconds(From * DeskStep)};
					Swelling.Swell = SwellAt(Swelling.Light, Highest, Step == From);
				}

				Limit.Play({.DeviceSeconds = FDeviceSeconds(Step * DeskStep), .WorldSeconds = DeskStep}, {{.Light = IsOn(First) ? 0.5 : 0.0}, {.Light = IsOn(Second) ? 0.5 : 0.0}, Swelling});
				Most = FMath::Max(Most, Swelling.Light * Limit.Passed(2));
				Least = FMath::Min(Least, Limit.Passed(1));
			}

			return TPair<double, double>(Most, Least);
		};

		It(TEXT("passes by itself"), [this, Played]() {
			TestEqual(TEXT("It swells to"), Played({0, 0}, {0, 0}, 22).Key, 0.3, 1e-9);
		});

		It(TEXT("is left out from its first step where another that began too soon before goes out as it comes"), [this, Played]() {
			TestEqual(TEXT("The most of it"), Played({22, 26}, {0, 0}, 26).Key, 0.0);
		});

		It(TEXT("goes out before it is a flash where the one it began in is over while it still swells"), [this, Played]() {
			const double Most = Played({22, 25}, {0, 0}, 23).Key;
			// Two steps old as the other goes out, it is no flash until it is a swing brighter than then.
			const double AtFirst = 0.3 * 2.0 * DeskStep / 0.2;
			TestTrue(FString::Printf(TEXT("%.3f at most, from %.3f"), Most, AtFirst), Most >= AtFirst && Most < AtFirst + FFlashCount::Swing);
		});

		It(TEXT("holds back nothing where one light hands over to another as it comes, which leaves no dark"), [this, Played]() {
			const TPair<double, double> Both = Played({22, 33}, {33, 88}, 33);
			TestEqual(TEXT("It swells to"), Both.Key, 0.3, 1e-9);
			TestEqual(TEXT("What passes of the one that takes over"), Both.Value, 1.0);
		});

		It(TEXT("counts over lights that stand as it does in the dark"), [this, BurstsBeside]() {
			// Lights that came up long before, and ones that have only just, within the time that a rise counts.
			for (const TPair<double, int32>& Lights : {TPair<double, int32>(0.0, 0), TPair<double, int32>(0.5, 22), TPair<double, int32>(0.5, 73), TPair<double, int32>(0.5, 79)})
			{
				const TArray<double> Most = BurstsBeside({88, 99, 110}, 0.3, [&Lights](const int32 Step) {
					return FFlickerLimit::FSource{.Light = Step < Lights.Value ? 0.0 : Lights.Key};
				});

				const FString Over = FString::Printf(TEXT("Over %g since step %d, "), Lights.Key, Lights.Value);
				TestEqual(Over + TEXT("the first"), Most[0], 0.3, 1e-9);
				TestEqual(Over + TEXT("one a quarter of a second after it"), Most[1], 0.0);
				TestEqual(Over + TEXT("one a quarter of a second later still"), Most[2], 0.3, 1e-9);
			}
		});

		It(TEXT("passes wherever it rises the shortest time after another did"), [this, BurstsBeside]() {
			for (const double Standing : {0.0, 0.5})
			{
				const TArray<double> Most = BurstsBeside({22, 37, 52, 68}, 0.3, [Standing](const int32 Step) {
					return FFlickerLimit::FSource{.Light = Step < 2 ? 0.0 : Standing};
				});

				for (const double Light : Most)
				{
					TestEqual(FString::Printf(TEXT("Over %g each swells to"), Standing), Light, 0.3, 1e-9);
				}
			}
		});

		It(TEXT("passes beside flashes that are refused where it is too faint for one"), [this, BurstsBeside]() {
			// As one is refused in each step of it, the one that it reaches its full in included.
			for (const int32 From : {30, 31})
			{
				const TArray<double> Most = BurstsBeside({From}, 0.08, [](const int32 Step) {
					return Step % 2 == 0 ? FFlickerLimit::FSource{.Light = 0.5, .BeganAt = FDeviceSeconds(Step * DeskStep)} : FFlickerLimit::FSource();
				});
				TestEqual(FString::Printf(TEXT("From step %d on it swells to"), From), Most[0], 0.08, 1e-9);
			}
		});

		It(TEXT("leaves the room no flash too many in whatever mix of lights it comes"), [this, SwellAt]() {
			for (int32 Seed = 0; Seed < 2000; ++Seed)
			{
				const FRandomStream Random(Seed);
				FFlickerLimit Limit;
				TArray<double> Light{0.0};
				double Steady = 0.0;
				double FadesTo = 0.0;
				double Pace = 1.0;
				double Wandering = 0.0;
				int32 FlashFrom = -100;
				int32 SwellFrom = -100;
				int32 SwellSteps = 0;
				double Highest = 0.0;

				// What is there as the light is first seen has not risen, so each mix begins in the dark.
				Limit.Play({.DeviceSeconds = FDeviceSeconds(-DeskStep), .WorldSeconds = DeskStep}, {{}, {}, {}, {}});

				for (int32 Step = 0; Step < 440; ++Step)
				{
					if (Random.FRand() < 0.03)
					{
						FadesTo = Random.RandRange(0, 2) * 0.3;
						Pace = Random.FRand() < 0.5 ? 1.0 : Random.FRandRange(0.005, 0.04);
					}

					Steady += FMath::Clamp(FadesTo - Steady, -Pace, Pace);
					Wandering = Random.FRand() < 0.2 ? Random.FRandRange(0.0, 0.06) : Wandering;
					FlashFrom = Step - FlashFrom > 3 && Random.FRand() < 0.1 ? Step : FlashFrom;

					if (Step - SwellFrom >= SwellSteps && Random.FRand() < 0.2)
					{
						SwellFrom = Step;
						SwellSteps = Random.RandRange(3, 20);
						Highest = Random.FRandRange(0.05, 0.33);
					}

					FFlickerLimit::FSource Flash;
					FFlickerLimit::FSource Swelling;

					if (Step - FlashFrom < 2)
					{
						Flash = {.Light = 0.6, .BeganAt = FDeviceSeconds((FlashFrom - 0.5) * DeskStep)};
					}

					if (Step - SwellFrom < SwellSteps)
					{
						Swelling = {.Light = Highest * FMath::Min((Step - SwellFrom) * DeskStep / 0.2, 1.0), .BeganAt = FDeviceSeconds(SwellFrom * DeskStep)};
						Swelling.Swell = SwellAt(Swelling.Light, Highest, Step == SwellFrom);
					}

					Limit.Play({.DeviceSeconds = FDeviceSeconds(Step * DeskStep), .WorldSeconds = DeskStep}, {{.Light = Steady}, {.Light = Wandering}, Flash, Swelling});
					Light.Add(Steady * Limit.Passed(0) + Wandering * Limit.Passed(1) + Flash.Light * Limit.Passed(2) + Swelling.Light * Limit.Passed(3));
				}

				// A flash may begin anywhere in the step that it is read at the end of.
				const auto [Flashes, Nearest] = FlashesIn(Light);
				TestTrue(FString::Printf(TEXT("Mix %d: %d flashes, %.3f s apart at least"), Seed, Flashes.Num(), Nearest), Flashes.Num() > 5 && Nearest > FlashLimits::LeastSeconds - DeskStep);
				TestTrue(FString::Printf(TEXT("Mix %d: %d in five seconds"), Seed, MostWithin(Flashes, 5.0 - DeskStep)), MostWithin(Flashes, 5.0 - DeskStep) <= FlashLimits::MostInFiveSeconds);
			}
		});

		It(TEXT("gives no later flash leave to come sooner after one that it swells under"), [this, Played]() {
			TestEqual(TEXT("What passes of the second, 14 steps after the first"), Played({40, 42}, {54, 56}, 37).Value, 0.0);
			TestEqual(TEXT("What passes of the second, 15 steps after the first"), Played({40, 42}, {55, 57}, 37).Value, 1.0);
		});
	});

	It(TEXT("forgets no flash the room has seen when the devices' clock is set"), [this]() {
		FFlickerLimit Limit;
		const FFlickerLimit::FSource Dark;
		Limit.Play({.WorldSeconds = DeskStep}, {Dark});

		for (int32 Jump = 0; Jump < 3; ++Jump)
		{
			// Each jump lands on the same flash of the show, a tenth of a second after the last.
			const FFlickerLimit::FSource Hit{.Light = 1.0, .BeganAt = FDeviceSeconds(45.0)};
			Limit.OnClockSet();
			Limit.Play({.DeviceSeconds = FDeviceSeconds(45.0), .WorldSeconds = DeskStep}, {Hit});
			TestEqual(FString::Printf(TEXT("The flash of jump %d"), Jump), Limit.Passed(0), Jump == 0 ? 1.0 : 0.0);

			for (int32 Step = 0; Step < 3; ++Step)
			{
				Limit.Play({.DeviceSeconds = FDeviceSeconds(45.1), .WorldSeconds = DeskStep}, {Dark});
			}
		}
	});
}

#endif
