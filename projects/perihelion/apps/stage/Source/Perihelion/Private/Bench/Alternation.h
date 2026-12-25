#pragma once

#include "CoreMinimal.h"

class UWorld;

/**
 * The variants of `Perihelion.Alternate`, each a line of console commands joined by `&`, run in turn inside one run.
 * Every variant starts from the console variables' values the run began with: a variable one variant sets is set back
 * before the next runs, so no variant is measured with settings it did not ask for.
 */
namespace Perihelion::Alternation
{
	/**
	 * The console variables the variants set (a command whose first word names one), each once, with the value it held
	 * before the first variant ran.
	 */
	class FStartingValues
	{
	public:
		/**
		 * Reads the values the variants' variables hold now, before any variant runs.
		 */
		static FStartingValues Of(TConstArrayView<FString> Variants);

		/**
		 * The variables' names, in the order the variants first set them.
		 */
		TArray<FString> Names() const;

		/**
		 * Sets every variable back to the value it held when the values were read.
		 */
		void Restore() const;

	private:
		/**
		 * Each variable's name and its value as text.
		 */
		TArray<TPair<FString, FString>> Values;
	};

	/**
	 * The commands of one variant, as `&` joins them, each trimmed.
	 */
	TArray<FString> CommandsOf(const FString& Variant);

	/**
	 * Sets every variable back to where the run began, then runs the variant's commands in the world.
	 */
	void Run(const FString& Variant, const FStartingValues& Start, UWorld* World);
}
