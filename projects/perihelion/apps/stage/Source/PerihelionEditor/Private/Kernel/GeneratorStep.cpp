#include "Kernel/GeneratorStep.h"

#include "Algo/AllOf.h"
#include "Algo/AnyOf.h"

namespace Perihelion
{
	namespace
	{
		/**
		 * The registered steps, built as the module's static objects are constructed, in whatever order the linker puts
		 * the files.
		 */
		TArray<FGeneratorStep>& Registry()
		{
			static TArray<FGeneratorStep> Steps;

			return Steps;
		}

		/**
		 * Whether a name selects a step, as `-Only=` and a step's needs name it: without regard to case.
		 */
		auto IsNameOf(const FGeneratorStep& Step)
		{
			return [&Step](const FString& Name) {
				return Name.Equals(Step.Name, ESearchCase::IgnoreCase);
			};
		}

		/**
		 * The places in `Steps` of the steps a step needs; a need no step is named is not among them.
		 */
		TArray<int32> NeedsOf(const TConstArrayView<FGeneratorStep> Steps, const FGeneratorStep& Step)
		{
			TArray<int32> Needs;

			for (int32 Index = 0; Index < Steps.Num(); ++Index)
			{
				if (Step.Needs.ContainsByPredicate(IsNameOf(Steps[Index])))
				{
					Needs.Add(Index);
				}
			}

			return Needs;
		}

		/**
		 * Whether a step runs before another where neither needs the other: by order, then by name.
		 */
		bool RunsBefore(const FGeneratorStep& Left, const FGeneratorStep& Right)
		{
			return Left.Order != Right.Order ? Left.Order < Right.Order : Left.Name < Right.Name;
		}

		/**
		 * The names of the steps in a circle of needs, from steps none of which can be placed, joined by commas in the
		 * order of their names: a step that no other of them needs is only waiting for the circle, and is left out
		 * until none is left that waits.
		 */
		FString CircleOf(const TConstArrayView<FGeneratorStep> Steps, TSet<int32> Stuck)
		{
			for (bool bIsWaiting = true; bIsWaiting;)
			{
				bIsWaiting = false;

				for (auto Index = Stuck.CreateIterator(); Index; ++Index)
				{
					const bool bIsNeeded = Algo::AnyOf(Stuck, [&Steps, Waiting = *Index](const int32 Other) {
						return NeedsOf(Steps, Steps[Other]).Contains(Waiting);
					});

					if (!bIsNeeded)
					{
						Index.RemoveCurrent();
						bIsWaiting = true;
					}
				}
			}

			TArray<FString> Names;

			for (const int32 Index : Stuck)
			{
				Names.Add(Steps[Index].Name);
			}

			Names.Sort();

			return FString::Join(Names, TEXT(", "));
		}

		/**
		 * Fails where two steps share a name, or where `-Only=` or a step's needs name no step, naming the steps there
		 * are.
		 */
		TValueOrError<void, FString> CheckNames(const TConstArrayView<FGeneratorStep> Steps, const TConstArrayView<FString> Only)
		{
			TSet<FString> Names;

			for (const FGeneratorStep& Step : Steps)
			{
				bool bIsDuplicate = false;
				Names.Add(Step.Name.ToLower(), &bIsDuplicate);

				if (bIsDuplicate)
				{
					return MakeError(FString::Printf(TEXT("Two steps are named %s."), *Step.Name));
				}
			}

			const FString AllSteps = FString::JoinBy(Steps, TEXT(", "), [](const FGeneratorStep& Step) {
				return Step.Name;
			});

			for (const FString& Name : Only)
			{
				if (!Names.Contains(Name.ToLower()))
				{
					return MakeError(FString::Printf(TEXT("There is no step named %s; the steps are %s."), *Name, *AllSteps));
				}
			}

			for (const FGeneratorStep& Step : Steps)
			{
				for (const FString& Need : Step.Needs)
				{
					if (!Names.Contains(Need.ToLower()))
					{
						return MakeError(FString::Printf(TEXT("The step %s needs %s, which is no step's name; the steps are %s."), *Step.Name, *Need, *AllSteps));
					}
				}
			}

			return MakeValue();
		}

		/**
		 * The places in `Steps` of the steps a run takes: those `-Only=` names (every step where it names none), then
		 * every step one of them needs, directly or through another.
		 */
		TSet<int32> TakenBy(const TConstArrayView<FGeneratorStep> Steps, const TConstArrayView<FString> Only)
		{
			TSet<int32> Taken;
			TArray<int32> Next;

			for (int32 Index = 0; Index < Steps.Num(); ++Index)
			{
				if (Only.IsEmpty() || Only.ContainsByPredicate(IsNameOf(Steps[Index])))
				{
					Next.Add(Index);
				}
			}

			while (!Next.IsEmpty())
			{
				const int32 Index = Next.Pop();
				bool bIsTaken = false;
				Taken.Add(Index, &bIsTaken);

				if (!bIsTaken)
				{
					Next.Append(NeedsOf(Steps, Steps[Index]));
				}
			}

			return Taken;
		}

		/**
		 * Of the steps taken and not yet placed, the place of the first by order and then by name whose needs are all
		 * placed, or `INDEX_NONE` where none is ready.
		 */
		int32 NextReady(const TConstArrayView<FGeneratorStep> Steps, const TSet<int32>& Taken, const TSet<int32>& Placed)
		{
			int32 First = INDEX_NONE;

			for (const int32 Index : Taken)
			{
				const bool bIsReady = !Placed.Contains(Index) && Algo::AllOf(NeedsOf(Steps, Steps[Index]), [&Placed](const int32 Need) {
					return Placed.Contains(Need);
				});

				if (bIsReady && (First == INDEX_NONE || RunsBefore(Steps[Index], Steps[First])))
				{
					First = Index;
				}
			}

			return First;
		}
	}

	namespace GeneratorSteps
	{
		TConstArrayView<FGeneratorStep> Registered()
		{
			return Registry();
		}

		void Register(FGeneratorStep Step)
		{
			Registry().Add(MoveTemp(Step));
		}

		TValueOrError<TArray<FGeneratorStep>, FString> Plan(const TConstArrayView<FGeneratorStep> Steps, const TConstArrayView<FString> Only)
		{
			if (TValueOrError<void, FString> Checked = CheckNames(Steps, Only); Checked.HasError())
			{
				return MakeError(Checked.StealError());
			}

			const TSet<int32> Taken = TakenBy(Steps, Only);
			TArray<FGeneratorStep> Planned;
			TSet<int32> Placed;

			while (Placed.Num() < Taken.Num())
			{
				const int32 First = NextReady(Steps, Taken, Placed);

				if (First == INDEX_NONE)
				{
					return MakeError(FString::Printf(TEXT("The steps %s need one another in a circle."), *CircleOf(Steps, Taken.Difference(Placed))));
				}

				Placed.Add(First);
				Planned.Add(Steps[First]);
			}

			return MakeValue(MoveTemp(Planned));
		}
	}

	FGeneratorStepRegistrar::FGeneratorStepRegistrar(const TCHAR* Name, const int32 Order, const TCHAR* Needs, const FGeneratorStep::FRun Run)
	{
		TArray<FString> Named;
		FString(Needs).ParseIntoArray(Named, TEXT(","));

		for (FString& Need : Named)
		{
			Need.TrimStartAndEndInline();
		}

		GeneratorSteps::Register({.Name = Name, .Order = Order, .Needs = MoveTemp(Named), .Run = Run});
	}
}
