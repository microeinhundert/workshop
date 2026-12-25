#include "Containers/Ticker.h"
#include "Engine/Engine.h"
#include "Engine/World.h"
#include "HAL/IConsoleManager.h"
#include "Logging/StructuredLog.h"
#include "ProfilingDebugging/CsvProfiler.h"

#include "Bench/Alternation.h"
#include "Bench/PartTiming.h"

CSV_DEFINE_CATEGORY(PerihelionBench, true);
CSV_DEFINE_CATEGORY(PerihelionParts, true);

namespace
{
	/**
	 * The run of variants under way, which the ticker that takes it from one variant to the next holds.
	 */
	struct FAlternation
	{
		/**
		 * The variants in their order, each a line of commands joined by `&`.
		 */
		TArray<FString> Variants;

		/**
		 * How often every variant runs.
		 */
		int32 Rounds = 0;

		/**
		 * How many variants have run before the one running now, all rounds together.
		 */
		int32 Step = 0;

		/**
		 * The world the commands run in.
		 */
		TWeakObjectPtr<UWorld> World;

		/**
		 * The console variables' values before the first variant, which every variant starts from.
		 */
		Perihelion::Alternation::FStartingValues Start;
	};

	/**
	 * Runs one variant's commands (several joined by `&`) from the values the run began with, and marks the frame in
	 * the CSV profile.
	 */
	void RunVariant(FAlternation& Alternation, const int32 Variant)
	{
		Perihelion::Alternation::Run(Alternation.Variants[Variant], Alternation.Start, Alternation.World.Get());

		CSV_EVENT(PerihelionBench, TEXT("Variant %d"), Variant);
		UE_LOGFMT(LogConsoleResponse, Display, "Perihelion.Alternate: variant {Variant} ({Commands}) in round {Round}.", Variant, Alternation.Variants[Variant], Alternation.Step / Alternation.Variants.Num());
	}

	/**
	 * Alternates settings inside one run, so their frame costs compare without the swings between runs: every few
	 * seconds it runs the next variant's console commands and marks the frame in the CSV profile (`Variant <n>`), round
	 * after round, then stops the CSV profile and quits. Start it with `-csvGpuStats` and `csvprofile start` in
	 * `-ExecCmds`.
	 */
	FAutoConsoleCommandWithWorldAndArgs AlternateCommand(TEXT("Perihelion.Alternate"),
		TEXT("Perihelion.Alternate <seconds> <rounds> <commands> | <commands> | …: runs each variant's commands (joined by &) for the seconds, round after round, marking each in the CSV profile, then quits."),
		FConsoleCommandWithWorldAndArgsDelegate::CreateLambda([](const TArray<FString>& Arguments, UWorld* World) {
			if (Arguments.Num() < 3 || !World)
			{
				UE_LOGFMT(LogConsoleResponse, Warning, "Perihelion.Alternate needs the seconds per variant, the rounds and the variants, separated by |.");

				return;
			}

			const double Seconds = FCString::Atod(*Arguments[0]);
			const TSharedRef<FAlternation> Alternation = MakeShared<FAlternation>();
			Alternation->Rounds = FCString::Atoi(*Arguments[1]);
			Alternation->World = World;

			const TArray<FString> Rest(Arguments.GetData() + 2, Arguments.Num() - 2);
			FString::Join(Rest, TEXT(" ")).ParseIntoArray(Alternation->Variants, TEXT("|"));
			Alternation->Start = Perihelion::Alternation::FStartingValues::Of(Alternation->Variants);

			RunVariant(*Alternation, 0);

			FTSTicker::GetCoreTicker().AddTicker(FTickerDelegate::CreateLambda([Alternation](float) {
				++Alternation->Step;

				if (Alternation->Step >= Alternation->Rounds * Alternation->Variants.Num())
				{
					Alternation->Start.Restore();
					GEngine->Exec(Alternation->World.Get(), TEXT("csvprofile stop"));
					FTSTicker::GetCoreTicker().AddTicker(FTickerDelegate::CreateLambda([Alternation](float) {
						GEngine->Exec(Alternation->World.Get(), TEXT("quit"));
						return false;
					}),
						5.0f);

					return false;
				}

				RunVariant(*Alternation, Alternation->Step % Alternation->Variants.Num());
				return true;
			}),
				static_cast<float>(Seconds));
		}));
}
