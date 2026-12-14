package com.elseeker.game.luminoxel.game

import com.elseeker.game.luminoxel.GameRecordRequests.inputLog
import com.elseeker.game.luminoxel.GameRecordRequests.result
import com.elseeker.game.luminoxel.GameRecordRequests.validRequest
import com.elseeker.game.luminoxel.IntegrationTestSupport
import com.elseeker.game.luminoxel.game.application.GameRecordService
import com.elseeker.game.luminoxel.game.domain.InputLog
import com.elseeker.game.luminoxel.game.domain.NewGameRecord
import org.junit.jupiter.api.Test
import org.junit.jupiter.params.ParameterizedTest
import org.junit.jupiter.params.provider.Arguments
import org.junit.jupiter.params.provider.MethodSource
import org.junit.jupiter.params.provider.ValueSource
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.http.MediaType
import java.math.BigInteger
import java.net.http.HttpRequest
import java.net.http.HttpResponse
import java.text.Normalizer
import java.util.UUID
import java.util.concurrent.Callable
import java.util.concurrent.CountDownLatch
import java.util.concurrent.Executors
import java.util.zip.GZIPInputStream
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertTrue

/** PRD §9.2 기록 등록과 §13.3 백엔드 테스트 */
class GameRecordRegistrationTest : IntegrationTestSupport() {

	@Autowired
	private lateinit var gameRecordService: GameRecordService

	@Test
	fun `registers a new record and returns its rank`() {
		val gameId = UUID.randomUUID()

		val response = postRecord(validRequest(gameId = gameId)).andExpect {
			status { isCreated() }
			content { contentType(MediaType.APPLICATION_JSON) }
			jsonPath("$.playDurationMs") { value(687250) } // floor(41235 × 1000 ÷ 60)
			jsonPath("$.rank") { value(1) }
		}.json()

		val row = storedRecord(gameId)
		assertEquals(response["recordId"].longValue(), row["id"])
		assertEquals(1, row["rules_version"])
		assertEquals(3141592653L, row["seed"])
		assertEquals("블록장인", row["nickname"])
		assertEquals(24800L, row["score"])
		assertEquals(5, row["level"])
		assertEquals(48, row["cleared_lines"])
		assertEquals(41235, row["play_ticks"])
	}

	@Test
	fun `stores the input log as gzip of compact JSON`() {
		val gameId = UUID.randomUUID()
		postRecord(validRequest(gameId = gameId)).andExpect { status { isCreated() } }

		val compressed = jdbcClient.sql("SELECT input_log FROM game_record WHERE game_id = :gameId")
			.param("gameId", gameId)
			.query { rs, _ -> rs.getBytes(1) }
			.single()
		val json = GZIPInputStream(compressed.inputStream()).readBytes().toString(Charsets.UTF_8)
		assertEquals("""{"format":1,"endTick":41235,"events":[[12,0],[0,2],[30,6]]}""", json)
	}

	@Test
	fun `stores the nickname trimmed and NFC normalized`() {
		val gameId = UUID.randomUUID()
		val decomposed = Normalizer.normalize("블록장인", Normalizer.Form.NFD)
		assertEquals(12, decomposed.length)

		postRecord(validRequest(gameId = gameId, nickname = "  $decomposed\t")).andExpect { status { isCreated() } }

		assertEquals("블록장인", storedRecord(gameId)["nickname"])
	}

	@ParameterizedTest
	@ValueSource(strings = ["가나", "Ab", "가나다라마바사아자차카타", "Player_01-가", "12"])
	fun `accepts nicknames within the rules`(nickname: String) {
		postRecord(validRequest(nickname = nickname)).andExpect { status { isCreated() } }
	}

	@Test
	fun `accepts boundary values`() {
		postRecord(validRequest(seed = 0)).andExpect { status { isCreated() } }
		postRecord(validRequest(seed = 4294967295)).andExpect { status { isCreated() } }
		postRecord(validRequest(score = 0, clearedLines = 0, playTicks = 1, events = emptyList()))
			.andExpect { status { isCreated() } }
		// endTick 100이면 마지막 tick은 99다.
		postRecord(validRequest(playTicks = 100, events = listOf(listOf(99, 6)))).andExpect { status { isCreated() } }
		postRecord(validRequest(playTicks = 100, events = listOf(listOf(0, 4), listOf(50, 5), listOf(49, 7))))
			.andExpect { status { isCreated() } }
	}

	@Test
	fun `ignores unknown properties`() {
		postRecord(validRequest().apply { put("extra", "ignored") }).andExpect { status { isCreated() } }
	}

	@Test
	fun `rank reflects the ranking order at registration time`() {
		postRecord(validRequest(score = 1000)).andExpect { jsonPath("$.rank") { value(1) } }
		postRecord(validRequest(score = 3000)).andExpect { jsonPath("$.rank") { value(1) } }
		postRecord(validRequest(score = 2000)).andExpect { jsonPath("$.rank") { value(2) } }
		postRecord(validRequest(score = 2000)).andExpect { jsonPath("$.rank") { value(3) } } // 동점이면 먼저 등록된 기록이 앞선다
		postRecord(validRequest(score = 0)).andExpect { jsonPath("$.rank") { value(5) } }
	}

	@Test
	fun `re-registering the same gameId returns the existing record with 200 and keeps it unchanged`() {
		val gameId = UUID.randomUUID()
		val first = postRecord(validRequest(gameId = gameId, score = 1000)).andExpect { status { isCreated() } }.json()
		val before = storedRecord(gameId)

		postRecord(validRequest(score = 5000)).andExpect { status { isCreated() } }
		val again = postRecord(validRequest(gameId = gameId, nickname = "다른이름", score = 9999)).andExpect {
			status { isOk() }
			content { contentType(MediaType.APPLICATION_JSON) }
		}.json()

		assertEquals(first["recordId"], again["recordId"])
		assertEquals(first["playDurationMs"], again["playDurationMs"])
		assertEquals(2, again["rank"].intValue()) // 다시 조회한 시점 기준 순위
		assertEquals(before, storedRecord(gameId))
		assertEquals(2, countRecords())
	}

	@Test
	fun `existing gameId is answered before rules version, nickname and result checks`() {
		val gameId = UUID.randomUUID()
		val recordId = postRecord(validRequest(gameId = gameId)).andExpect { status { isCreated() } }.json()["recordId"]
		val invalidResends = listOf<(MutableMap<String, Any?>) -> Unit>(
			{ it["nickname"] = "!" },
			{ it["rulesVersion"] = 99 },
			{ it["seed"] = -1 },
			{ it.result["level"] = 99 },
			{ it.inputLog["events"] = listOf(listOf(999_999, 9)) },
			{ it.remove("result"); it.remove("inputLog") },
		)

		for (mutate in invalidResends) {
			val body = validRequest(gameId = gameId).also(mutate)
			val response = postRecord(body).andExpect { status { isOk() } }.json()
			assertEquals(recordId, response["recordId"])
		}
		assertEquals(1, countRecords())
	}

	@Test
	fun `oversized body is rejected with 413 even for an existing gameId`() {
		val gameId = UUID.randomUUID()
		postRecord(validRequest(gameId = gameId)).andExpect { status { isCreated() } }

		postRecordBytes(padded(validRequest(gameId = gameId), MAX_BODY_BYTES + 1)).andExpect {
			status { isEqualTo(413) }
			content { contentType(MediaType.APPLICATION_PROBLEM_JSON) }
			jsonPath("$.type") { value("urn:luminoxel:problem:payload-too-large") }
		}
	}

	@Test
	fun `body of exactly 5 MiB is accepted`() {
		postRecordBytes(padded(validRequest(), MAX_BODY_BYTES)).andExpect { status { isCreated() } }
	}

	@Test
	fun `oversized chunked body without Content-Length is rejected with 413`() {
		val body = padded(validRequest(), MAX_BODY_BYTES + 1024)
		val request = HttpRequest.newBuilder(uri("/api/v1/game-records"))
			.header("Content-Type", "application/json")
			.POST(HttpRequest.BodyPublishers.ofInputStream { body.inputStream() }) // 길이를 모르면 chunked로 보낸다
			.build()

		val response = httpClient.send(request, HttpResponse.BodyHandlers.ofString())

		assertEquals(413, response.statusCode())
		assertEquals("application/problem+json", response.headers().firstValue("Content-Type").orElseThrow())
		assertEquals(0, countRecords())
	}

	@Test
	fun `client receives 413 for a large body sent with Content-Length`() {
		// Tomcat이 읽지 않은 본문을 다 버리지 못하고 연결을 끊으면 브라우저는 413 대신 네트워크 오류를 본다.
		val body = padded(validRequest(), 8 * 1024 * 1024)
		val request = HttpRequest.newBuilder(uri("/api/v1/game-records"))
			.header("Content-Type", "application/json")
			.POST(HttpRequest.BodyPublishers.ofByteArray(body))
			.build()

		val response = httpClient.send(request, HttpResponse.BodyHandlers.ofString())

		assertEquals(413, response.statusCode())
		assertEquals("application/problem+json", response.headers().firstValue("Content-Type").orElseThrow())
		assertEquals("urn:luminoxel:problem:payload-too-large", jsonMapper.readTree(response.body())["type"].stringValue())
	}

	@Test
	fun `malformed JSON is rejected with 400 even for an existing gameId`() {
		val gameId = UUID.randomUUID()
		postRecord(validRequest(gameId = gameId)).andExpect { status { isCreated() } }
		val json = toJson(validRequest(gameId = gameId))

		for (body in listOf(json.dropLast(1), "$json x", "$json {}")) {
			postRecord(body).andExpect {
				status { isBadRequest() }
				jsonPath("$.type") { value(INVALID_REQUEST) }
			}
		}
	}

	@ParameterizedTest
	@ValueSource(strings = ["", "null", "[]", "\"text\"", "42", "{", "{\"gameId\":"])
	fun `body that is not a JSON object is rejected with 400`(body: String) {
		postRecord(body).andExpect {
			status { isBadRequest() }
			content { contentType(MediaType.APPLICATION_PROBLEM_JSON) }
			jsonPath("$.type") { value(INVALID_REQUEST) }
		}
	}

	@Test
	fun `invalid gameId is rejected with 400`() {
		val invalidGameIds = listOf(null, "", "not-a-uuid", "2f6c1a8e4b7d4c1e9a3f0d5e6b7c8a91", "{2f6c1a8e-4b7d-4c1e-9a3f-0d5e6b7c8a91}", 42)
		for (gameId in invalidGameIds) {
			postRecord(validRequest().apply { put("gameId", gameId) }).andExpect {
				status { isBadRequest() }
				jsonPath("$.type") { value(INVALID_REQUEST) }
			}
		}
		postRecord(validRequest().apply { remove("gameId") }).andExpect { status { isBadRequest() } }
		assertEquals(0, countRecords())
	}

	@Test
	fun `different rules version is rejected with 409 before value checks`() {
		postRecord(validRequest(rulesVersion = 2)).andExpect {
			status { isConflict() }
			content { contentType(MediaType.APPLICATION_PROBLEM_JSON) }
			jsonPath("$.type") { value("urn:luminoxel:problem:rules-version-mismatch") }
			jsonPath("$.status") { value(409) }
			jsonPath("$.detail") { isNotEmpty() }
		}
		postRecord(validRequest(rulesVersion = 0, nickname = "!")).andExpect { status { isConflict() } }
		assertEquals(0, countRecords())
	}

	@ParameterizedTest(name = "{0}")
	@MethodSource("invalidRequests")
	fun `invalid values are rejected with 400`(case: String, expectedType: String, mutate: (MutableMap<String, Any?>) -> Unit) {
		val body = validRequest().also(mutate)

		postRecord(body).andExpect {
			status { isBadRequest() }
			content { contentType(MediaType.APPLICATION_PROBLEM_JSON) }
			jsonPath("$.type") { value(expectedType) }
			jsonPath("$.detail") { isNotEmpty() }
		}
		assertEquals(0, countRecords(), case)
	}

	@Test
	fun `concurrent registrations of the same gameId store one record`() {
		val body = toJson(validRequest())
		val threads = 8
		val ready = CountDownLatch(threads)
		val start = CountDownLatch(1)
		val executor = Executors.newFixedThreadPool(threads)
		val responses = try {
			(1..threads).map {
				executor.submit(Callable {
					ready.countDown()
					start.await()
					val request = HttpRequest.newBuilder(uri("/api/v1/game-records"))
						.header("Content-Type", "application/json")
						.POST(HttpRequest.BodyPublishers.ofString(body))
						.build()
					httpClient.send(request, HttpResponse.BodyHandlers.ofString())
				})
			}.also {
				ready.await()
				start.countDown()
			}.map { it.get() }
		} finally {
			executor.shutdown()
		}

		val statuses = responses.map { it.statusCode() }
		assertTrue(statuses.all { it == 200 || it == 201 }, statuses.toString())
		assertEquals(1, statuses.count { it == 201 }, statuses.toString())
		assertEquals(1, responses.map { jsonMapper.readTree(it.body())["recordId"].longValue() }.distinct().size)
		assertEquals(1, countRecords())
	}

	@Test
	fun `unique violation on insert answers with the record stored first`() {
		val gameId = UUID.randomUUID()
		val storedId = insertRecord(gameId = gameId, score = 10)
		val newRecord = NewGameRecord(
			gameId = gameId,
			rulesVersion = 1,
			seed = 1,
			nickname = "늦은요청",
			score = 99,
			level = 1,
			clearedLines = 0,
			playTicks = 60,
			inputLog = InputLog(endTick = 60, events = emptyList()),
		)

		// 3단계 조회를 지난 뒤 다른 요청이 먼저 저장한 경우
		val outcome = gameRecordService.register(newRecord)

		assertFalse(outcome.created)
		assertEquals(storedId, outcome.registration.recordId)
		assertEquals(1000, outcome.registration.playDurationMs)
		assertEquals(1, outcome.registration.rank)
		assertEquals(1, countRecords())
		assertEquals(10L, storedRecord(gameId)["score"])
	}

	private fun storedRecord(gameId: UUID): Map<String, Any?> =
		jdbcClient.sql(
			"""
			SELECT id, rules_version, seed, nickname, score, level, cleared_lines, play_ticks, created_at
			FROM game_record WHERE game_id = :gameId
			""".trimIndent(),
		)
			.param("gameId", gameId)
			.query()
			.singleRow()

	private fun countRecords(): Long =
		jdbcClient.sql("SELECT count(*) FROM game_record").query { rs, _ -> rs.getLong(1) }.single()

	/** JSON 뒤에 공백을 붙여 본문을 정확히 [size] 바이트로 만든다. */
	private fun padded(body: Map<String, Any?>, size: Int): ByteArray {
		val json = jsonMapper.writeValueAsBytes(body)
		return json + ByteArray(size - json.size) { ' '.code.toByte() }
	}

	companion object {
		private const val MAX_BODY_BYTES = 5 * 1024 * 1024
		private const val INVALID_REQUEST = "urn:luminoxel:problem:invalid-request"
		private const val INVALID_NICKNAME = "urn:luminoxel:problem:invalid-nickname"

		private fun case(
			name: String,
			type: String = INVALID_REQUEST,
			mutate: (MutableMap<String, Any?>) -> Unit,
		): Arguments = Arguments.of(name, type, mutate)

		@JvmStatic
		fun invalidRequests(): List<Arguments> = listOf(
			case("rulesVersion not an integer") { it["rulesVersion"] = "1" },
			case("rulesVersion missing") { it.remove("rulesVersion") },

			case("nickname too short", INVALID_NICKNAME) { it["nickname"] = "가" },
			case("nickname too long", INVALID_NICKNAME) { it["nickname"] = "가나다라마바사아자차카타파" },
			case("nickname blank", INVALID_NICKNAME) { it["nickname"] = "   " },
			case("nickname with inner space", INVALID_NICKNAME) { it["nickname"] = "블록 장인" },
			case("nickname with symbol", INVALID_NICKNAME) { it["nickname"] = "abc!" },
			case("nickname with emoji", INVALID_NICKNAME) { it["nickname"] = "블록😀" },
			case("nickname with Hangul jamo", INVALID_NICKNAME) { it["nickname"] = "ㅂㄹㅋ" },
			case("nickname with markup", INVALID_NICKNAME) { it["nickname"] = "<b>x</b>" },
			case("nickname not a string", INVALID_NICKNAME) { it["nickname"] = 1234 },
			case("nickname missing", INVALID_NICKNAME) { it.remove("nickname") },

			case("seed negative") { it["seed"] = -1 },
			case("seed above uint32") { it["seed"] = 4294967296L },
			case("seed not an integer") { it["seed"] = 1.5 },
			case("seed as string") { it["seed"] = "3141592653" },
			case("seed missing") { it.remove("seed") },

			case("result missing") { it.remove("result") },
			case("result not an object") { it["result"] = listOf(1, 2) },
			case("score negative") { it.result["score"] = -1 },
			case("score not an integer") { it.result["score"] = 24800.5 },
			case("score as string") { it.result["score"] = "24800" },
			case("score beyond BIGINT") { it.result["score"] = BigInteger("9223372036854775808") },
			case("clearedLines negative") { it.result["clearedLines"] = -1 },
			case("level does not match clearedLines") { it.result["level"] = 4 },
			case("level missing") { it.result.remove("level") },
			case("playTicks zero") {
				it.result["playTicks"] = 0
				it.inputLog["endTick"] = 0
				it.inputLog["events"] = emptyList<Any>()
			},
			case("playTicks not an integer") { it.result["playTicks"] = 41235.0 },
			case("playTicks differs from endTick") { it.inputLog["endTick"] = 41234 },

			case("inputLog missing") { it.remove("inputLog") },
			case("inputLog not an object") { it["inputLog"] = "log" },
			case("format is not 1") { it.inputLog["format"] = 2 },
			case("format missing") { it.inputLog.remove("format") },
			case("endTick not an integer") { it.inputLog["endTick"] = "41235" },
			case("events missing") { it.inputLog.remove("events") },
			case("events not an array") { it.inputLog["events"] = mapOf("0" to listOf(0, 0)) },
			case("event not an array") { it.inputLog["events"] = listOf(12) },
			case("event with one element") { it.inputLog["events"] = listOf(listOf(12)) },
			case("event with three elements") { it.inputLog["events"] = listOf(listOf(12, 0, 1)) },
			case("negative tick delta") { it.inputLog["events"] = listOf(listOf(-1, 0)) },
			case("non-integer tick delta") { it.inputLog["events"] = listOf(listOf(1.5, 0)) },
			case("tick delta as string") { it.inputLog["events"] = listOf(listOf("1", 0)) },
			case("action code above 7") { it.inputLog["events"] = listOf(listOf(0, 8)) },
			case("negative action code") { it.inputLog["events"] = listOf(listOf(0, -1)) },
			case("non-integer action code") { it.inputLog["events"] = listOf(listOf(0, 1.0)) },
			case("action code null") { it.inputLog["events"] = listOf(listOf(0, null)) },
			case("cumulative tick equal to endTick") {
				it.result["playTicks"] = 100
				it.inputLog["endTick"] = 100
				it.inputLog["events"] = listOf(listOf(100, 6))
			},
			case("cumulative tick reaching endTick over several events") {
				it.result["playTicks"] = 100
				it.inputLog["endTick"] = 100
				it.inputLog["events"] = listOf(listOf(60, 0), listOf(39, 1), listOf(1, 6))
			},
			case("huge tick delta") { it.inputLog["events"] = listOf(listOf(BigInteger("99999999999999999999"), 0)) },
		)
	}
}
