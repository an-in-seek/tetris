package com.elseeker.game.luminoxel

import org.junit.jupiter.api.Test
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.tomcat.TomcatWebServer
import org.springframework.boot.web.server.context.WebServerApplicationContext
import java.net.InetAddress
import kotlin.test.assertEquals
import kotlin.test.assertTrue

class LuminoxelApplicationTests : IntegrationTestSupport() {

	@Autowired
	private lateinit var webServerContext: WebServerApplicationContext

	@Test
	fun contextLoads() {
	}

	@Test
	fun `server binds to loopback only by default`() {
		val connector = (webServerContext.webServer as TomcatWebServer).tomcat.connector
		val address = connector.getProperty("address") as InetAddress

		assertEquals("127.0.0.1", address.hostAddress)
	}

	@Test
	fun `flyway applies V1 migration`() {
		val migrations = jdbcClient.sql("SELECT version, success FROM flyway_schema_history ORDER BY installed_rank")
			.query { rs, _ -> rs.getString("version") to rs.getBoolean("success") }
			.list()
		assertEquals(listOf("1" to true), migrations)
	}

	@Test
	fun `game_record has unique game_id and ranking index`() {
		val uniqueColumns = jdbcClient.sql(
			"""
			SELECT kcu.column_name
			FROM information_schema.table_constraints tc
			JOIN information_schema.key_column_usage kcu ON kcu.constraint_name = tc.constraint_name
			WHERE tc.table_name = 'game_record' AND tc.constraint_type = 'UNIQUE'
			""".trimIndent(),
		).query { rs, _ -> rs.getString(1) }.list()
		assertEquals(listOf("game_id"), uniqueColumns)

		val indexDefinition = jdbcClient.sql("SELECT indexdef FROM pg_indexes WHERE indexname = 'idx_game_record_ranking'")
			.query { rs, _ -> rs.getString(1) }
			.single()
		assertTrue(
			indexDefinition.endsWith("(rules_version, score DESC, cleared_lines DESC, play_ticks, id)"),
			indexDefinition,
		)
	}
}
