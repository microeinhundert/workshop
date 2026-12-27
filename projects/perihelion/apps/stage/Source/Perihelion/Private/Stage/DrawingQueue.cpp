#include "Stage/DrawingQueue.h"

#include "Algo/Accumulate.h"

#include "Svg/SvgBuild.h"
#include "Svg/SvgReader.h"

namespace Perihelion
{
	namespace
	{
		/**
		 * How many characters the texts of a command have.
		 */
		int32 CharactersOf(const FPerihelionScreenDrawings& Command)
		{
			return Algo::TransformAccumulate(Command.Drawings, [](const FPerihelionScreenDrawing& Drawing) {
				return Drawing.Svg.Len();
			}, 0);
		}

		/**
		 * What an SVG draws, or why it is refused, as one that is given up in the midst of its making is too.
		 */
		TValueOrError<FSvgDrawing, FSvgRefusal> DrawingOf(const FString& Svg, const std::atomic<bool>& bIsGivenUp)
		{
			TValueOrError<FSvgPicture, FSvgRefusal> Picture = SvgReader::PictureOf(Svg);
			FSvgWork Work(&bIsGivenUp);

			return Picture.HasError() ? MakeError(Picture.StealError()) : SvgBuild::DrawingOf(Picture.GetValue(), Work);
		}
	}

	FDrawingQueue::FDrawingQueue(FLand InLand) : Land(MoveTemp(InLand))
	{
	}

	FDrawingQueue::~FDrawingQueue()
	{
		for (const TSharedRef<FWaiting>& Each : Waiting)
		{
			Each->bIsGivenUp = true;
		}

		Wait();

		for (const TSharedRef<FWaiting>& Each : Waiting)
		{
			Each->Answer(MakeError(RemoteControlGuard::FRefusal{TEXT("The stage ended before the drawings were stored."), {}}));
		}
	}

	TOptional<RemoteControlGuard::FRefusal> FDrawingQueue::Take(FPerihelionScreenDrawings Command, FAnswer Answer)
	{
		int32 Drawings = Command.Drawings.Num();
		int32 Characters = CharactersOf(Command);

		for (const TSharedRef<FWaiting>& Each : Waiting)
		{
			Drawings += Each->Command.Drawings.Num();
			Characters += CharactersOf(Each->Command);
		}

		if (Waiting.Num() >= MostCommands || Drawings > MostDrawings || Characters > MostCharacters)
		{
			return RemoteControlGuard::FRefusal{FString::Printf(TEXT("%d commands that store drawings are still being built, and with this one there would be more than %d of them, %d drawings or %d characters: wait for their answers before you send more."),
													Waiting.Num(), MostCommands, MostDrawings, MostCharacters),
				{}};
		}

		const TSharedRef<FWaiting> Taken = MakeShared<FWaiting>();
		Taken->Command = MoveTemp(Command);
		Taken->Answer = MoveTemp(Answer);

		Taken->Task = UE::Tasks::Launch(TEXT("DrawingQueue"), [&Work = *Taken]() {
			// The queue holds the command until this has ended.
			Work.Built.Emplace(Build(Work.Command, Work.bIsGivenUp));
		}, UE::Tasks::Prerequisites(Waiting.IsEmpty() ? UE::Tasks::FTask() : Waiting.Last()->Task), UE::Tasks::ETaskPriority::BackgroundNormal);

		Waiting.Add(Taken);

		return {};
	}

	void FDrawingQueue::Remove(const TConstArrayView<FString> Names)
	{
		for (const TSharedRef<FWaiting>& Each : Waiting)
		{
			for (const FPerihelionScreenDrawing& Drawing : Each->Command.Drawings)
			{
				// Compared without regard to case, as the desk compares names.
				if (Names.Contains(Drawing.Name))
				{
					Each->Removed.Add(Drawing.Name);
				}
			}
		}
	}

	TArray<FString> FDrawingQueue::NamesToCome() const
	{
		TArray<FString> Names;

		for (const TSharedRef<FWaiting>& Each : Waiting)
		{
			for (const FPerihelionScreenDrawing& Drawing : Each->Command.Drawings)
			{
				if (!Each->Removed.Contains(Drawing.Name))
				{
					Names.Add(Drawing.Name);
				}
			}
		}

		return Names;
	}

	void FDrawingQueue::LetLand(const TFunctionRef<void(TConstArrayView<FString> Names)>& Drop)
	{
		while (!Waiting.IsEmpty() && Waiting[0]->Task.IsCompleted())
		{
			const TSharedRef<FWaiting> Done = Waiting[0];
			Waiting.RemoveAt(0);
			const FOutcome Outcome = Done->Built->HasError() ? FOutcome(MakeError(Done->Built->StealError())) : Land(Done->Built->GetValue());

			if (Outcome.HasValue() && !Done->Removed.IsEmpty())
			{
				Drop(Done->Removed);
			}

			Done->Answer(Outcome);
		}
	}

	void FDrawingQueue::Wait() const
	{
		// Each waits for the one before it.
		if (!Waiting.IsEmpty())
		{
			Waiting.Last()->Task.Wait();
		}
	}

	TValueOrError<TArray<FScreenDrawings::FBuilt>, RemoteControlGuard::FRefusal> FDrawingQueue::Build(const FPerihelionScreenDrawings& Command, const std::atomic<bool>& bIsGivenUp)
	{
		TArray<FScreenDrawings::FBuilt> Built;

		for (int32 Entry = 0; Entry < Command.Drawings.Num() && !bIsGivenUp; ++Entry)
		{
			TValueOrError<FSvgDrawing, FSvgRefusal> Drawing = DrawingOf(Command.Drawings[Entry].Svg, bIsGivenUp);

			if (Drawing.HasError())
			{
				const FString Path = FString::Printf(TEXT("Command.Drawings[%d].Svg"), Entry);

				return MakeError(RemoteControlGuard::FRefusal{FString::Printf(TEXT("%s is refused at %s"), *Path, *Drawing.GetError().Message()), Path});
			}

			Built.Add({.Name = Command.Drawings[Entry].Name, .Drawing = MakeShared<const FSvgDrawing>(Drawing.StealValue())});
		}

		return MakeValue(MoveTemp(Built));
	}
}
