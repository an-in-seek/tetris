package com.elseeker.game.luminoxel.game.domain

import org.junit.jupiter.api.Test
import java.text.Normalizer
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertTrue

class NicknameTest {

	@Test
	fun `normalize trims and composes Hangul`() {
		val decomposed = Normalizer.normalize("루미녹셀", Normalizer.Form.NFD)

		assertEquals("루미녹셀", Nickname.normalize(" \t$decomposed \n"))
	}

	@Test
	fun `length is counted after normalization`() {
		val twelveSyllables = Normalizer.normalize("가나다라마바사아자차카타", Normalizer.Form.NFD)

		assertTrue(Nickname.isValid(Nickname.normalize(twelveSyllables)))
		assertFalse(Nickname.isValid(twelveSyllables))
	}

	@Test
	fun `allows Hangul syllables, ASCII letters, digits, underscore and hyphen only`() {
		listOf("가나", "Ab", "a_b-1", "가A1_-").forEach { assertTrue(Nickname.isValid(it), it) }
		listOf("가", "a b", "Ａｂ", "ㄱㄴ", "é1", "a.b", "가나다라마바사아자차카타파").forEach { assertFalse(Nickname.isValid(it), it) }
	}
}
