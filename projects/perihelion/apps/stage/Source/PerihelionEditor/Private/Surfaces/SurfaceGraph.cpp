#include "Surfaces/SurfaceGraph.h"

#include "Engine/EngineTypes.h"
#include "Engine/Texture.h"

#include "Kernel/GeneratorContext.h"
#include "StageAssets.h"
#include "Surfaces/SurfaceTextures.h"

namespace Perihelion::SurfaceGraph
{
	FGraphValue PlanPoint(FMaterialGraph& Graph)
	{
		// The world's centimetres along x, y and z are the plan's toward the stage, across and up: the plan's metres
		// are (y, z, -x) / 100.
		const FGraphValue World = Graph.WorldPosition();

		return Graph.Append(Graph.Mask(World, false, true, true), -World.X()) * 0.01;
	}

	FGraphValue PlanFacingAudience(FMaterialGraph& Graph)
	{
		return PlanPoint(Graph).XY();
	}

	TValueOrError<UTexture*, FString> FindTexture(FGeneratorContext& Context, const TCHAR* Name)
	{
		UTexture* const Texture = Context.Find<UTexture>(StageAssets::TexturePath(Name));

		if (!Texture)
		{
			return MakeError(FString::Printf(TEXT("The material needs the texture %s, which the Textures step bakes and the run has not."), Name));
		}

		return MakeValue(Texture);
	}

	TValueOrError<TArray<UTexture*>, FString> FindTextures(FGeneratorContext& Context, const TConstArrayView<const TCHAR*> Names)
	{
		TArray<UTexture*> Textures;

		for (const TCHAR* const Name : Names)
		{
			TValueOrError<UTexture*, FString> Found = FindTexture(Context, Name);

			if (Found.HasError())
			{
				return MakeError(Found.StealError());
			}

			Textures.Add(Found.GetValue());
		}

		return MakeValue(MoveTemp(Textures));
	}

	FSurfaceLook Weathered(FMaterialGraph& Graph, UTexture& Grain, UTexture& Smudge, const FGraphValue& Metres, const FSurfaceLook& Look)
	{
		using namespace SurfaceTextures;

		// The grain read at its own half metre and again seven times larger and turned a quarter, so its repeat never
		// shows.
		const FGraphValue Fine = Graph.Texture(TEXT("Grain"), Grain, SAMPLERTYPE_LinearColor, Metres / GrainMetres);
		const FGraphValue Macro = Graph.Texture(TEXT("Grain"), Grain, SAMPLERTYPE_LinearColor, Graph.Append(Metres.Y(), Metres.X()) / (GrainMetres * GrainMacroRatio));
		const FGraphValue Smudged = Graph.Texture(TEXT("Smudge"), Smudge, SAMPLERTYPE_LinearColor, Metres / SmudgeMetres);

		const FGraphValue AlbedoGrain = Fine.Channel(TextureChannel::Red) * 2.0 - 1.0;
		const FGraphValue Slow = Macro.Channel(TextureChannel::Green) * 2.0 - 1.0;
		const FGraphValue Grained = Look.BaseColor * (1.0 + Graph.Scalar(TEXT("AlbedoVariation"), 0.06f) * (AlbedoGrain * 0.6 + Slow * 0.4));
		const FGraphValue Varied = Look.Roughness + Graph.Scalar(TEXT("RoughnessVariation"), 0.05f) * (Slow + (Fine.Channel(TextureChannel::Green) * 2.0 - 1.0) * 0.5);

		const FGraphValue Scratch = Fine.Channel(TextureChannel::Alpha) * Graph.Scalar(TEXT("ScratchAmount"), 0.0f);
		const FGraphValue Scratched = Graph.Lerp(Grained, Graph.Colour(TEXT("ScratchColor"), FLinearColor(0.16f, 0.16f, 0.16f)), Scratch);

		// Dust settles where a face looks up, in patches the slow grain lays out and the speckle fills.
		const FGraphValue Up = Graph.Saturate(Graph.VertexNormal().Z());
		const FGraphValue Settled = Graph.Saturate(Up * Up * (Macro.Channel(TextureChannel::Red) * 0.6 + 0.2) + Fine.Channel(TextureChannel::Blue) * Up);
		const FGraphValue Dust = Settled * Graph.Scalar(TEXT("DustAmount"), 0.0f);

		// A fingerprint's oil and a wiped smear sit between a gloss and a matte: they dull what is glossy and polish
		// what is matte.
		const FGraphValue Smeared = Graph.Saturate(Smudged.Channel(TextureChannel::Red) + Smudged.Channel(TextureChannel::Green) * 0.5) * Graph.Scalar(TEXT("SmudgeAmount"), 0.0f);

		const FGraphValue Dusted = Graph.Lerp(Scratched, Graph.Constant(FLinearColor(0.31f, 0.29f, 0.26f)), Dust * 0.7);
		const FGraphValue Rough = Graph.Lerp(Graph.Lerp(Graph.Lerp(Varied, Varied + 0.08, Scratch), Graph.Constant(0.4), Smeared), Graph.Constant(0.9), Dust);

		return {
			.BaseColor = Dusted,
			.Roughness = Graph.Saturate(Rough),
			.Metallic = Look.Metallic ? *Look.Metallic * (1.0 - Graph.Max(Dust, Scratch)) : TOptional<FGraphValue>(),
		};
	}

	FGraphValue DetailedNormal(FMaterialGraph& Graph, const FGraphValue& Base, const FGraphValue& Detail, const FGraphValue& DetailStrength)
	{
		return Graph.Append(Base.XY() + Detail.XY() * DetailStrength, Base.Z());
	}
}
