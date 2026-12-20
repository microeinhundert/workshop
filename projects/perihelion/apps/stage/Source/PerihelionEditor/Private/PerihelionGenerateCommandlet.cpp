#include "PerihelionGenerateCommandlet.h"

#include "Logging/StructuredLog.h"

DEFINE_LOG_CATEGORY_STATIC(LogPerihelionGenerate, Log, All);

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
	UE_LOGFMT(LogPerihelionGenerate, Display, "The Generator has nothing to build yet.");

	return 0;
}
