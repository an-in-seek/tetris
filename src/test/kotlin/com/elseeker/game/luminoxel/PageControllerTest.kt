package com.elseeker.game.luminoxel

import com.elseeker.game.luminoxel.GameRecordRequests.validRequest
import com.elseeker.game.luminoxel.ranking.presentation.RankingRow
import org.hamcrest.Matchers.containsString
import org.hamcrest.Matchers.not
import org.junit.jupiter.api.Test
import org.springframework.test.web.servlet.get
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import kotlin.test.assertEquals

/** PRD §9.1 화면: `/`, `/game`, `/ranking` */
class PageControllerTest : IntegrationTestSupport() {

	@Test
	fun `main page passes the current rules version`() {
		mockMvc.get("/").andExpect {
			status { isOk() }
			view { name("index") }
			model { attribute("rulesVersion", 1) }
			content { string(containsString("data-rules-version=\"1\"")) }
		}
	}

	@Test
	fun `game page passes the current rules version`() {
		mockMvc.get("/game").andExpect {
			status { isOk() }
			view { name("game") }
			model { attribute("rulesVersion", 1) }
			content { string(containsString("data-rules-version=\"1\"")) }
		}
	}

	@Test
	fun `game page ignores the seed parameter outside the test server`() {
		mockMvc.get("/game?seed=2").andExpect {
			model { attribute("seedParameterEnabled", false) }
			content { string(containsString("data-seed-parameter=\"false\"")) }
		}
	}

	@Test
	fun `ranking page without records`() {
		mockMvc.get("/ranking").andExpect {
			status { isOk() }
			view { name("ranking") }
			model {
				attribute("rulesVersion", 1)
				attribute("currentRulesVersion", 1)
				attribute("availableVersions", listOf(1))
				attribute("entries", emptyList<RankingRow>())
			}
		}
	}

	@Test
	fun `ranking page shows the current version entries`() {
		postRecord(validRequest(nickname = "블록장인", score = 24800, clearedLines = 48, playTicks = 41235))
			.andExpect { status { isCreated() } }
		postRecord(validRequest(nickname = "둘째", score = 100)).andExpect { status { isCreated() } }
		insertRecord(rulesVersion = 3, nickname = "미래기록", score = 1)

		val result = mockMvc.get("/ranking").andExpect {
			status { isOk() }
			model {
				attribute("rulesVersion", 1)
				attribute("availableVersions", listOf(3, 1))
			}
			content { string(containsString("블록장인")) }
			content { string(containsString("24,800")) }
			content { string(containsString("11:27")) }
			content { string(not(containsString("미래기록"))) }
			content { string(not(containsString("이전 규칙 버전의 기록입니다"))) }
		}.andReturn()

		@Suppress("UNCHECKED_CAST")
		val entries = result.modelAndView!!.model["entries"] as List<RankingRow>
		assertEquals(listOf("블록장인", "둘째"), entries.map { it.nickname })
		val top = entries.first()
		assertEquals(1, top.rank)
		assertEquals(24800, top.score)
		assertEquals(5, top.level)
		assertEquals(48, top.clearedLines)
		assertEquals(687250, top.playDurationMs)
		assertEquals("11:27", top.playDurationText)
		assertEquals(
			DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm").format(top.createdAt.atZone(ZoneId.systemDefault())),
			top.createdAtText,
		)
	}

	@Test
	fun `ranking page shows a previous version on request`() {
		insertRecord(rulesVersion = 3, nickname = "미래기록", score = 1)

		mockMvc.get("/ranking?rulesVersion=3").andExpect {
			status { isOk() }
			model {
				attribute("rulesVersion", 3)
				attribute("currentRulesVersion", 1)
			}
			content { string(containsString("미래기록")) }
			content { string(containsString("이전 규칙 버전의 기록입니다")) }
		}
	}
}
