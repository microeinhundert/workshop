#include "Reporting/LogSieve.h"

namespace Perihelion
{
	namespace
	{
		/**
		 * A category the engine fills on every start.
		 */
		struct FNoise
		{
			/**
			 * The category.
			 */
			const TCHAR* Category;

			/**
			 * What it says, and why no fault of the stage's shows in it.
			 */
			const TCHAR* Reason;
		};

		/**
		 * The categories, as the logs of the stage's game runs hold them.
		 */
		constexpr FNoise Noises[] = {
			{TEXT("LogAudioMixerAudioUnit"), TEXT("the sample rate of the Mac's output cannot be asked for, so the engine renders at its own, which the output takes")},
			{TEXT("LogConsoleManager"), TEXT("the engine looks one of its own settings up often")},
			{TEXT("LogEditorDataStorageUI"), TEXT("the editor's columns, whose windows a game run of the editor does not open")},
			{TEXT("LogGenericPlatformMisc"), TEXT("the Mac takes no exit code, said as a run ends")},
			{TEXT("LogSlateStyle"), TEXT("a style of the editor's content browser, which a game run does not load")},
			{TEXT("LogTextureGraph"), TEXT("a plugin of the editor's, whose assets the stage has none of")},
		};
	}

	bool FLogSieve::IsNoise(const FStringView Category)
	{
		for (const FNoise& Noise : Noises)
		{
			if (Category == Noise.Category)
			{
				return true;
			}
		}

		return false;
	}

	bool FLogSieve::Takes(const FString& Category, const double Seconds)
	{
		if (IsNoise(Category))
		{
			return false;
		}

		FLeft& Left = Categories.FindOrAdd(Category, {.Lines = MostAtOnce, .Seconds = Seconds});
		Left.Lines = FMath::Min(MostAtOnce, Left.Lines + ((Seconds - Left.Seconds) / SecondsPerLine));
		Left.Seconds = Seconds;

		if (Left.Lines < 1.0)
		{
			return false;
		}

		Left.Lines -= 1.0;

		return true;
	}
}
