class_name CjkBreaks
extends RefCounted
## Where Chinese text may wrap, for the web build's text server (0.10.6, the user's screenshot:
## 「招 1 / 个外包站在你身边…… / ；被打倒几秒后重新招人」, then: B).
##
## The game's own engine build (../engine/build.sh, 0.10.2) has the fallback text server, which
## knows no line breaking rules: it breaks at spaces and, when what follows a space doesn't fit,
## anywhere at all. So a line ended at the first space of a sentence with most of its width
## empty, and a ；or ，could start the next. This marks every place a line may break with a
## zero-width space (MARK), which that server takes for a space and draws as nothing: between two
## characters when either is Chinese, except before what mustn't start a line (NO_LINE_START) or
## after what mustn't end one (NO_LINE_END). Latin words and numbers (「-20%」, 「L8」, 「×4.1」) have
## no mark inside them, so they stay whole. With marks all along it, a line fills up before it
## breaks.
##
## Done as a translation: the game's text is written in Chinese and translated to English (Lang),
## so Chinese had no table of its own; setup() registers one, every string of Lang.EN (which is
## all the game's text: every Chinese string has its English there) given back with its marks, for
## Labels and tr() alike. Text that never passes through a translation (a player's name, numbers)
## is left as it is. A plain Translation filled up front, not one that marks strings as they're
## asked for (a Translation subclass with _get_message): that one crashed the engine on its way
## out, after the smoke test's OK.
##
## Only where it's needed (needed): the engine everything else runs on (the editor's, the tests')
## breaks Chinese by its own rules, better than this does. --cjk-breaks turns it on there, to see
## that nothing shows or breaks with the marks in.
##
## Text that leaves the game for somewhere a mark would be in the way (the clipboard) goes through
## strip(); the game's name, the tab's title, gets no marks at all.

const MARK := "\u200b"
const NO_LINE_START := "，。、；：！？）」』】》〉…—·％%,.;:!?)]}～"
const NO_LINE_END := "（「『【《〈([{¥$#"
## Chinese and its punctuation, kana, full-width forms: everything from the CJK radicals on.
const CJK_FROM := 0x2e80

static var forced := false


## Whether the text server needs telling where Chinese may break.
static func needed() -> bool:
	return forced or OS.get_cmdline_user_args().has("--cjk-breaks") \
		or not TextServerManager.get_primary_interface().has_feature(TextServer.FEATURE_BREAK_ITERATORS)


## Registers the Chinese table, where needed: `sources` are the game's strings (Lang.EN's keys).
static func setup(sources: Array) -> void:
	if not needed():
		return
	var chinese := Translation.new()
	chinese.locale = "zh"
	for source: String in sources:
		# The name is the window's title too, which the engine translates itself, so strip() can't
		# reach it; it never needs to wrap.
		if source == Lang.GAME_NAME:
			continue
		var marked := mark(source)
		# One with nowhere to break (a word, a number's format) needs no entry.
		if marked != source:
			chinese.add_message(source, marked)
	TranslationServer.add_translation(chinese)


## `text` with a MARK wherever a line may break.
static func mark(text: String) -> String:
	var result := ""
	var length := text.length()
	for i in length:
		var here := text[i]
		result += here
		if i == length - 1:
			break
		var next := text[i + 1]
		if here.unicode_at(0) < CJK_FROM and next.unicode_at(0) < CJK_FROM:
			continue
		# A space or a line's end is a break already; a mark already there (text marked twice) too.
		if here in " \n\t" or next in " \n\t" or here == MARK or next == MARK:
			continue
		if NO_LINE_START.contains(next) or NO_LINE_END.contains(here):
			continue
		result += MARK
	return result


## `text` without its marks, for outside the game.
static func strip(text: String) -> String:
	return text.replace(MARK, "")
