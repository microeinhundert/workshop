#include "Reporting/TextCleaner.h"

#include "HAL/PlatformProcess.h"
#include "Internationalization/Regex.h"
#include "Misc/Paths.h"
#include "Templates/Function.h"

#if PLATFORM_MAC
#include <pwd.h>
#include <unistd.h>
#endif

namespace Perihelion
{
	namespace
	{
		/**
		 * The fewest letters of a name that is looked for.
		 */
		constexpr int32 FewestLetters = 3;

		/**
		 * The Mac's own address, which tells nothing of whose Mac it is.
		 */
		constexpr const TCHAR* Loopback = TEXT("127.0.0.1");

		/**
		 * The text with every match of a pattern replaced by what a function makes of it.
		 */
		FString Replaced(const FString& Text, const FRegexPattern& Pattern, const TFunctionRef<FString(const FString&)> Replacement)
		{
			FRegexMatcher Matcher(Pattern, Text);
			FString Result;
			int32 End = 0;

			while (Matcher.FindNext())
			{
				const int32 Beginning = Matcher.GetMatchBeginning();
				Result += Text.Mid(End, Beginning - End);
				End = Matcher.GetMatchEnding();
				Result += Replacement(Text.Mid(Beginning, End - Beginning));
			}

			return End == 0 ? Text : Result + Text.Mid(End);
		}

		/**
		 * The text with every match of a pattern replaced by the same text.
		 */
		FString Replaced(const FString& Text, const FRegexPattern& Pattern, const TCHAR* const Replacement)
		{
			return Replaced(Text, Pattern, [Replacement](const FString&) {
				return FString(Replacement);
			});
		}

		/**
		 * The text with a name replaced wherever it stands as a word of its own.
		 */
		FString WithoutName(const FString& Text, const FString& Name)
		{
			FString Result;
			int32 End = 0;
			int32 From = 0;

			while (true)
			{
				const int32 Found = Text.Find(Name, ESearchCase::IgnoreCase, ESearchDir::FromStart, From);

				if (Found == INDEX_NONE)
				{
					break;
				}

				const int32 After = Found + Name.Len();
				const bool bIsWord = (Found == 0 || !FChar::IsAlnum(Text[Found - 1])) && (After == Text.Len() || !FChar::IsAlnum(Text[After]));

				if (bIsWord)
				{
					Result += Text.Mid(End, Found - End) + TEXT("<name>");
					End = After;
				}

				From = bIsWord ? After : Found + 1;
			}

			return End == 0 ? Text : Result + Text.Mid(End);
		}

		/**
		 * The names of the person whose Mac it is, as the account holds them, each word of them, and the machine's.
		 */
		TArray<FString> NamesOfThisMac()
		{
			const FString Machine = FPlatformProcess::ComputerName();
			TArray<FString> Names{FPlatformProcess::UserName(false), Machine};
			FString Host;
			FString Domain;

			if (Machine.Split(TEXT("."), &Host, &Domain))
			{
				Names.Add(Host);
			}

#if PLATFORM_MAC
			if (const passwd* const Account = getpwuid(getuid()))
			{
				TArray<FString> Words;
				FString(UTF8_TO_TCHAR(Account->pw_gecos)).ParseIntoArrayWS(Words);
				Names.Add(UTF8_TO_TCHAR(Account->pw_name));
				Names.Append(Words);
			}
#endif

			return Names;
		}

		/**
		 * A folder's whole path without a slash at its end.
		 */
		FString WholePath(const FString& Folder)
		{
			FString Path = FPaths::ConvertRelativePathToFull(Folder);
			FPaths::NormalizeDirectoryName(Path);

			return Path;
		}
	}

	FTextCleaner::FTextCleaner(TArray<FPlace> Places, const TArray<FString>& Names) : Places(MoveTemp(Places))
	{
		for (const FString& Name : Names)
		{
			if (Name.Len() >= FewestLetters)
			{
				this->Names.AddUnique(Name);
			}
		}

		this->Places.RemoveAll([](const FPlace& Place) {
			return Place.Folder.IsEmpty();
		});
		this->Places.StableSort([](const FPlace& First, const FPlace& Second) {
			return First.Folder.Len() > Second.Folder.Len();
		});
		this->Names.StableSort([](const FString& First, const FString& Second) {
			return First.Len() > Second.Len();
		});
	}

	FTextCleaner FTextCleaner::OfThisMac()
	{
		return FTextCleaner({{WholePath(FPaths::ProjectDir()), TEXT("<stage>")}, {WholePath(FPaths::RootDir()), TEXT("<engine>")}, {WholePath(FPlatformProcess::UserHomeDir()), TEXT("~")}}, NamesOfThisMac());
	}

	FString FTextCleaner::Clean(const FString& Text) const
	{
		static const FRegexPattern Home(TEXT("/(Users|home)/[^/\\s\"'<>:|]+"));
		static const FRegexPattern Temporary(TEXT("(/private)?/var/folders/[^/\\s]+/[^/\\s]+"));
		static const FRegexPattern Volume(TEXT("/Volumes/[^/\\n\"]+"));
		static const FRegexPattern Address(TEXT("(?<![0-9.])(\\d{1,3}\\.){3}\\d{1,3}(?![0-9.])"));
		static const FRegexPattern LongAddress(TEXT("(?<![0-9a-zA-Z:])([0-9a-fA-F]{1,4}:){7}[0-9a-fA-F]{1,4}(?![0-9a-zA-Z:])|(?<![0-9a-zA-Z:])([23]\\d[0-9a-fA-F]{2}|[fF][c-eC-E][0-9a-fA-F]{2}):(?=[0-9a-fA-F:]*:)[0-9a-fA-F:]+"));

		FString Result = Text;

		for (const FPlace& Place : Places)
		{
			Result.ReplaceInline(*Place.Folder, *Place.Name, ESearchCase::IgnoreCase);
		}

		Result = Replaced(Result, Home, TEXT("~"));
		Result = Replaced(Result, Temporary, TEXT("<temporary>"));
		Result = Replaced(Result, Volume, TEXT("<volume>"));
		Result = Replaced(Result, Address, [](const FString& Found) {
			return Found == Loopback ? Found : FString(TEXT("<address>"));
		});
		Result = Replaced(Result, LongAddress, TEXT("<address>"));

		for (const FString& Name : Names)
		{
			Result = WithoutName(Result, Name);
		}

		return Result;
	}
}
