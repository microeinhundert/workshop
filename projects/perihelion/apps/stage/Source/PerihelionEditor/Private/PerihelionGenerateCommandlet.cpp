#include "PerihelionGenerateCommandlet.h"

#include "Logging/StructuredLog.h"
#include "Misc/Parse.h"

#include "Kernel/GeneratorContext.h"
#include "Kernel/GeneratorStep.h"
#include "PerihelionGenerateLog.h"

DEFINE_LOG_CATEGORY(LogPerihelionGenerate);

namespace
{
	/** The content folders the Generator writes and owns: its assets and its maps. */
	const TCHAR* const GeneratedFolders[] = {TEXT("/Game/Generated"), TEXT("/Game/Maps")};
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

	// A whole run leaves nothing it no longer writes: once every step has saved, the files under the Generator's folders that no step saved are an earlier run's and are deleted. A run of some
	// steps keeps the others' assets, which its steps may read.
	if (Only.IsEmpty())
	{
		const TValueOrError<void, FString> Removed = Context.RemoveUnsaved(GeneratedFolders);

		if (Removed.HasError())
		{
			UE_LOGFMT(LogPerihelionGenerate, Error, "The Generator could not remove an earlier run's asset: {Reason}", Removed.GetError());

			return 1;
		}
	}

	const FString Steps = FString::JoinBy(Plan.GetValue(), TEXT(", "), [](const Perihelion::FGeneratorStep& Step) {
		return Step.Name;
	});

	UE_LOGFMT(LogPerihelionGenerate, Display, "The Generator ran its steps: {Steps}.", Steps);

	return 0;
}
