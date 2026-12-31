#pragma once

#include "Dom/JsonObject.h"
#include "Misc/Optional.h"

#include "Stage/Refusal.h"

/**
 * The lists of a document whose shape was found to be right.
 */
namespace Perihelion::JsonLists
{
	/**
	 * The values of a list; none where the field is left out.
	 */
	inline TConstArrayView<TSharedPtr<FJsonValue>> In(const FJsonObject& Object, const TCHAR* const Field)
	{
		const TArray<TSharedPtr<FJsonValue>>* List = nullptr;

		return Object.TryGetArrayField(Field, List) ? *List : TConstArrayView<TSharedPtr<FJsonValue>>();
	}

	/**
	 * The path of a value of a list, below the path of the object that has the list.
	 */
	inline FString PathOf(const FString& Path, const TCHAR* const Field, const int32 Index)
	{
		return FString::Printf(TEXT("%s%s%s[%d]"), *Path, Path.IsEmpty() ? TEXT("") : TEXT("."), Field, Index);
	}

	/**
	 * Why the first object of a list that a rule refuses is refused. The rule is given each with its path.
	 */
	template <typename RuleType> TOptional<FRefusal> RefusalAmong(const FJsonObject& Object, const FString& Path, const TCHAR* const Field, const RuleType& Rule)
	{
		const TConstArrayView<TSharedPtr<FJsonValue>> List = In(Object, Field);

		for (int32 Index = 0; Index < List.Num(); ++Index)
		{
			if (TOptional<FRefusal> Refusal = Rule(*List[Index]->AsObject(), PathOf(Path, Field, Index)))
			{
				return Refusal;
			}
		}

		return {};
	}
}
