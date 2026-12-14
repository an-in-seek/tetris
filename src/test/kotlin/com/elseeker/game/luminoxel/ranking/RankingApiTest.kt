package com.elseeker.game.luminoxel.ranking

import com.elseeker.game.luminoxel.GameRecordRequests.validRequest
import com.elseeker.game.luminoxel.IntegrationTestSupport
import org.junit.jupiter.api.Test
import org.junit.jupiter.params.ParameterizedTest
import org.junit.jupiter.params.provider.ValueSource
import org.springframework.http.MediaType
import org.springframework.test.web.servlet.get
import java.time.Instant
import kotlin.test.assertEquals
import kotlin.test.assertTrue

/** PRD §8.2 랭킹 정렬과 §9.3 랭킹 조회 */
class RankingApiTest : IntegrationTestSupport() {

	@Test
	fun `orders by score, cleared lines, play ticks and then registration order`() {
		// 등록 응답의 순위도 같은 정렬 규칙을 따른다.
		assertEquals(1, register("lines10", score = 500, clearedLines = 10, playTicks = 1000))
		assertEquals(1, register("lines12slow", score = 500, clearedLines = 12, playTicks = 2000)) // 줄 수가 많다
		assertEquals(1, register("lines12fast", score = 500, clearedLines = 12, playTicks = 1500)) // tick이 적다
		assertEquals(2, register("tieLater", score = 500, clearedLines = 12, playTicks = 1500)) // 동점이면 먼저 등록된 기록
		assertEquals(4, register("lines12late", score = 500, clearedLines = 12, playTicks = 2500))
		assertEquals(1, register("topScore", score = 900, clearedLines = 0, playTicks = 5000))

		val entries = rankings("")["entries"]

		assertEquals(
			listOf("topScore", "lines12fast", "tieLater", "lines12slow", "lines12late", "lines10"),
			entries.values().map { it["nickname"].stringValue() },
		)
		assertEquals(listOf(1, 2, 3, 4, 5, 6), entries.values().map { it["rank"].intValue() })
	}

	@Test
	fun `entry has the fields of PRD 9_3`() {
		register("블록장인", score = 24800, clearedLines = 48, playTicks = 41235)

		val response = rankings("")
		assertEquals(1, response["rulesVersion"].intValue())
		val entry = response["entries"][0]
		assertEquals(
			setOf("rank", "nickname", "score", "level", "clearedLines", "playDurationMs", "createdAt"),
			entry.propertyNames().toSet(),
		)
		assertEquals(1, entry["rank"].intValue())
		assertEquals("블록장인", entry["nickname"].stringValue())
		assertEquals(24800, entry["score"].longValue())
		assertEquals(5, entry["level"].intValue())
		assertEquals(48, entry["clearedLines"].intValue())
		assertEquals(687250, entry["playDurationMs"].longValue())
		val createdAt = entry["createdAt"].stringValue()
		assertTrue(Regex("""\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z""").matches(createdAt), createdAt)
		assertTrue(Instant.parse(createdAt) <= Instant.now())
	}

	@Test
	fun `rankings are separated by rules version`() {
		register("현재버전", score = 100)
		insertRecord(rulesVersion = 2, nickname = "다음버전", score = 1000)
		insertRecord(rulesVersion = 3, nickname = "그다음", score = 10)

		assertEquals(listOf("현재버전"), nicknames(rankings("")))
		assertEquals(listOf("현재버전"), nicknames(rankings("?rulesVersion=1")))
		assertEquals(listOf("다음버전"), nicknames(rankings("?rulesVersion=2")))
		assertEquals(2, rankings("?rulesVersion=2")["rulesVersion"].intValue())
		assertEquals(emptyList(), nicknames(rankings("?rulesVersion=9")))
	}

	@Test
	fun `registration rank is counted within the same rules version`() {
		insertRecord(rulesVersion = 2, score = 1_000_000)

		postRecord(validRequest(score = 1)).andExpect {
			status { isCreated() }
			jsonPath("$.rank") { value(1) }
		}
	}

	@Test
	fun `limit defaults to 100 and accepts 1 to 100`() {
		repeat(101) { insertRecord(nickname = "p$it", score = it.toLong()) }

		val all = rankings("")["entries"]
		assertEquals(100, all.size())
		assertEquals("p100", all[0]["nickname"].stringValue())
		assertEquals(100, all[99]["rank"].intValue())
		assertEquals(1, rankings("?limit=1")["entries"].size())
		assertEquals(100, rankings("?limit=100")["entries"].size())
	}

	@ParameterizedTest
	@ValueSource(strings = ["limit=0", "limit=101", "limit=-1", "limit=abc", "limit=1.5", "rulesVersion=abc"])
	fun `invalid query parameters are rejected with 400`(query: String) {
		mockMvc.get("/api/v1/rankings?$query").andExpect {
			status { isBadRequest() }
			content { contentType(MediaType.APPLICATION_PROBLEM_JSON) }
			jsonPath("$.type") { value("urn:luminoxel:problem:invalid-request") }
			jsonPath("$.detail") { isNotEmpty() }
		}
	}

	/** 등록하고 응답의 순위를 돌려준다. */
	private fun register(nickname: String, score: Long, clearedLines: Int = 0, playTicks: Int = 600): Int =
		postRecord(validRequest(nickname = nickname, score = score, clearedLines = clearedLines, playTicks = playTicks))
			.andExpect { status { isCreated() } }
			.json()["rank"].intValue()

	private fun rankings(query: String) =
		mockMvc.get("/api/v1/rankings$query").andExpect {
			status { isOk() }
			content { contentType(MediaType.APPLICATION_JSON) }
		}.json()

	private fun nicknames(response: tools.jackson.databind.JsonNode) =
		response["entries"].values().map { it["nickname"].stringValue() }
}
