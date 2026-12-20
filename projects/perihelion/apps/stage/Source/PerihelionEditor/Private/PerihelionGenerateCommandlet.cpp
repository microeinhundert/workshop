#include "PerihelionGenerateCommandlet.h"

#include "HAL/FileManager.h"
#include "Logging/StructuredLog.h"
#include "Misc/Parse.h"
#include "Misc/Paths.h"

#include "Kernel/GeneratorContext.h"
#include "Kernel/GeneratorStep.h"
#include "PerihelionGenerateLog.h"

DEFINE_LOG_CATEGORY(LogPerihelionGenerate);

namespace
{
	/** The folders under `Content/` the Generator writes and owns: its assets and its maps. */
	const TCHAR* const GeneratedFolders[] = {TEXT("Generated"), TEXT("Maps")};
}

UPerihelionGenerateCommandlet::UPerihelionGenerateCommandlet()
{
	HelpDescription = TEXT("Builds the stage's meshes, materials, textures and map from code; -Only=<Step>[,<Step>…] writes only those steps.");
	IsClient = false;
	IsEditor = true;
	IsServer = false;
	LogToConsole = true;
	UseCommandletResultAsExitCode = true;
}

int32 UPerihelionGenerateCommandlet::Main(const FString& Params)
{
	FString OnlyValue;
	TArray<FString> Only;

	if (FParse::Value(*Params, TEXT("Only="), OnlyValue, false))
	{
		OnlyValue.ParseIntoArray(Only, TEXT(","));
	}

	const TValueOrError<TArray<Perihelion::FGeneratorStep>, FString> Plan = Perihelion::GeneratorSteps::Plan(Perihelion::GeneratorSteps::Registered(), Only);

	if (Plan.HasError())
	{
		UE_LOGFMT(LogPerihelionGenerate, Error, "The Generator cannot plan its run: {Reason}", Plan.GetError());

		return 1;
	}

	// A whole run starts from nothing, so an asset the code no longer writes does not linger; a run of some steps keeps the others' assets, which its steps may read.
	if (Only.IsEmpty())
	{
		for (const TCHAR* const Folder : GeneratedFolders)
		{
			const FString Path = FPaths::Combine(FPaths::ProjectContentDir(), Folder);

			if (!IFileManager::Get().DeleteDirectory(*Path, false, true))
			{
				UE_LOGFMT(LogPerihelionGenerate, Error, "The Generator could not clear {Path}.", Path);

				return 1;
			}
		}
	}

	Perihelion::FGeneratorContext Context;

	for (const Perihelion::FGeneratorStep& Step : Plan.GetValue())
	{
		UE_LOGFMT(LogPerihelionGenerate, Display, "Running the step {Step}", Step.Name);

		const TValueOrError<void, FString> Ran = Step.Run(Context);

		if (Ran.HasError())
		{
			UE_LOGFMT(LogPerihelionGenerate, Error, "The step {Step} failed: {Reason}", Step.Name, Ran.GetError());

			return 1;
		}

		const TValueOrError<void, FString> Saved = Context.SaveAll();

		if (Saved.HasError())
		{
			UE_LOGFMT(LogPerihelionGenerate, Error, "The step {Step} could not save: {Reason}", Step.Name, Saved.GetError());

			return 1;
		}
	}

	const FString Steps = FString::JoinBy(Plan.GetValue(), TEXT(", "), [](const Perihelion::FGeneratorStep& Step) {
		return Step.Name;
	});

	UE_LOGFMT(LogPerihelionGenerate, Display, "The Generator ran its steps: {Steps}.", Steps);

	return 0;
}
