#pragma once

#include "CoreMinimal.h"
#include "Templates/ValueOrError.h"

namespace Perihelion
{
	class FGeneratorContext;

	/**
	 * When a step of the Generator runs among the steps it does not need (`FGeneratorStep::Needs` puts every step it
	 * needs before it): the lower order first.
	 */
	namespace StepOrder
	{
		/**
		 * The show's parameter collection, which every material graph reads.
		 */
		inline constexpr int32 ShowCollection = 100;

		/**
		 * The textures the materials sample.
		 */
		inline constexpr int32 Textures = 150;

		/**
		 * The materials the meshes are drawn with.
		 */
		inline constexpr int32 Materials = 200;

		/**
		 * The meshes of the venue and its props.
		 */
		inline constexpr int32 Meshes = 300;

		/**
		 * The crowd and the performer.
		 */
		inline constexpr int32 Crowd = 400;

		/**
		 * The stage's map, last.
		 */
		inline constexpr int32 Map = 900;
	}

	/**
	 * One step of the Generator: a name for `-Only=`, its order and the function that writes its assets into a run.
	 */
	struct FGeneratorStep
	{
		/**
		 * The function that writes a step's assets, failing with the reason.
		 */
		using FRun = TValueOrError<void, FString> (*)(FGeneratorContext& Context);

		/**
		 * The step's name, unique among the steps, which `-Only=` selects it by.
		 */
		FString Name;

		/**
		 * When it runs among the steps it does not need: `StepOrder`'s values, steps of one order by name.
		 */
		int32 Order = 0;

		/**
		 * The steps whose assets it reads, by their names: a run takes them before it, and `-Only=` takes them with it,
		 * so that it never reads what an earlier run left in `Content/` (`FGeneratorContext::EndStep` fails a step that
		 * does).
		 */
		TArray<FString> Needs;

		/**
		 * What it does.
		 */
		FRun Run = nullptr;
	};

	namespace GeneratorSteps
	{
		/**
		 * The steps every step's file registers with `PERIHELION_GENERATOR_STEP`, in registration order.
		 */
		TConstArrayView<FGeneratorStep> Registered();

		/**
		 * Registers a step; `PERIHELION_GENERATOR_STEP` calls it once per step as the module loads.
		 */
		void Register(FGeneratorStep Step);

		/**
		 * The steps a run takes: those named in `Only` (all where it is empty), matched without regard to case, and
		 * every step they need, directly or through another. Each comes after the steps it needs, and otherwise by
		 * order and then by name. Fails, saying why, where two steps share a name, where `Only` or a step's needs name
		 * a step that does not exist, and where steps need one another in a circle.
		 */
		TValueOrError<TArray<FGeneratorStep>, FString> Plan(TConstArrayView<FGeneratorStep> Steps, TConstArrayView<FString> Only);
	}

	/**
	 * Registers a step as its file's static objects are constructed.
	 */
	struct FGeneratorStepRegistrar
	{
		/**
		 * Registers the step, its needs given as the macro's text spells them: names joined by commas, none where the
		 * text is empty.
		 */
		FGeneratorStepRegistrar(const TCHAR* Name, int32 Order, const TCHAR* Needs, FGeneratorStep::FRun Run);
	};
}

/**
 * Defines and registers a step of the Generator, followed by its body, which writes into `Context`. After its name and
 * order come the names of the steps whose assets it reads, if any (`FGeneratorStep::Needs`), on the same line:
 *
 *     PERIHELION_GENERATOR_STEP(Props, Perihelion::StepOrder::Meshes, Materials, EffectMaterials)
 *     {
 *         …
 *         return MakeValue();
 *     }
 *
 * The step is its file's alone, a function of a struct in an anonymous namespace: only a member may be declared in one
 * and have its body follow outside it.
 */
#define PERIHELION_GENERATOR_STEP(StepName, StepOrder, ...)                                                                                                                                                                                                        \
	namespace                                                                                                                                                                                                                                                      \
	{                                                                                                                                                                                                                                                              \
		struct FPerihelionGeneratorStep##StepName                                                                                                                                                                                                                  \
		{                                                                                                                                                                                                                                                          \
			static TValueOrError<void, FString> Run(Perihelion::FGeneratorContext& Context);                                                                                                                                                                       \
		};                                                                                                                                                                                                                                                         \
		const Perihelion::FGeneratorStepRegistrar PerihelionGeneratorStepRegistrar##StepName(TEXT(#StepName), StepOrder, TEXT(#__VA_ARGS__), &FPerihelionGeneratorStep##StepName::Run);                                                                            \
	}                                                                                                                                                                                                                                                              \
	TValueOrError<void, FString> FPerihelionGeneratorStep##StepName::Run(Perihelion::FGeneratorContext& Context)
