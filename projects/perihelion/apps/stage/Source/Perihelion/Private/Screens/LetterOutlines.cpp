#include "Screens/LetterOutlines.h"

#include "Engine/FontFace.h"
#include "Logging/StructuredLog.h"

#include "Stage/StageLog.h"
#include "StageAssets.h"

THIRD_PARTY_INCLUDES_START
#include "ft2build.h"
#include FT_FREETYPE_H
#include FT_OUTLINE_H
#include "hb-ot.h"
#include "hb.h"
THIRD_PARTY_INCLUDES_END

#if !IS_MONOLITHIC
// The memory HarfBuzz works in, which the engine's build of it asks its user for: taken, taken as so many items of 0,
// taken in place of other, and given back. In a program of one piece Slate's own (`FontCacheHarfBuzz.cpp`) serve every
// module.
extern "C"
{
	void* HarfBuzzMalloc(const size_t Bytes)
	{
		return FMemory::Malloc(Bytes);
	}

	void* HarfBuzzCalloc(const size_t Items, const size_t Bytes)
	{
		return Items * Bytes > 0 ? FMemory::MallocZeroed(Items * Bytes) : nullptr;
	}

	void* HarfBuzzRealloc(void* const Held, const size_t Bytes)
	{
		return FMemory::Realloc(Held, Bytes);
	}

	void HarfBuzzFree(void* const Held)
	{
		FMemory::Free(Held);
	}
}
#endif

namespace Perihelion
{
	namespace
	{
		static_assert(sizeof(TCHAR) == sizeof(uint16), "HarfBuzz reads a text as UTF-16.");

		/**
		 * A text as HarfBuzz reads it.
		 */
		const uint16* Utf16Of(const FStringView Text)
		{
			return reinterpret_cast<const uint16*>(Text.GetData());
		}

		/**
		 * The characters of a text, a pair of halves as the one it stands for.
		 */
		TArray<hb_codepoint_t, TInlineAllocator<8>> CharactersOf(const FStringView Text)
		{
			TArray<hb_codepoint_t, TInlineAllocator<8>> Characters;

			for (int32 Index = 0; Index < Text.Len(); ++Index)
			{
				const hb_codepoint_t First = Text[Index];
				const bool bIsPair = First >= 0xD800 && First < 0xDC00 && Index + 1 < Text.Len() && Text[Index + 1] >= 0xDC00 && Text[Index + 1] < 0xE000;

				if (bIsPair)
				{
					++Index;
				}

				Characters.Add(bIsPair ? 0x10000 + ((First - 0xD800) << 10) + (static_cast<hb_codepoint_t>(Text[Index]) - 0xDC00) : First);
			}

			return Characters;
		}

		/**
		 * Whether a character shows nothing by itself: a joiner, a mark of direction or a choice of a variant.
		 */
		bool ShowsNothing(const hb_codepoint_t Character)
		{
			return (Character >= 0x200B && Character <= 0x200F) || (Character >= 0x202A && Character <= 0x202E) || (Character >= 0x2060 && Character <= 0x206F) || (Character >= 0xFE00 && Character <= 0xFE0F) || Character == 0xFEFF || Character == 0x00AD;
		}

		/**
		 * The outline that is being drawn.
		 */
		struct FPen
		{
			/**
			 * The letter's paths.
			 */
			TArray<FSvgContour>& Contours;

			/**
			 * Where the glyph stands on the line, units of the typeface.
			 */
			FVector2D Place = FVector2D(0.0, 0.0);

			/**
			 * An em of the typeface, its units.
			 */
			double Em = 1.0;

			/**
			 * A point of the glyph on the line, ems.
			 */
			FVector2D At(const FT_Vector& Point) const
			{
				return (FVector2D(static_cast<double>(Point.x), static_cast<double>(Point.y)) + Place) / Em;
			}

			/**
			 * Where the path has come to, ems.
			 */
			FVector2D Last() const
			{
				const FSvgContour& Contour = Contours.Last();

				return Contour.Curves.IsEmpty() ? Contour.Start : Contour.Curves.Last().End;
			}

			/**
			 * Draws on to a point.
			 */
			void Add(const FSvgCurve& Curve) const
			{
				Contours.Last().Curves.Add(Curve);
			}
		};

		/**
		 * Begins a path of a glyph at a point, as FreeType calls it with an `FPen`.
		 */
		int BeginPath(const FT_Vector* const To, void* const Data)
		{
			const FPen& Pen = *static_cast<FPen*>(Data);
			Pen.Contours.Add({.Start = Pen.At(*To), .bIsClosed = true});

			return 0;
		}

		/**
		 * Draws a straight line on to a point.
		 */
		int DrawLine(const FT_Vector* const To, void* const Data)
		{
			const FPen& Pen = *static_cast<FPen*>(Data);
			const FVector2D End = Pen.At(*To);
			Pen.Add({.First = Pen.Last(), .Second = End, .End = End, .bIsStraight = true});

			return 0;
		}

		/**
		 * Draws a curve with one control point on to a point, as the curve with two that is the same.
		 */
		int DrawQuadratic(const FT_Vector* const Control, const FT_Vector* const To, void* const Data)
		{
			const FPen& Pen = *static_cast<FPen*>(Data);
			const FVector2D Middle = Pen.At(*Control);
			const FVector2D End = Pen.At(*To);
			Pen.Add({.First = FMath::Lerp(Pen.Last(), Middle, 2.0 / 3.0), .Second = FMath::Lerp(End, Middle, 2.0 / 3.0), .End = End});

			return 0;
		}

		/**
		 * Draws a curve with two control points on to a point.
		 */
		int DrawCubic(const FT_Vector* const First, const FT_Vector* const Second, const FT_Vector* const To, void* const Data)
		{
			const FPen& Pen = *static_cast<FPen*>(Data);
			Pen.Add({.First = Pen.At(*First), .Second = Pen.At(*Second), .End = Pen.At(*To)});

			return 0;
		}

		/**
		 * What FreeType calls to draw a glyph with an `FPen`.
		 */
		constexpr FT_Outline_Funcs PenCalls{.move_to = BeginPath, .line_to = DrawLine, .conic_to = DrawQuadratic, .cubic_to = DrawCubic, .shift = 0, .delta = 0};
	}

	/**
	 * HarfBuzz's and FreeType's own handles of a typeface.
	 */
	struct FLetterOutlines::FFont
	{
		/**
		 * The handles of a typeface's bytes, which must outlive them.
		 */
		explicit FFont(const TArray<uint8>& Bytes)
		{
			hb_blob_t* const Blob = hb_blob_create(reinterpret_cast<const char*>(Bytes.GetData()), Bytes.Num(), HB_MEMORY_MODE_READONLY, nullptr, nullptr);
			hb_face_t* const Typeface = hb_face_create(Blob, 0);
			Handle = hb_font_create(Typeface);
			Em = FMath::Max(hb_face_get_upem(Typeface), 1U);
			hb_font_set_scale(Handle, static_cast<int>(Em), static_cast<int>(Em));
			hb_ot_font_set_funcs(Handle);
			// The font holds the face, and the face the bytes.
			hb_face_destroy(Typeface);
			hb_blob_destroy(Blob);

			if (FT_Init_FreeType(&Library) == 0)
			{
				FT_New_Memory_Face(Library, Bytes.GetData(), Bytes.Num(), 0, &Glyphs);
			}
		}

		/**
		 * Freed once.
		 */
		FFont(const FFont&) = delete;

		/**
		 * Not assigned, for the same reason.
		 */
		FFont& operator=(const FFont&) = delete;

		/**
		 * Frees the handles.
		 */
		~FFont()
		{
			hb_font_destroy(Handle);
			// It frees its faces too.
			FT_Done_FreeType(Library);
		}

		/**
		 * Draws a glyph, in the typeface's own units; one it cannot read draws nothing. A path of a single point, with
		 * which a typeface marks where an accent goes, is left out: it has no ink, and stands outside the letter's.
		 */
		void Draw(const uint32 Glyph, FPen& Pen) const
		{
			if (Glyphs && FT_Load_Glyph(Glyphs, Glyph, FT_LOAD_NO_SCALE) == 0 && Glyphs->glyph->format == FT_GLYPH_FORMAT_OUTLINE)
			{
				FT_Outline_Decompose(&Glyphs->glyph->outline, &PenCalls, &Pen);
				// FreeType closes every path with a line to its start, so a point alone comes with one.
				Pen.Contours.RemoveAll([](const FSvgContour& Contour) {
					return Contour.Curves.Num() < 2;
				});
			}
		}

		/**
		 * The font as HarfBuzz sets it.
		 */
		hb_font_t* Handle = nullptr;

		/**
		 * FreeType's memory for this typeface.
		 */
		FT_Library Library = nullptr;

		/**
		 * The font as FreeType draws it, null where it cannot read it.
		 */
		FT_Face Glyphs = nullptr;

		/**
		 * An em, its units.
		 */
		uint32 Em = 1;
	};

	FLetterOutlines::FLetterOutlines(const TCHAR* const Name)
	{
		const FString Path = StageAssets::ObjectPath(StageAssets::TypefacePath(Name));
		Face.Reset(LoadObject<UFontFace>(nullptr, *Path, nullptr, LOAD_NoWarn | LOAD_Quiet));

		if (!Face || !Face->GetFontFaceData()->HasData())
		{
			UE_LOGFMT(LogPerihelionStage, Error, "The typeface {Path} is missing: run npm run unreal:generate.", Path);

			return;
		}

		Font = MakeUnique<FFont>(Face->GetFontFaceData()->GetData());
	}

	FLetterOutlines::~FLetterOutlines() = default;

	bool FLetterOutlines::Has(const FStringView Letter) const
	{
		if (!Font)
		{
			return false;
		}

		for (const hb_codepoint_t Character : CharactersOf(Letter))
		{
			hb_codepoint_t Glyph = 0;

			if (!ShowsNothing(Character) && hb_font_get_nominal_glyph(Font->Handle, Character, &Glyph) == 0)
			{
				return false;
			}
		}

		return true;
	}

	double FLetterOutlines::Append(TArray<FLetterOutline>& Letters, const FStringView Text, const FLetterRun& Run, const double Place) const
	{
		if (!Font)
		{
			return Place;
		}

		hb_buffer_t* const Buffer = hb_buffer_create();
		hb_buffer_add_utf16(Buffer, Utf16Of(Text), Text.Len(), static_cast<unsigned int>(Run.Index), Run.Length);
		hb_buffer_set_direction(Buffer, Run.bIsRightToLeft ? HB_DIRECTION_RTL : HB_DIRECTION_LTR);
		hb_buffer_guess_segment_properties(Buffer);
		hb_shape(Font->Handle, Buffer, nullptr, 0);

		unsigned int Count = 0;
		const hb_glyph_info_t* const Glyphs = hb_buffer_get_glyph_infos(Buffer, &Count);
		const hb_glyph_position_t* const Positions = hb_buffer_get_glyph_positions(Buffer, &Count);
		const double Em = Font->Em;
		FVector2D At(Place * Em, 0.0);
		int32 Before = INDEX_NONE;

		for (unsigned int Glyph = 0; Glyph < Count; ++Glyph)
		{
			// The glyphs of one letter follow each other.
			if (const int32 Index = static_cast<int32>(Glyphs[Glyph].cluster); Index != Before)
			{
				Letters.Add({.Index = Index});
				Before = Index;
			}

			FPen Pen{.Contours = Letters.Last().Contours, .Place = At + FVector2D(Positions[Glyph].x_offset, Positions[Glyph].y_offset), .Em = Em};
			Font->Draw(Glyphs[Glyph].codepoint, Pen);
			At += FVector2D(Positions[Glyph].x_advance, Positions[Glyph].y_advance);
		}

		hb_buffer_destroy(Buffer);

		return At.X / Em;
	}

	uint32 FLetterOutlines::ScriptOf(const FStringView Letter)
	{
		for (const hb_codepoint_t Character : CharactersOf(Letter))
		{
			const hb_script_t Script = hb_unicode_script(hb_unicode_funcs_get_default(), Character);

			if (Script != HB_SCRIPT_COMMON && Script != HB_SCRIPT_INHERITED && Script != HB_SCRIPT_UNKNOWN)
			{
				return static_cast<uint32>(Script);
			}
		}

		return 0;
	}
}
