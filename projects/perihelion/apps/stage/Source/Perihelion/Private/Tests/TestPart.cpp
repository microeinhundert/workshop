#include "TestPart.h"

#if WITH_DEV_AUTOMATION_TESTS

#include "Algo/Find.h"
#include "Engine/Engine.h"
#include "HAL/IConsoleManager.h"
#include "Misc/AutomationTest.h"
#include "Misc/CommandLine.h"
#include "Misc/Parse.h"

namespace Perihelion::TestPart
{
	namespace
	{
		/**
		 * What every test of the project is named after.
		 */
		const FString Project = TEXT("Perihelion.");

		/**
		 * The Specs that take longest and whose tests share no file, so that several processes
		 * may run them at once. One that listens on a port takes it from those of its part.
		 */
		const TArray<FString> Dealt = {TEXT("CrowdContacts"), TEXT("Desk"), TEXT("DeskOpening"), TEXT("ExposureRides"), TEXT("HeldWheels"), TEXT("OpeningVoice"), TEXT("PersonMesher"), TEXT("RoomLights"), TEXT("SurfaceMaterials"), TEXT("SvgBuild")};

		/**
		 * Tests that take long, by how their names start, and about how long, seconds.
		 */
		struct FLong
		{
			/**
			 * What the test's name starts with.
			 */
			const TCHAR* Prefix = nullptr;

			/**
			 * About how long one such test takes, seconds.
			 */
			double Seconds = 0.0;
		};

		/**
		 * The long ones, a longer name before a shorter that it starts with. It only evens
		 * the parts out: a number that is no longer true makes the run longer, and no more.
		 */
		constexpr FLong Longs[] = {{TEXT("Perihelion.CrowdContacts.The hall."), 90.0}, {TEXT("Perihelion.CrowdContacts."), 14.0}, {TEXT("Perihelion.Desk.release.keeps what"), 100.0}, {TEXT("Perihelion.DeskOpening."), 1.6},
			{TEXT("Perihelion.ExposureRides."), 4.0}, {TEXT("Perihelion.GeneratorContext."), 1.4}, {TEXT("Perihelion.HeldWheels."), 7.0}, {TEXT("Perihelion.LightReach."), 2.0}, {TEXT("Perihelion.OpeningVoice.keeps 3 dB"), 80.0},
			{TEXT("Perihelion.OpeningVoice."), 12.0}, {TEXT("Perihelion.PersonMesher."), 20.0}, {TEXT("Perihelion.RoomLights."), 2.0}, {TEXT("Perihelion.ShowLoader.keeps the game thread free"), 44.0}, {TEXT("Perihelion.SoftenedFlashes."), 3.0},
			{TEXT("Perihelion.SoundConductor.with a desk.keeps the light with a track"), 14.0}, {TEXT("Perihelion.StageShow.plays ninety minutes"), 163.0}, {TEXT("Perihelion.StageShow."), 4.0}, {TEXT("Perihelion.StageTrack.keep 6 dB"), 50.0},
			{TEXT("Perihelion.SurfaceMaterials."), 0.7}, {TEXT("Perihelion.SvgBuild."), 4.0}, {TEXT("Perihelion.TrackLoader.keeps the game thread free"), 14.0}};

		/**
		 * About how long a test takes that is none of the long ones, seconds.
		 */
		constexpr double Usual = 0.1;

		/**
		 * About how long some tests take, seconds.
		 */
		double SecondsOf(const TArray<FString>& Names)
		{
			double Seconds = 0.0;

			for (const FString& Name : Names)
			{
				const FLong* const Long = Algo::FindByPredicate(Longs, [&Name](const FLong& Each) {
					return Name.StartsWith(Each.Prefix);
				});
				Seconds += Long ? Long->Seconds : Usual;
			}

			return Seconds;
		}

		/**
		 * The name of the Spec a test belongs to.
		 */
		FString SpecOf(const FString& Name)
		{
			FString Spec = Name.RightChop(Project.Len());
			int32 End = INDEX_NONE;

			if (Spec.FindChar(TEXT('.'), End))
			{
				Spec.LeftInline(End);
			}

			return Spec;
		}

		/**
		 * The full names of the project's tests that start with a prefix.
		 */
		TArray<FString> NamesUnder(const FString& Prefix)
		{
			TArray<FAutomationTestInfo> Tests;
			FAutomationTestFramework::Get().SetRequestedTestFilter(EAutomationTestFlags_FilterMask);
			FAutomationTestFramework::Get().GetValidTestNames(Tests);
			TArray<FString> Names;

			for (const FAutomationTestInfo& Test : Tests)
			{
				if (Test.GetFullTestPath().StartsWith(Prefix))
				{
					Names.AddUnique(Test.GetFullTestPath());
				}
			}

			return Names;
		}

		/**
		 * What the engine's command is told a test by: its name from the start, up to the
		 * first character the command takes for the end of a name or of itself.
		 */
		FString FilterOf(const FString& Name)
		{
			int32 End = 0;

			while (End < Name.Len() && Name[End] != TEXT('+') && Name[End] != TEXT(';'))
			{
				++End;
			}

			return TEXT("^") + Name.Left(End);
		}

		/**
		 * Runs a part of the tests and has the engine quit after them.
		 */
		void Run(const TArray<FString>& Arguments)
		{
			const FString Prefix = Arguments.IsValidIndex(1) ? Arguments[1] : Project;
			TArray<FString> Filters;

			for (const FString& Name : Of(NamesUnder(Prefix), Number(), Arguments.IsEmpty() ? 1 : FCString::Atoi(*Arguments[0])))
			{
				Filters.Add(FilterOf(Name));
			}

			// Without a test the engine says itself that it found none.
			const FString Asked = Filters.IsEmpty() ? TEXT("^") + Prefix : FString::Join(Filters, TEXT("+"));
			GEngine->Exec(nullptr, *FString::Printf(TEXT("Automation RunTests %s; SoftQuit"), *Asked));
		}

		/**
		 * The console's name for it.
		 */
		FAutoConsoleCommand RunCommand(
			TEXT("Perihelion.RunTestPart"), TEXT("<parts> [<prefix>]: runs this process's part (-TestPart=) of the Automation tests whose full names start with the prefix, and quits."), FConsoleCommandWithArgsDelegate::CreateStatic(&Run));
	}

	int32 Number()
	{
		int32 Part = 0;
		FParse::Value(FCommandLine::Get(), TEXT("-TestPart="), Part);

		return Part;
	}

	TArray<FString> Of(TArray<FString> Names, const int32 Part, const int32 Parts)
	{
		Names.Sort();
		TArray<TArray<FString>> Hands;
		TMap<FString, TArray<FString>> Whole;

		for (const FString& Name : Names)
		{
			const FString Spec = SpecOf(Name);

			if (Dealt.Contains(Spec))
			{
				Hands.Add({Name});
			}
			else
			{
				Whole.FindOrAdd(Spec).Add(Name);
			}
		}

		for (const TPair<FString, TArray<FString>>& Spec : Whole)
		{
			Hands.Add(Spec.Value);
		}

		// The longest first, each to the part that has the least to do yet. The sort keeps
		// the order of equals, which is that of the names, so every process deals alike.
		Hands.StableSort([](const TArray<FString>& One, const TArray<FString>& Other) {
			return SecondsOf(One) > SecondsOf(Other);
		});
		TArray<double> Loads;
		Loads.SetNumZeroed(Parts);
		TArray<FString> Hand;

		for (const TArray<FString>& Each : Hands)
		{
			int32 Least = 0;

			for (int32 Other = 1; Other < Parts; ++Other)
			{
				Least = Loads[Other] < Loads[Least] ? Other : Least;
			}

			Loads[Least] += SecondsOf(Each);

			if (Least == Part)
			{
				Hand.Append(Each);
			}
		}

		if (Hand.IsEmpty() && !Hands.IsEmpty())
		{
			return Hands[0];
		}

		return Hand;
	}
}

#endif
