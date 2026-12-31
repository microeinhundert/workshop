#include "Misc/AutomationTest.h"

#include "Flash.h"
#include "Stage/FlickerLimit.h"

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
	 * The most flashes that begin within any span of the given seconds.
	 */
	int32 MostWithin(const TConstArrayView<double> Flashes, const double Seconds)
	{
		int32 Most = 0;

		for (int32 First = 0; First < Flashes.Num(); ++First)
		{
			int32 Within = 0;

			for (int32 Next = First; Next < Flashes.Num() && Flashes[Next] - Flashes[First] < Seconds - 1e-6; ++Next)
			{
				++Within;
			}

			Most = FMath::Max(Most, Within);
		}

		return Most;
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
