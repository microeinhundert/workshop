#include "TestPart.h"

#if WITH_DEV_AUTOMATION_TESTS

#include "Dom/JsonObject.h"
#include "Engine/Engine.h"
#include "HAL/IConsoleManager.h"
#include "Logging/StructuredLog.h"
#include "Misc/AutomationTest.h"
#include "Misc/CommandLine.h"
#include "Misc/FileHelper.h"
#include "Misc/Parse.h"
#include "Serialization/JsonReader.h"
#include "Serialization/JsonSerializer.h"

namespace Perihelion::TestPart
{
	namespace
	{
		/**
		 * What a part says of the tests it is dealt.
		 */
		DEFINE_LOG_CATEGORY_STATIC(LogPerihelionTestPart, Log, All);

		/**
		 * What every test of the project is named after.
		 */
		const FString Project = TEXT("Perihelion.");

		/**
		 * The Specs that take longest and whose tests share no file, so that several processes
		 * may run them at once. One that listens on a port takes it from those of its part.
		 */
		const TArray<FString> Dealt = {
			TEXT("CrowdContacts"), TEXT("Desk"), TEXT("DeskOpening"), TEXT("ExposureRides"), TEXT("HeldWheels"), TEXT("OpeningVoice"), TEXT("PersonMesher"), TEXT("RoomLights"), TEXT("StageShow"), TEXT("SurfaceMaterials"), TEXT("SvgBuild")};

		/**
		 * About how long a test takes that nothing is known of, seconds.
		 */
		constexpr double Usual = 0.1;

		/**
		 * The tests that go to one part together, and about how long they take.
		 */
		struct FHand
		{
			/**
			 * Their full names.
			 */
			TArray<FString> Names;

			/**
			 * About how long they take together, seconds.
			 */
			double Seconds = 0.0;
		};

		/**
		 * How long the tests took the last time, seconds, by their full names: from the file `-TestSeconds=`
		 * names, which is the same for all parts. Without one the parts only end farther apart.
		 */
		TMap<FString, double> SecondsOf(const TArray<FString>& Names)
		{
			FString File;
			FString Text;
			TSharedPtr<FJsonObject> Known;
			TMap<FString, double> Seconds;

			if (!FParse::Value(FCommandLine::Get(), TEXT("-TestSeconds="), File) || !FFileHelper::LoadFileToString(Text, *File) || !FJsonSerializer::Deserialize(TJsonReaderFactory<>::Create(Text), Known) || !Known)
			{
				return Seconds;
			}

			for (const FString& Name : Names)
			{
				if (double Took = 0.0; Known->TryGetNumberField(Name, Took))
				{
					Seconds.Add(Name, Took);
				}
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
		 * The full names of the project's tests that start with one of some prefixes.
		 */
		TArray<FString> NamesUnder(const TArray<FString>& Prefixes)
		{
			TArray<FAutomationTestInfo> Tests;
			FAutomationTestFramework::Get().SetRequestedTestFilter(EAutomationTestFlags_FilterMask);
			FAutomationTestFramework::Get().GetValidTestNames(Tests);
			TArray<FString> Names;

			for (const FAutomationTestInfo& Test : Tests)
			{
				const FString Name = Test.GetFullTestPath();
				const bool bIsUnderOne = Prefixes.ContainsByPredicate([&Name](const FString& Prefix) {
					return Name.StartsWith(Prefix);
				});

				if (bIsUnderOne)
				{
					Names.AddUnique(Name);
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
			const TArray<FString> Prefixes = Arguments.Num() > 1 ? TArray<FString>(MakeArrayView(Arguments).RightChop(1)) : TArray<FString>{Project};
			const TArray<FString> Names = NamesUnder(Prefixes);
			const TArray<FString> Own = Of(Names, Number(), Arguments.IsEmpty() ? 1 : FCString::Atoi(*Arguments[0]), SecondsOf(Names));

			if (Own.IsEmpty() && !Names.IsEmpty())
			{
				// The command line tells by this line that the missing report is none of a failure.
				UE_LOGFMT(LogPerihelionTestPart, Display, "This part has no test to run");
				GEngine->Exec(nullptr, TEXT("Automation SoftQuit"));

				return;
			}

			TArray<FString> Filters;

			// Where no test has such a name, the engine says so itself once it is asked for them.
			for (const FString& Name : Names.IsEmpty() ? Prefixes : Own)
			{
				Filters.Add(FilterOf(Name));
			}

			GEngine->Exec(nullptr, *FString::Printf(TEXT("Automation RunTests %s; SoftQuit"), *FString::Join(Filters, TEXT("+"))));
		}

		/**
		 * The console's name for it.
		 */
		FAutoConsoleCommand RunCommand(
			TEXT("Perihelion.RunTestPart"), TEXT("<parts> [<prefix> ...]: runs this process's part (-TestPart=) of the Automation tests whose full names start with one of the prefixes, and quits."), FConsoleCommandWithArgsDelegate::CreateStatic(&Run));
	}

	int32 Number()
	{
		int32 Part = 0;
		FParse::Value(FCommandLine::Get(), TEXT("-TestPart="), Part);

		return Part;
	}

	TArray<FString> Of(TArray<FString> Names, const int32 Part, const int32 Parts, const TMap<FString, double>& Seconds)
	{
		Names.Sort();
		TArray<FHand> Hands;
		TMap<FString, FHand> Whole;

		for (const FString& Name : Names)
		{
			const FString Spec = SpecOf(Name);
			FHand& Hand = Dealt.Contains(Spec) ? Hands.AddDefaulted_GetRef() : Whole.FindOrAdd(Spec);
			Hand.Names.Add(Name);
			Hand.Seconds += Seconds.FindRef(Name, Usual);
		}

		for (const TPair<FString, FHand>& Spec : Whole)
		{
			Hands.Add(Spec.Value);
		}

		// The longest first, each to the part that has the least to do yet. The sort keeps
		// the order of equals, which is that of the names, so every process deals alike.
		Hands.StableSort([](const FHand& One, const FHand& Other) {
			return One.Seconds > Other.Seconds;
		});
		TArray<double> Loads;
		Loads.SetNumZeroed(Parts);
		TArray<FString> Own;

		for (const FHand& Each : Hands)
		{
			int32 Least = 0;

			for (int32 Other = 1; Other < Parts; ++Other)
			{
				Least = Loads[Other] < Loads[Least] ? Other : Least;
			}

			Loads[Least] += Each.Seconds;

			if (Least == Part)
			{
				Own.Append(Each.Names);
			}
		}

		return Own;
	}
}

#endif
