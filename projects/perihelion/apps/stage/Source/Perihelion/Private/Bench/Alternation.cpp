#include "Bench/Alternation.h"

#include "Engine/Engine.h"
#include "HAL/IConsoleManager.h"

namespace Perihelion::Alternation
{
	namespace
	{
		/**
		 * A command's first word: the console variable it sets, where it names one.
		 */
		FString NameOf(const FString& Command)
		{
			FString Name;

			return Command.Split(TEXT(" "), &Name, nullptr) ? Name : Command;
		}
	}

	FStartingValues FStartingValues::Of(const TConstArrayView<FString> Variants)
	{
		FStartingValues Start;

		for (const FString& Variant : Variants)
		{
			for (const FString& Command : CommandsOf(Variant))
			{
				const FString Name = NameOf(Command);
				const IConsoleVariable* const Variable = IConsoleManager::Get().FindConsoleVariable(*Name);
				const bool bIsRead = Start.Values.ContainsByPredicate([&Name](const TPair<FString, FString>& Value) {
					return Value.Key == Name;
				});

				if (Variable && !bIsRead)
				{
					Start.Values.Emplace(Name, Variable->GetString());
				}
			}
		}

		return Start;
	}

	TArray<FString> FStartingValues::Names() const
	{
		TArray<FString> Names;

		for (const TPair<FString, FString>& Value : Values)
		{
			Names.Add(Value.Key);
		}

		return Names;
	}

	void FStartingValues::Restore() const
	{
		for (const TPair<FString, FString>& Value : Values)
		{
			if (IConsoleVariable* const Variable = IConsoleManager::Get().FindConsoleVariable(*Value.Key))
			{
				Variable->Set(*Value.Value, ECVF_SetByConsole);
			}
		}
	}

	TArray<FString> CommandsOf(const FString& Variant)
	{
		TArray<FString> Commands;
		Variant.ParseIntoArray(Commands, TEXT("&"));

		for (FString& Command : Commands)
		{
			Command.TrimStartAndEndInline();
		}

		Commands.RemoveAll([](const FString& Command) {
			return Command.IsEmpty();
		});

		return Commands;
	}

	void Run(const FString& Variant, const FStartingValues& Start, UWorld* const World)
	{
		Start.Restore();

		for (const FString& Command : CommandsOf(Variant))
		{
			GEngine->Exec(World, *Command);
		}
	}
}
