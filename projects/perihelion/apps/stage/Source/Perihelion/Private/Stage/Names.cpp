#include "Stage/Names.h"

#include "Algo/AllOf.h"

namespace Perihelion::Names
{
	namespace
	{
		/**
		 * Whether a character is a letter a name may hold: one of the 26 of the English alphabet, large or small.
		 */
		bool IsLetter(const TCHAR Character)
		{
			return (Character >= TEXT('A') && Character <= TEXT('Z')) || (Character >= TEXT('a') && Character <= TEXT('z'));
		}

		/**
		 * Whether a character may stand in a name after its first.
		 */
		bool IsNameCharacter(const TCHAR Character)
		{
			return IsLetter(Character) || (Character >= TEXT('0') && Character <= TEXT('9')) || Character == TEXT(' ') || Character == TEXT('-') || Character == TEXT('_');
		}
	}

	bool IsWellFormed(const FStringView Name)
	{
		return !Name.IsEmpty() && Name.Len() <= Longest && IsLetter(Name[0]) && Algo::AllOf(Name, IsNameCharacter);
	}
}
