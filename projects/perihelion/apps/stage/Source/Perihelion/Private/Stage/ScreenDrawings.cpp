#include "Stage/ScreenDrawings.h"

#include "Algo/AnyOf.h"
#include "Algo/Count.h"
#include "Algo/Transform.h"

#include "Stage/ScreenLimits.h"

namespace Perihelion
{
	void FScreenDrawings::Store(const FBuilt& Built)
	{
		check(Built.Drawing.IsValid());
		const FStringView Name = Built.Name;
		FNamed* const Held = Drawings.FindByKey(Name);

		// One that was removed is stored for the first time again, so it stands last among those stored.
		if (Held && !Held->bIsRemoved)
		{
			Held->Drawing = Built.Drawing;

			return;
		}

		Drawings.RemoveAll([Name](const FNamed& Kept) {
			return Kept == Name;
		});
		Drawings.Add({.Name = Built.Name, .Drawing = Built.Drawing});
	}

	void FScreenDrawings::Remove(const FStringView Name)
	{
		if (FNamed* const Held = Drawings.FindByKey(Name))
		{
			Held->bIsRemoved = true;
		}
	}

	bool FScreenDrawings::IsNamedIn(const TConstArrayView<FPerihelionScreenLayer> Layers, const TConstArrayView<FPerihelionScreenOverride> Overrides, const FStringView Name)
	{
		/**
		 * Whether a layer or an override names it, to show or to mask with.
		 */
		const auto Names = [Name](const FPerihelionScreenLayerParameters& Asked) {
			return Name.Equals(Asked.Drawing, ESearchCase::IgnoreCase) || Name.Equals(Asked.Mask.Drawing, ESearchCase::IgnoreCase);
		};

		return Algo::AnyOf(Layers, Names) || Algo::AnyOf(Overrides, Names);
	}

	TArray<FString> FScreenDrawings::Kept() const
	{
		TArray<FString> Names;
		Algo::TransformIf(Drawings, Names, &FNamed::bIsRemoved, &FNamed::Name);

		return Names;
	}

	void FScreenDrawings::LetGo(const TFunctionRef<bool(const FString& Name)>& IsNamed)
	{
		Drawings.RemoveAll([&IsNamed](const FNamed& Held) {
			return Held.bIsRemoved && !IsNamed(Held.Name);
		});
	}

	FScreenDrawings::FShared FScreenDrawings::Find(const FStringView Name) const
	{
		const FNamed* const Held = Drawings.FindByKey(Name);

		return Held ? Held->Drawing : FShared();
	}

	bool FScreenDrawings::IsStored(const FStringView Name) const
	{
		const FNamed* const Held = Drawings.FindByKey(Name);

		return Held != nullptr && !Held->bIsRemoved;
	}

	int32 FScreenDrawings::Num() const
	{
		return static_cast<int32>(Algo::CountIf(Drawings, [](const FNamed& Held) {
			return !Held.bIsRemoved;
		}));
	}

	TArray<FPerihelionScreenDrawingState> FScreenDrawings::States() const
	{
		TArray<FPerihelionScreenDrawingState> States;

		for (const FNamed& Held : Drawings)
		{
			if (Held.bIsRemoved)
			{
				continue;
			}

			FPerihelionScreenDrawingState& State = States.AddDefaulted_GetRef();
			State.Name = Held.Name;

			for (const FSvgName& Element : Held.Drawing->Names)
			{
				if (Element.Id.Len() <= ScreenLimits::LongestElementId)
				{
					State.Elements.Add(Element.Id);
				}
			}
		}

		return States;
	}
}
