#pragma once

#include "Containers/StringView.h"

/**
 * The names a Director gives what the desk holds: a preset, a layer of the screens' content. Two that differ only in
 * their capitals are one.
 */
namespace Perihelion::Names
{
	/**
	 * The most characters of a name.
	 */
	inline constexpr int32 Longest = 32;

	/**
	 * Whether a text may be a name: a letter, then letters, digits, spaces, `-` and `_`, as many characters as a name
	 * has at most.
	 */
	bool IsWellFormed(FStringView Name);
}
