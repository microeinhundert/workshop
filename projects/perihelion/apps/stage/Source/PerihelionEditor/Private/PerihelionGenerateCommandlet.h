#pragma once

#include "Commandlets/Commandlet.h"

#include "PerihelionGenerateCommandlet.generated.h"

/**
 * The Generator: builds the stage's meshes, materials, textures and map from code, headless and reproducibly, so
 * everything under `Content/` is a build product. The engine runs it for `-run=PerihelionGenerate`; it runs every step
 * registered with `PERIHELION_GENERATOR_STEP` in their order, or with `-Only=<Step>[,<Step>…]` only those and the steps
 * they need, failing a step that read an asset no step of the run wrote (`FGeneratorContext::EndStep`), saving after
 * each and recording what it saved in `Content/Generated/.manifest`. A whole run then deletes the files that manifest
 * records which it no longer writes, and with `-SavedList=<file>` a run lists in that file every file it saved under
 * `Content/` (`FGeneratorContext::WriteSavedList`).
 */
UCLASS()
class UPerihelionGenerateCommandlet : public UCommandlet
{
	GENERATED_BODY()

public:
	/**
	 * Has the engine run it as the editor, log to the console and exit with its result.
	 */
	UPerihelionGenerateCommandlet();

	/**
	 * Runs the steps the command line names; the process exits with what it returns: 0 once everything it writes is
	 * saved, 1 at the first failure.
	 */
	virtual int32 Main(const FString& Params) override;
};
