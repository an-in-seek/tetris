package com.elseeker.game.luminoxel.game.domain

import java.text.Normalizer

/** PRD §8.4: 앞뒤 공백을 지우고 NFC로 정규화한 뒤 2~12자의 한글 완성형, 영문, 숫자, `_`, `-`만 허용한다. */
object Nickname {
	private val ALLOWED = Regex("[가-힣A-Za-z0-9_-]{2,12}")

	fun normalize(raw: String): String = Normalizer.normalize(raw.trim(), Normalizer.Form.NFC)

	fun isValid(normalized: String): Boolean = ALLOWED.matches(normalized)
}
