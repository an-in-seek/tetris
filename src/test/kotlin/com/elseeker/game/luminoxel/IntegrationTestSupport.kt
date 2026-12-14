package com.elseeker.game.luminoxel

import org.junit.jupiter.api.BeforeEach
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.test.context.SpringBootTest
import org.springframework.boot.test.web.server.LocalServerPort
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc
import org.springframework.context.annotation.Import
import org.springframework.http.MediaType
import org.springframework.jdbc.core.simple.JdbcClient
import org.springframework.test.web.servlet.MockMvc
import org.springframework.test.web.servlet.ResultActionsDsl
import org.springframework.test.web.servlet.post
import tools.jackson.databind.JsonNode
import tools.jackson.databind.json.JsonMapper
import java.net.URI
import java.net.http.HttpClient
import java.net.http.HttpRequest
import java.net.http.HttpResponse
import java.util.UUID

/**
 * PostgreSQL(Testcontainers)에 붙은 실제 서버로 하는 통합 테스트의 공통 설정.
 * 설정이 같은 테스트 클래스는 Spring 컨텍스트와 컨테이너 하나를 함께 쓴다. 각 테스트 전에 기록을 모두 지운다.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@AutoConfigureMockMvc
@Import(TestcontainersConfiguration::class)
abstract class IntegrationTestSupport {

	@Autowired
	protected lateinit var mockMvc: MockMvc

	@Autowired
	protected lateinit var jdbcClient: JdbcClient

	@Autowired
	protected lateinit var jsonMapper: JsonMapper

	@LocalServerPort
	protected var port: Int = 0

	@BeforeEach
	fun deleteAllRecords() {
		jdbcClient.sql("TRUNCATE game_record").update()
	}

	protected fun toJson(value: Any): String = jsonMapper.writeValueAsString(value)

	protected fun postRecord(body: Any): ResultActionsDsl = postRecordBytes(
		if (body is String) body.toByteArray() else jsonMapper.writeValueAsBytes(body),
	)

	protected fun postRecordBytes(body: ByteArray): ResultActionsDsl = mockMvc.post("/api/v1/game-records") {
		contentType = MediaType.APPLICATION_JSON
		content = body
	}

	protected fun ResultActionsDsl.json(): JsonNode =
		jsonMapper.readTree(andReturn().response.getContentAsString(Charsets.UTF_8))

	protected fun get(path: String, headers: Map<String, String> = emptyMap()): HttpResponse<String> {
		val request = HttpRequest.newBuilder(uri(path)).GET()
		headers.forEach(request::header)
		return httpClient.send(request.build(), HttpResponse.BodyHandlers.ofString())
	}

	protected fun uri(path: String): URI = URI.create("http://127.0.0.1:$port$path")

	/** 기록 등록 API를 거치지 않고 저장한다. 다른 규칙 버전의 기록이나 많은 기록을 만들 때 쓴다. */
	protected fun insertRecord(
		rulesVersion: Int = 1,
		nickname: String = "기록",
		score: Long = 0,
		clearedLines: Int = 0,
		playTicks: Int = 60,
		gameId: UUID = UUID.randomUUID(),
	): Long = jdbcClient.sql(
		"""
		INSERT INTO game_record
		    (game_id, rules_version, seed, nickname, score, level, cleared_lines, play_ticks, input_log, created_at)
		VALUES (:gameId, :rulesVersion, 1, :nickname, :score, :level, :clearedLines, :playTicks, :inputLog, now())
		RETURNING id
		""".trimIndent(),
	)
		.param("gameId", gameId)
		.param("rulesVersion", rulesVersion)
		.param("nickname", nickname)
		.param("score", score)
		.param("level", clearedLines / 10 + 1)
		.param("clearedLines", clearedLines)
		.param("playTicks", playTicks)
		.param("inputLog", byteArrayOf())
		.query { rs, _ -> rs.getLong(1) }
		.single()

	companion object {
		@JvmStatic
		protected val httpClient: HttpClient = HttpClient.newBuilder().version(HttpClient.Version.HTTP_1_1).build()
	}
}
