#include "PerihelionGenerateCommandlet.h"

#include "Logging/StructuredLog.h"
#include "Misc/Parse.h"

#include "Kernel/GeneratorContext.h"
#include "Kernel/GeneratorStep.h"
#include "PerihelionGenerateLog.h"

DEFINE_LOG_CATEGORY(LogPerihelionGenerate);

namespace
{
	/**
	 * The content folder of the Generator's assets, whose manifest records the files its runs saved there and in which
	 * a whole run deletes those it no longer writes.
	 */
	constexpr const TCHAR* GeneratedFolder = TEXT("/Game/Generated");
}

UPerihelionGenerateCommandlet::UPerihelionGenerateCommandlet()
{
	HelpDescription = TEXT("Builds the stage's meshes, materials, textures and map from code; -Only=<Step>[,<Step>…] writes only those steps and the steps they need, -SavedList=<file> lists the files the run saved.");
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

	// A run of some steps also runs the steps they need (`FGeneratorStep::Needs`), and says which.
	const TArray<Perihelion::FGeneratorStep> Needed = Plan.GetValue().FilterByPredicate([&Only](const Perihelion::FGeneratorStep& Step) {
		return !Only.IsEmpty() && !Only.ContainsByPredicate([&Step](const FString& Name) {
			return Name.Equals(Step.Name, ESearchCase::IgnoreCase);
		});
	});

	if (!Needed.IsEmpty())
	{
		const FString Steps = FString::JoinBy(Needed, TEXT(", "), [](const Perihelion::FGeneratorStep& Step) {
			return Step.Name;
		});

		UE_LOGFMT(LogPerihelionGenerate, Display, "The steps named need {Steps}, which the run takes first", Steps);
	}

	Perihelion::FGeneratorContext Context;

	for (const Perihelion::FGeneratorStep& Step : Plan.GetValue())
	{
		UE_LOGFMT(LogPerihelionGenerate, Display, "Running the step {Step}", Step.Name);

		Context.BeginStep(Step.Name);
		const TValueOrError<void, FString> Ran = Step.Run(Context);
		const TValueOrError<void, FString> Read = Context.EndStep();

		if (Ran.HasError())
		{
			UE_LOGFMT(LogPerihelionGenerate, Error, "The step {Step} failed: {Reason}", Step.Name, Ran.GetError());

			return 1;
		}

		if (Read.HasError())
		{
			UE_LOGFMT(LogPerihelionGenerate, Error, "{Reason}", Read.GetError());

			return 1;
		}

		const TValueOrError<void, FString> Saved = Context.SaveAll();

		// What the step saved is recorded even where its save stopped partway, so a later run can tell every file a run
		// wrote from one it did not.
		const TValueOrError<void, FString> Recorded = Context.RecordSaved(GeneratedFolder);

		if (Saved.HasError())
		{
			UE_LOGFMT(LogPerihelionGenerate, Error, "The step {Step} could not save: {Reason}", Step.Name, Saved.GetError());

			return 1;
		}

		if (Recorded.HasError())
		{
			UE_LOGFMT(LogPerihelionGenerate, Error, "The step {Step} could not record what it saved: {Reason}", Step.Name, Recorded.GetError());

			return 1;
		}
	}

	// A whole run leaves nothing it no longer writes: once every step has saved, the files an earlier run recorded in
	// the Generator's folder that no step saved are deleted, and nothing else there. A run of some steps keeps the
	// others' assets, which its steps may read.
	if (Only.IsEmpty())
	{
		const TValueOrError<void, FString> Removed = Context.RemoveUnsaved(GeneratedFolder);

		if (Removed.HasError())
		{
			UE_LOGFMT(LogPerihelionGenerate, Error, "The Generator could not remove an earlier run's asset: {Reason}", Removed.GetError());

			return 1;
		}
	}

	// The files this run saved, for `unreal:generate -- --twice` to compare: what is in `Content/` after a run tells
	// nothing of a step that saved nothing.
	if (FString SavedList; FParse::Value(*Params, TEXT("SavedList="), SavedList))
	{
		const TValueOrError<void, FString> Listed = Context.WriteSavedList(SavedList);

		if (Listed.HasError())
		{
			UE_LOGFMT(LogPerihelionGenerate, Error, "The Generator could not list what it saved: {Reason}", Listed.GetError());

			return 1;
		}
	}

	const FString Steps = FString::JoinBy(Plan.GetValue(), TEXT(", "), [](const Perihelion::FGeneratorStep& Step) {
		return Step.Name;
	});

	UE_LOGFMT(LogPerihelionGenerate, Display, "The Generator ran its steps: {Steps}.", Steps);

	return 0;
}
