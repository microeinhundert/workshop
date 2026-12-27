#pragma once

#include "Containers/Ticker.h"
#include "CoreMinimal.h"
#include "Subsystems/EngineSubsystem.h"

#include "PerihelionReporting.generated.h"

class APerihelionStage;

namespace Perihelion
{
	class IReporter;
}

/**
 * Reports a game run's faults from the start of the engine on, where whoever started the run asked for it
 * (`Perihelion::IReporter::Start`). It exists in a game alone, never in the editor or a commandlet, and in a run that
 * nobody watches (an agent's, a test's) it does nothing at all.
 */
UCLASS()
class UPerihelionReporting final : public UEngineSubsystem
{
	GENERATED_BODY()

public:
	/**
	 * Exists in a game alone.
	 */
	bool ShouldCreateSubsystem(UObject* Outer) const override;

	/**
	 * Starts reporting and follows the start and the show.
	 */
	void Initialize(FSubsystemCollectionBase& Collection) override;

	/**
	 * Sends what is still to be sent and stops reporting.
	 */
	void Deinitialize() override;

private:
	/**
	 * Finds the stage of the map that has loaded.
	 */
	void Follow(UWorld* World);

	/**
	 * Sends the start's trace once the first frame with the stage is drawn.
	 */
	void FinishStart();

	/**
	 * Has every later report say what the stage shows. It goes on for as long as the run lives.
	 */
	bool NoteMoment(float DeltaSeconds);

	/**
	 * What reports the faults; none in a run that reports nothing.
	 */
	TSharedPtr<Perihelion::IReporter> Reporter;

	/**
	 * The stage, once its map has loaded.
	 */
	TWeakObjectPtr<APerihelionStage> Stage;

	/**
	 * What asks for the stage's moment.
	 */
	FTSTicker::FDelegateHandle MomentTicker;
};
