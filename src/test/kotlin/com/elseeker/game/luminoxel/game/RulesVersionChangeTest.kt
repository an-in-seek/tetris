package com.elseeker.game.luminoxel.game

import com.elseeker.game.luminoxel.GameRecordRequests.validRequest
import com.elseeker.game.luminoxel.IntegrationTestSupport
import org.junit.jupiter.api.Test
import org.springframework.test.context.TestPropertySource
import org.springframework.test.web.servlet.get
import java.util.UUID
import kotlin.test.assertEquals

/** 서버의 규칙 버전이 1에서 2로 바뀐 뒤 (PRD §8.5, §9.2) */
@TestPropertySource(properties = ["luminoxel.rules-version=2"])
class RulesVersionChangeTest : IntegrationTestSupport() {

	@Test
	fun `record registered under the previous version is still answered with 200`() {
		val gameId = UUID.randomUUID()
		val recordId = insertRecord(rulesVersion = 1, gameId = gameId, score = 100)
		insertRecord(rulesVersion = 1, score = 50)
		insertRecord(rulesVersion = 2, score = 999)

		postRecord(validRequest(gameId = gameId, rulesVersion = 1)).andExpect {
			status { isOk() }
			jsonPath("$.recordId") { value(recordId) }
			jsonPath("$.playDurationMs") { value(1000) }
			jsonPath("$.rank") { value(1) } // 그 기록의 규칙 버전(1) 안에서의 순위
		}
	}

	@Test
	fun `new record of the previous version is rejected with 409`() {
		postRecord(validRequest(rulesVersion = 1)).andExpect {
			status { isConflict() }
			jsonPath("$.type") { value("urn:luminoxel:problem:rules-version-mismatch") }
		}
		postRecord(validRequest(rulesVersion = 2)).andExpect { status { isCreated() } }
	}

	@Test
	fun `ranking defaults to the current version and lists previous versions`() {
		insertRecord(rulesVersion = 1, nickname = "옛기록")

		mockMvcGetRanking("/ranking").andExpect {
			model {
				attribute("rulesVersion", 2)
				attribute("currentRulesVersion", 2)
				attribute("availableVersions", listOf(2, 1))
				attribute("entries", emptyList<Any>())
			}
		}
		mockMvcGetRanking("/ranking?rulesVersion=1").andExpect {
			model { attribute("rulesVersion", 1) }
			content { string(org.hamcrest.Matchers.containsString("옛기록")) }
			content { string(org.hamcrest.Matchers.containsString("이전 규칙 버전의 기록입니다")) }
		}
		val api = jsonMapper.readTree(get("/api/v1/rankings").body())
		assertEquals(2, api["rulesVersion"].intValue())
		assertEquals(0, api["entries"].size())
	}

	private fun mockMvcGetRanking(path: String) = mockMvc.get(path)
}
