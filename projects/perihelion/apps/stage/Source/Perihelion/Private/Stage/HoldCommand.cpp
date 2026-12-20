#include "Engine/World.h"
#include "EngineUtils.h"
#include "HAL/IConsoleManager.h"
#include "Logging/StructuredLog.h"

#include "PerihelionStage.h"
#include "Score.h"
#include "ShowParameters.h"
#include "StagePart.h"

namespace
{
	/**
	 * Holds the stage at a moment of the show, in seconds from its start, to set a capture beside the design reference's frame of the same moment: stops the stage's own tick and shows every
	 * part, and the show's parameter collection, the score's frame at that moment. Run it in a game with `-ExecCmds="Perihelion.Hold …"`.
	 */
	FAutoConsoleCommandWithWorldAndArgs HoldCommand(
		TEXT("Perihelion.Hold"), TEXT("Perihelion.Hold <seconds>: holds the stage at a moment of the show."), FConsoleCommandWithWorldAndArgsDelegate::CreateLambda([](const TArray<FString>& Arguments, UWorld* World) {
			if (Arguments.Num() != 1 || !World)
			{
				UE_LOGFMT(LogConsoleResponse, Warning, "Perihelion.Hold needs a moment of the show in seconds.");

				return;
			}

			const double Seconds = FCString::Atod(*Arguments[0]);
			const Perihelion::FShowFrame Frame = Perihelion::Score::FrameAt(Seconds, false);

			for (TActorIterator<APerihelionStage> Stage(World); Stage; ++Stage)
			{
				Stage->SetActorTickEnabled(false);
				Perihelion::ShowParameters::PushToCollection(*World, Frame.Show);

				for (UPerihelionStagePart* const Part : Stage->GetParts())
				{
					Part->ApplyFrame(Frame);
				}

				UE_LOGFMT(LogConsoleResponse, Display, "The stage holds the show at {Seconds} s.", Seconds);
			}
		}));
}
