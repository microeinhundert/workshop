#include "Light/LightReachCheck.h"

#if WITH_EDITOR

#include "Components/PrimitiveComponent.h"
#include "Engine/World.h"
#include "EngineUtils.h"
#include "HAL/IConsoleManager.h"
#include "Logging/StructuredLog.h"

#include "PerihelionStage.h"
#include "Stage/StageLog.h"
#include "StageSpace.h"

namespace
{
	using namespace Perihelion;

	/**
	 * How far a ray is asked to run, metres: past the hall's farthest corner.
	 */
	constexpr double Farthest = 200.0;

	/**
	 * How many rays that end apart are named, so a stage that is wholly wrong does not fill the log.
	 */
	constexpr int32 MostNamed = 12;

	/**
	 * Whether two reaches end in one place; both past the farthest are one.
	 */
	bool IsSame(const double One, const double Other)
	{
		return FMath::Abs(One - Other) < LightReachCheck::Tolerance;
	}

	/**
	 * How far along a ray the search for the next surface starts behind the last, metres.
	 */
	constexpr double PastSurface = 0.001;

	/**
	 * How far a ray runs by the stage's triangles, metres, `Farthest` where nothing stops it, leaving
	 * out what it meets before a distance along it.
	 */
	double ReachOf(const FLightStops& Stops, const FLightRays& Light, const FVector& Along, const double From)
	{
		const TOptional<FLightStop> Stop = Stops.First(Light.Start + From * Along, Along, Farthest - From, Light.PassedOver);

		return Stop ? From + Stop->Distance : Farthest;
	}

	/**
	 * Whether something holds for a ray that passes this one within the grazing distance where this one has run a
	 * distance: rays all round it are tried, down to a thirty-second of the grazing distance, since a surface met at
	 * a glance falls away by decimetres within a few millimetres.
	 */
	bool HoldsBeside(const FVector& Along, const double Distance, const TFunctionRef<bool(const FVector&)> Holds)
	{
		constexpr int32 Beside = 16;
		constexpr int32 Halvings = 6;
		FVector Right;
		FVector Up;
		Along.FindBestAxisVectors(Right, Up);

		for (int32 Halving = 0; Halving < Halvings; ++Halving)
		{
			const double Off = LightReachCheck::GrazeMetres / (1 << Halving) / FMath::Max(Distance, 0.1);

			for (int32 Turn = 0; Turn < Beside; ++Turn)
			{
				const double Round = UE_DOUBLE_TWO_PI * Turn / Beside;

				if (Holds((Along + Off * (FMath::Cos(Round) * Right + FMath::Sin(Round) * Up)).GetSafeNormal()))
				{
					return true;
				}
			}
		}

		return false;
	}

	/**
	 * Whether edges explain that a ray ends elsewhere on the graphics card than by the stage's triangles.
	 *
	 * Where it ran on past surfaces the triangles have in its way, a ray beside it has to pass each of them. It then
	 * ends on the next surface they have on the same ray, or at an edge they have it pass, where a ray beside it ends.
	 * A ray beside it says nothing of where it ends behind an edge it passed: a few millimetres at the edge are
	 * centimetres tens of metres on, and decimetres along a wall met at a slant.
	 */
	bool Grazes(const FLightStops& Stops, const FLightRays& Light, const FVector& Along, const double Traced, const double Own)
	{
		double Passed = 0.0;
		double Met = Own;

		while (Met < Traced && !IsSame(Met, Traced))
		{
			const bool bIsEdge = HoldsBeside(Along, Met, [&Stops, &Light, Passed, Met](const FVector& Beside) {
				return ReachOf(Stops, Light, Beside, Passed) > Met + LightReachCheck::Tolerance;
			});

			if (!bIsEdge)
			{
				return false;
			}

			Passed = Met + PastSurface;
			Met = ReachOf(Stops, Light, Along, Passed);
		}

		return IsSame(Met, Traced) || HoldsBeside(Along, Traced, [&Stops, &Light, Passed, Traced](const FVector& Beside) {
			return IsSame(ReachOf(Stops, Light, Beside, Passed), Traced);
		});
	}

	/**
	 * How many frames a View has to stand before its reaches are compared: the camera is there with the first.
	 */
	constexpr int32 FramesToStand = 3;

	/**
	 * Asks for the reaches of the frame a stage has just moved to and logs how they compare with its triangles as they
	 * stand in it: an error where a ray ends apart with nothing to explain it.
	 */
	void CompareFrame(const APerihelionStage& Stage, const FString& Title)
	{
		// With every light dark nothing is traced, so nothing would come back.
		if (Stage.Reaches().Asked().IsEmpty())
		{
			UE_LOGFMT(LogPerihelionStage, Display, "{Line}", LightReachCheck::FFindings().Line(Title));

			return;
		}

		const TSharedRef<FLightStops> Stops = MakeShared<FLightStops>(Stage);
		Stage.Reaches().ReadNext([Stops, Title, Lights = TArray<FLightRays>(Stage.Reaches().Asked())](TArray<float>&& Reaches) {
			const LightReachCheck::FFindings Found = LightReachCheck::Compare(Lights, Reaches, *Stops);
			UE_LOGFMT(LogPerihelionStage, Display, "{Line}", Found.Line(Title));

			for (const FString& Ray : Found.Named)
			{
				UE_LOGFMT(LogPerihelionStage, Error, "The lights' reaches at {Title}: {Ray}", Title, Ray);
			}
		});
	}

	/**
	 * Holds the show at the moment the console names, frozen as a capture holds it, takes the View it names and
	 * compares a frame of it, once every actor of that frame has moved: the same rays each time, with nothing of the
	 * rig moving between the two looks at them.
	 */
	// NOLINTNEXTLINE(misc-const-correctness): the console's delegate hands its world over as one that may change.
	void CompareView(const TArray<FString>& Arguments, UWorld* const World)
	{
		const bool bIsWhole = Arguments.Num() == 2 && Arguments[1].IsNumeric();
		const int64 View = bIsWhole ? StaticEnum<EPerihelionView>()->GetValueByNameString(Arguments[0]) : INDEX_NONE;
		const TActorIterator<APerihelionStage> Stage(World);

		if (View == INDEX_NONE || !Stage)
		{
			UE_LOGFMT(LogPerihelionStage, Error, "Perihelion.LightReach.Compare needs a View of a stage and a moment of the show in seconds, such as Crane 17.5.");

			return;
		}

		FPerihelionViewCommand Command;
		Command.View = static_cast<EPerihelionView>(View);
		Stage->SetView(Command);

		FPerihelionTransport Transport;
		Transport.Seconds = FCString::Atod(*Arguments[1]);
		Transport.bIsPlaying = false;
		Stage->SetTransport(Transport);
		Stage->Freeze();

		const TSharedRef<FDelegateHandle> Handle = MakeShared<FDelegateHandle>();
		*Handle = FWorldDelegates::OnWorldPostActorTick.AddLambda([Handle, Watched = TWeakObjectPtr<APerihelionStage>(*Stage), Title = Arguments[0], Left = FramesToStand](UWorld* const Ticked, ELevelTick /*Kind*/, float /*Seconds*/) mutable {
			if (Watched.IsValid() && (Ticked != Watched->GetWorld() || --Left > 0))
			{
				return;
			}

			if (Watched.IsValid())
			{
				CompareFrame(*Watched, FString::Printf(TEXT("%s, %.2f s"), *Title, Watched->GetState().Seconds));
			}

			FWorldDelegates::OnWorldPostActorTick.Remove(FDelegateHandle(*Handle));
		});
	}

	/**
	 * The console's name for it.
	 */
	FAutoConsoleCommandWithWorldAndArgs CompareCommand(TEXT("Perihelion.LightReach.Compare"),
		TEXT("<View> <seconds>: holds the show at the moment in the View, sets the reaches a frame of it traces beside those of the stage's own triangles and logs an error for each ray they part over."),
		FConsoleCommandWithWorldAndArgsDelegate::CreateStatic(&CompareView));
}

namespace Perihelion::LightReachCheck
{
	FString FFindings::Line(const FString& Title) const
	{
		return FString::Printf(TEXT("The lights' reaches at %s: of %d rays %d end where the stage's triangles have it, %d graze an edge and %d are apart."), *Title, Rays, Same, Grazing, Apart);
	}

	FFindings Compare(const TConstArrayView<FLightRays> Lights, const TConstArrayView<float> Reaches, const FLightStops& Stops)
	{
		FFindings Found;

		for (const FLightRays& Light : Lights)
		{
			for (int32 Ray = 0; Ray < Light.Size.X * Light.Size.Y; ++Ray)
			{
				const FIntPoint At(Ray % Light.Size.X, Ray / Light.Size.X);
				const FVector Along = Light.Direction(At);
				const FIntPoint Texel = Light.Texel + At;
				const double Traced = FMath::Min(Reaches[Texel.Y * LightReachLayout::ReachWidth + Texel.X] / StageSpace::CentimetresPerMetre, Farthest);
				const double Own = ReachOf(Stops, Light, Along, 0.0);
				++Found.Rays;

				if (IsSame(Traced, Own))
				{
					++Found.Same;
				}
				else if (Grazes(Stops, Light, Along, Traced, Own))
				{
					++Found.Grazing;
				}
				else if (++Found.Apart <= MostNamed)
				{
					const TOptional<FLightStop> Stop = Stops.First(Light.Start, Along, Farthest, Light.PassedOver);
					Found.Named.Add(FString::Printf(TEXT("a ray from %s along %s runs %.2f m, by the triangles %.2f m to %s"), *Light.Start.ToCompactString(), *Along.ToString(), Traced, Own, Stop ? *Stop->Piece.Component->GetName() : TEXT("nothing")));
				}
			}
		}

		return Found;
	}
}

#endif
