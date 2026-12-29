#pragma once

#include "PerihelionScreenDrawingState.h"
#include "PerihelionScreenLayer.h"
#include "PerihelionScreenOverride.h"
#include "Svg/SvgDrawing.h"

namespace Perihelion
{
	/**
	 * The desk's drawings: SVGs ready to be drawn, under names that a layer of the screens'
	 * content shows them by. The Director stores and removes them. One that is removed while
	 * a preset or a use names it is kept for those, though no command can name it any more.
	 */
	class FScreenDrawings
	{
	public:
		/**
		 * The most drawings the desk holds, those counted that were removed and are only kept.
		 */
		static constexpr int32 MostStored = 32;

		/**
		 * A drawing, which nothing writes: whoever shows it shares it, on other threads too.
		 */
		using FShared = TSharedPtr<const FSvgDrawing>;

		/**
		 * A drawing and the name to store it under.
		 */
		struct FBuilt
		{
			/**
			 * The name.
			 */
			FString Name;

			/**
			 * The drawing.
			 */
			FShared Drawing;
		};

		/**
		 * Stores a drawing under its name, in place of the one that had, for what names it already too.
		 */
		void Store(const FBuilt& Built);

		/**
		 * Removes a stored drawing, but keeps it for what names it until `LetGo` finds that nothing does.
		 */
		void Remove(FStringView Name);

		/**
		 * Whether a stack of layers, with what a use's overrides change in it, names a drawing.
		 */
		static bool IsNamedIn(TConstArrayView<FPerihelionScreenLayer> Layers, TConstArrayView<FPerihelionScreenOverride> Overrides, FStringView Name);

		/**
		 * The names of the removed drawings that are kept.
		 */
		TArray<FString> Kept() const;

		/**
		 * Lets go of the removed drawings that nothing names any more.
		 */
		void LetGo(const TFunctionRef<bool(const FString& Name)>& IsNamed);

		/**
		 * The drawing under a name, stored or kept; none where there is none.
		 */
		FShared Find(FStringView Name) const;

		/**
		 * Whether a drawing is stored under a name.
		 */
		bool IsStored(FStringView Name) const;

		/**
		 * How many are stored.
		 */
		int32 Num() const;

		/**
		 * Every stored drawing as the state reports it, in the order they were first stored.
		 */
		TArray<FPerihelionScreenDrawingState> States() const;

	private:
		/**
		 * A drawing under its name.
		 */
		struct FNamed
		{
			/**
			 * The name.
			 */
			FString Name;

			/**
			 * The drawing.
			 */
			FShared Drawing;

			/**
			 * Whether it was removed and is only kept.
			 */
			bool bIsRemoved = false;

			/**
			 * Whether it goes by a name.
			 */
			bool operator==(const FStringView Other) const
			{
				return Other.Equals(Name, ESearchCase::IgnoreCase);
			}
		};

		/**
		 * The drawings, each name once.
		 */
		TArray<FNamed> Drawings;
	};
}
