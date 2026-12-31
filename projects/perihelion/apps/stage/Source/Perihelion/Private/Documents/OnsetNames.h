#pragma once

#include "Containers/UnrealString.h"

#include "Score/MeasuredMusic.h"

/**
 * The kinds of sounds as both documents of a Track name them.
 */
namespace Perihelion::OnsetNames
{
	/**
	 * The names, in the order of `EOnset`.
	 */
	inline constexpr const TCHAR* All[] = {TEXT("Kick"), TEXT("Snare"), TEXT("Hat"), TEXT("Other")};
	static_assert(UE_ARRAY_COUNT(All) == OnsetKinds);

	/**
	 * The kind of a sound a name stands for, one that the shape of a document took.
	 */
	inline EOnset Named(const FString& Name)
	{
		for (int32 Kind = 0; Kind < OnsetKinds; ++Kind)
		{
			if (Name.Equals(All[Kind], ESearchCase::CaseSensitive))
			{
				return static_cast<EOnset>(Kind);
			}
		}

		checkNoEntry();

		return EOnset::Other;
	}
}
