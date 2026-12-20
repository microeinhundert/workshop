#pragma once

#include "CoreMinimal.h"
#include "Templates/ValueOrError.h"

namespace Perihelion
{
	class FGeneratorContext;

	/**
	 * When a step of the Generator runs: what it writes must exist before the steps that read it. A parameter collection before the materials that read it, a texture before the materials that
	 * sample it, materials before the meshes that name them, meshes before the map that places them.
	 */
	namespace StepOrder
	{
		inline constexpr int32 ShowCollection = 100;
		inline constexpr int32 Textures = 150;
		inline constexpr int32 Materials = 200;
		inline constexpr int32 Meshes = 300;
		inline constexpr int32 Crowd = 400;
		inline constexpr int32 Map = 900;
	}

	/** One step of the Generator: a name for `-Only=`, its order and the function that writes its assets into a run. */
	struct FGeneratorStep
	{
		/** The function that writes a step's assets, failing with the reason. */
		using FRun = TValueOrError<void, FString> (*)(FGeneratorContext& Context);

		/** The step's name, unique among the steps, which `-Only=` selects it by. */
		FString Name;

		/** When it runs: `StepOrder`'s values, steps of one order by name. */
		int32 Order = 0;

		/** What it does. */
		FRun Run = nullptr;
	};

	namespace GeneratorSteps
	{
		/** The steps every step's file registers with `PERIHELION_GENERATOR_STEP`, in registration order. */
		TConstArrayView<FGeneratorStep> Registered();

		/** Registers a step; `PERIHELION_GENERATOR_STEP` calls it once per step as the module loads. */
		void Register(FGeneratorStep Step);

		/**
		 * The steps a run takes: those named in `Only` (all where it is empty), matched without regard to case, sorted by order and then by name. Fails, saying why, where two steps share a name or
		 * `Only` names a step that does not exist.
		 */
		TValueOrError<TArray<FGeneratorStep>, FString> Plan(TConstArrayView<FGeneratorStep> Steps, TConstArrayView<FString> Only);
	}

	/** Registers a step as its file's static objects are constructed. */
	struct FGeneratorStepRegistrar
	{
		FGeneratorStepRegistrar(const TCHAR* Name, int32 Order, FGeneratorStep::FRun Run);
	};
}

/**
 * Defines and registers a step of the Generator, followed by its body, which writes into `Context`:
 *
 *     PERIHELION_GENERATOR_STEP(ShowCollection, Perihelion::StepOrder::ShowCollection)
 *     {
 *         …
 *         return MakeValue();
 *     }
 */
#define PERIHELION_GENERATOR_STEP(StepName, StepOrder)                                                                                                                                                                                                             \
	static TValueOrError<void, FString> PerihelionGeneratorStep##StepName(Perihelion::FGeneratorContext& Context);                                                                                                                                                 \
	static const Perihelion::FGeneratorStepRegistrar PerihelionGeneratorStepRegistrar##StepName(TEXT(#StepName), StepOrder, &PerihelionGeneratorStep##StepName);                                                                                                   \
	static TValueOrError<void, FString> PerihelionGeneratorStep##StepName(Perihelion::FGeneratorContext& Context)
