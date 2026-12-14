package com.elseeker.game.luminoxel.ranking.presentation

import com.elseeker.game.luminoxel.ranking.domain.RankingEntry
import org.junit.jupiter.params.ParameterizedTest
import org.junit.jupiter.params.provider.CsvSource
import java.time.Instant
import kotlin.test.assertEquals

class RankingRowTest {

	@ParameterizedTest
	@CsvSource(
		"1, 0:00",
		"59, 0:00",
		"60, 0:01",
		"41235, 11:27",
		"215999, 59:59",
		"216000, 60:00",
		"223380, 62:03",
	)
	fun `play duration is m-ss with hours folded into minutes`(playTicks: Int, expected: String) {
		val entry = RankingEntry(1, "닉네임", 0, 1, 0, playTicks, Instant.EPOCH)

		assertEquals(expected, RankingRow.from(entry).playDurationText)
	}
}
