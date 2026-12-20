#include "Kernel/GeneratorStep.h"

namespace Perihelion
{
	namespace
	{
		/** The registered steps, built as the module's static objects are constructed, in whatever order the linker puts the files. */
		TArray<FGeneratorStep>& Registry()
		{
			static TArray<FGeneratorStep> Steps;

			return Steps;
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

			for (const FString& Name : Only)
			{
				if (!Names.Contains(Name.ToLower()))
				{
					return MakeError(FString::Printf(TEXT("There is no step named %s; the steps are %s."), *Name, *FString::JoinBy(Steps, TEXT(", "), [](const FGeneratorStep& Step) {
						return Step.Name;
					})));
				}
			}

			TArray<FGeneratorStep> Planned;

			for (const FGeneratorStep& Step : Steps)
			{
				const bool bIsSelected = Only.IsEmpty() || Only.ContainsByPredicate([&Step](const FString& Name) {
					return Name.Equals(Step.Name, ESearchCase::IgnoreCase);
				});

				if (bIsSelected)
				{
					Planned.Add(Step);
				}
			}

			Planned.Sort([](const FGeneratorStep& Left, const FGeneratorStep& Right) {
				return Left.Order != Right.Order ? Left.Order < Right.Order : Left.Name < Right.Name;
			});

			return MakeValue(MoveTemp(Planned));
		}
	}

	FGeneratorStepRegistrar::FGeneratorStepRegistrar(const TCHAR* Name, const int32 Order, const FGeneratorStep::FRun Run)
	{
		GeneratorSteps::Register({.Name = Name, .Order = Order, .Run = Run});
	}
}
