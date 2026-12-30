#include "Reporting/TextCleaner.h"

#include "HAL/PlatformProcess.h"
#include "Misc/CString.h"
#include "Misc/FileHelper.h"
#include "Misc/Guid.h"
#include "Misc/Paths.h"
#include "Templates/Function.h"

#include "Screens/WrittenText.h"

#include <pwd.h>
#include <unistd.h>

#if PLATFORM_MAC
#include "Mac/MacSystemIncludes.h"

#include <SystemConfiguration/SystemConfiguration.h>
#endif

namespace Perihelion
{
	namespace
	{
		/**
		 * The fewest letters of a name in ASCII that is looked for.
		 */
		constexpr int32 FewestLetters = 2;

		/**
		 * The machine's own address, which tells nothing of whose machine it is.
		 */
		constexpr const TCHAR* Loopback = TEXT("127.0.0.1");

		/**
		 * The text with every match of a pattern replaced by what a
		 * function makes of it, which is given the matcher at the match.
		 */
		FString Replaced(const FString& Text, const FRegexPattern& Pattern, const TFunctionRef<FString(FRegexMatcher&)>& Replacement)
		{
			FRegexMatcher Matcher(Pattern, Text);
			FString Result;
			int32 End = 0;

			while (Matcher.FindNext())
			{
				const int32 Beginning = Matcher.GetMatchBeginning();
				Result += Text.Mid(End, Beginning - End);
				End = Matcher.GetMatchEnding();
				Result += Replacement(Matcher);
			}

			return End == 0 ? Text : Result + Text.Mid(End);
		}

		/**
		 * The text with every match of a pattern replaced by the same text.
		 */
		FString Replaced(const FString& Text, const FRegexPattern& Pattern, const TCHAR* const Replacement)
		{
			return Replaced(Text, Pattern, [Replacement](FRegexMatcher&) {
				return FString(Replacement);
			});
		}

		/**
		 * The words of a text, without what stands between them.
		 */
		TArray<FString> WordsOf(const FString& Text)
		{
			static const FRegexPattern Word(TEXT("[\\p{L}\\p{M}\\p{N}]+"));
			FRegexMatcher Matcher(Word, Text);
			TArray<FString> Words;

			while (Matcher.FindNext())
			{
				Words.Add(Matcher.GetCaptureGroup(0));
			}

			return Words;
		}

		/**
		 * A name in every form a machine writes it in: its accents as part of their letters and behind them, both of
		 * which paths and names use, none, as in the name of a machine or an account, and `ue` for `ü`.
		 */
		TArray<FString> FormsOf(const FString& Name)
		{
			TArray<FString> Forms{Name};

			if (!FCString::IsPureAnsi(*Name))
			{
				const FString Apart = WrittenText::Decomposed(Name);
				FString Bare;
				FString Spelled;

				for (const TCHAR Letter : Apart)
				{
					const bool bIsAccent = Letter >= 0x0300 && Letter <= 0x036F;

					if (!bIsAccent)
					{
						Bare += Letter;
						Spelled += Letter;
					}
					else if (Letter == 0x0308)
					{
						Spelled += TEXT('e');
					}
				}

				Spelled.ReplaceInline(TEXT("ß"), TEXT("ss"));
				Forms.Append({WrittenText::Composed(Name), Apart, Bare, Spelled});
			}

			return Forms;
		}

		/**
		 * Whether two characters or more tell a name from any other word, or it stands
		 * in a script in which one does. A sign alone, such as a dash, tells nothing.
		 */
		bool IsLookedFor(const FString& Name)
		{
			return !WordsOf(Name).IsEmpty() && (Name.Len() >= FewestLetters || !FCString::IsPureAnsi(*Name));
		}

		/**
		 * A text as a pattern that finds nothing but it.
		 */
		FString Literally(const FString& Text)
		{
			FString Pattern;

			for (const TCHAR Letter : Text)
			{
				if (Letter < 0x80 && !FChar::IsAlnum(Letter))
				{
					Pattern += TEXT('\\');
				}

				Pattern += Letter;
			}

			return Pattern;
		}

		/**
		 * What finds the names in a text.
		 */
		FRegexPattern PatternOf(const TArray<FString>& Names)
		{
			TArray<FString> Looked;

			for (const FString& Name : Names)
			{
				for (const FString& Form : FormsOf(Name))
				{
					if (IsLookedFor(Form))
					{
						Looked.AddUnique(Form);
					}
				}
			}

			// The longest first, so that a name within another is found after it.
			Looked.StableSort([](const FString& First, const FString& Second) {
				return First.Len() > Second.Len();
			});

			TArray<FString> Anywhere;
			TArray<FString> AsWords;

			for (const FString& Name : Looked)
			{
				if (!FCString::IsPureAnsi(*Name))
				{
					Anywhere.Add(Literally(Name));
				}
				else
				{
					AsWords.Add(FString::Printf(TEXT("(?%s:%s)"), Name.Len() == FewestLetters ? TEXT("-i") : TEXT(""), *Literally(Name)));
				}
			}

			TArray<FString> Parts;

			if (!Anywhere.IsEmpty())
			{
				Parts.Add(FString::Join(Anywhere, TEXT("|")));
			}

			if (!AsWords.IsEmpty())
			{
				// A space in an address of a file is `%20`, whose digits are no part of the word behind it.
				Parts.Add(FString::Printf(TEXT("(?:(?<![\\p{L}\\p{N}])|(?<=%%[0-9a-f]{2}))(?:%s)s?\\d*(?![\\p{L}\\p{N}])"), *FString::Join(AsWords, TEXT("|"))));
			}

			// Without a name, a pattern that finds nothing.
			return FRegexPattern(Parts.IsEmpty() ? FString(TEXT("(?!)")) : FString::Join(Parts, TEXT("|")), ERegexPatternFlags::CaseInsensitive);
		}

		/**
		 * Whether a part of a name says anything of whose it is: a number stands in too many other texts.
		 */
		bool HasLetter(const FString& Name)
		{
			static const FRegexPattern Letter(TEXT("\\p{L}"));

			return FRegexMatcher(Letter, Name).FindNext();
		}

		/**
		 * A person's whole name, each word of it, and the words joined,
		 * as in the name of an account; no part without a letter.
		 */
		TArray<FString> NamesOfPerson(const FString& WholeName)
		{
			TArray<FString> Parts;
			WholeName.ParseIntoArrayWS(Parts);
			TArray<FString> Names{WholeName, FString::Join(WordsOf(WholeName), TEXT(""))};

			for (const FString& Part : Parts)
			{
				const TArray<FString> Words = WordsOf(Part);
				Names.Append({Part, FString::Join(Words, TEXT(""))});
				Names.Append(Words);
			}

			Names.RemoveAll([](const FString& Name) {
				return !HasLetter(Name);
			});

			return Names;
		}

#if PLATFORM_MAC
		/**
		 * The person's whole name in what the account holds of them, which is nothing else on a Mac.
		 */
		FString WholeNameIn(const FString& Account)
		{
			return Account;
		}

		/**
		 * The name the machine's owner gave it, as the system's settings show it; empty where there is none.
		 */
		FString ShownMachineName()
		{
			const CFStringRef Shown = SCDynamicStoreCopyComputerName(nullptr, nullptr);

			if (!Shown)
			{
				return FString();
			}

			FString Name(Shown);
			CFRelease(Shown);

			return Name;
		}
#else
		/**
		 * The person's whole name in what the account holds of them, before
		 * the room and the telephones that follow it behind commas on Linux.
		 */
		FString WholeNameIn(const FString& Account)
		{
			FString WholeName;
			FString Rest;

			return Account.Split(TEXT(","), &WholeName, &Rest) ? WholeName : Account;
		}

		/**
		 * The name the machine's owner gave it, as the system's settings
		 * show it (`machine-info(5)`); empty where there is none.
		 */
		FString ShownMachineName()
		{
			FString Text;
			FFileHelper::LoadFileToString(Text, TEXT("/etc/machine-info"), FFileHelper::EHashOptions::None, FILEREAD_Silent);
			TArray<FString> Lines;
			Text.ParseIntoArrayLines(Lines);

			for (FString& Line : Lines)
			{
				if (Line.RemoveFromStart(TEXT("PRETTY_HOSTNAME="), ESearchCase::CaseSensitive))
				{
					return Line.TrimQuotes();
				}
			}

			return FString();
		}
#endif

		/**
		 * The names of the person whose machine it is, as the account holds
		 * them, and the machine's, as the network and as its owner write it.
		 */
		TArray<FString> NamesOfThisMachine()
		{
			const FString Machine = FPlatformProcess::ComputerName();
			TArray<FString> Names{FPlatformProcess::UserName(false), Machine, ShownMachineName()};
			FString Host;
			FString Domain;

			// A machine called by its address has a number there.
			if (Machine.Split(TEXT("."), &Host, &Domain) && HasLetter(Host))
			{
				Names.Add(Host);
			}

			if (const passwd* const Account = getpwuid(getuid()))
			{
				Names.Add(UTF8_TO_TCHAR(Account->pw_name));
				Names.Append(NamesOfPerson(WholeNameIn(UTF8_TO_TCHAR(Account->pw_gecos))));
			}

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

	FTextCleaner::FTextCleaner(TArray<FPlace> Places, const TArray<FString>& Names) : Places(MoveTemp(Places)), Names(PatternOf(Names))
	{
		this->Places.RemoveAll([](const FPlace& Place) {
			return Place.Folder.IsEmpty();
		});
		this->Places.StableSort([](const FPlace& First, const FPlace& Second) {
			return First.Folder.Len() > Second.Folder.Len();
		});
	}

	FTextCleaner FTextCleaner::OfThisMachine(const FString& Consent)
	{
		return FTextCleaner({{Consent, TEXT("<consent>")}, {WholePath(FPaths::ProjectDir()), TEXT("<stage>")}, {WholePath(FPaths::RootDir()), TEXT("<engine>")}, {WholePath(FPlatformProcess::UserHomeDir()), TEXT("~")}}, NamesOfThisMachine());
	}

	FString FTextCleaner::Clean(const FString& Text) const
	{
		static const FRegexPattern Page(TEXT("([a-z][a-z0-9+.\\-]*://)(?:[^\\s\"'/<>@]*@)?([^\\s\"'#<>?]*)(?:[#?][^\\s\"'<>)]*)?"), ERegexPatternFlags::CaseInsensitive);
		static const FRegexPattern Home(TEXT("/(Users|home)/[^/\\s\"'<>:|]+"));
		static const FRegexPattern Temporary(TEXT("(/private)?/var/folders/[^/\\s]+/[^/\\s]+"));
		static const FRegexPattern Volume(TEXT("/Volumes/[^/\\n\"]+"));
		static const FRegexPattern Address(TEXT("(?<![0-9.])(\\d{1,3}\\.){3}\\d{1,3}(?![0-9.])"));
		static const FRegexPattern LongAddress(TEXT("(?<![0-9a-zA-Z:])([0-9a-fA-F]{1,4}:){7}[0-9a-fA-F]{1,4}(?![0-9a-zA-Z:])|(?<![0-9a-zA-Z:])([23][0-9a-fA-F]{3}|[fF][c-eC-E][0-9a-fA-F]{2}):(?=[0-9a-fA-F:]*:)[0-9a-fA-F:]+"));

		FString Result = Text;

		for (const FPlace& Place : Places)
		{
			Result.ReplaceInline(*Place.Folder, *Place.Name, ESearchCase::IgnoreCase);
		}

		FGuid Identifier;

		// A group of an identifier's digits may read as a name, and
		// a stack is not read without its modules' identifiers.
		if (FGuid::ParseExact(Result, EGuidFormats::DigitsWithHyphens, Identifier))
		{
			return Result;
		}

		Result = Replaced(Result, Page, [](FRegexMatcher& Found) {
			return Found.GetCaptureGroup(1) + Found.GetCaptureGroup(2);
		});

		Result = Replaced(Result, Home, TEXT("~"));
		Result = Replaced(Result, Temporary, TEXT("<temporary>"));
		Result = Replaced(Result, Volume, TEXT("<volume>"));
		Result = Replaced(Result, Address, [](FRegexMatcher& Found) {
			return Found.GetCaptureGroup(0) == Loopback ? FString(Loopback) : FString(TEXT("<address>"));
		});
		Result = Replaced(Result, LongAddress, TEXT("<address>"));

		return Replaced(Result, Names, TEXT("<name>"));
	}
}
