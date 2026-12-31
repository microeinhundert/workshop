#include "Stage/ScreenDrawings.h"

#include "Algo/Count.h"
#include "Algo/Transform.h"

#include "Stage/ScreenLimits.h"
#include "Stage/StoreRoom.h"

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

	TOptional<int32> FScreenDrawings::FirstWithoutRoom(const TConstArrayView<FString> Names) const
	{
		return StoreRoom::FirstWithout(Names, Drawings.Num(), MostStored, [this](const FString& Name) {
			return Find(Name).IsValid();
		});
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
