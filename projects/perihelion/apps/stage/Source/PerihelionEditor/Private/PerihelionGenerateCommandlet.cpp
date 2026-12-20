#include "PerihelionGenerateCommandlet.h"

#include "Logging/StructuredLog.h"

#include "PerihelionGenerateLog.h"
#include "StageGenerator.h"

DEFINE_LOG_CATEGORY(LogPerihelionGenerate);

UPerihelionGenerateCommandlet::UPerihelionGenerateCommandlet()
{
	HelpDescription = TEXT("Builds the stage's meshes, materials and map from code.");
	IsClient = false;
	IsEditor = true;
	IsServer = false;
	LogToConsole = true;
	UseCommandletResultAsExitCode = true;
}

int32 UPerihelionGenerateCommandlet::Main(const FString& Params)
{
	const TValueOrError<void, FString> Generated = Perihelion::StageGenerator::Generate();

	if (Generated.HasError())
	{
		UE_LOGFMT(LogPerihelionGenerate, Error, "The Generator failed: {Reason}", Generated.GetError());

		return 1;
	}

	UE_LOGFMT(LogPerihelionGenerate, Display, "The Generator wrote the stage.");

	return 0;
}
