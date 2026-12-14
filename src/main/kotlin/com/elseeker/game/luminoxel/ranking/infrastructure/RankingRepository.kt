package com.elseeker.game.luminoxel.ranking.infrastructure

import com.elseeker.game.luminoxel.ranking.domain.RankingEntry
import com.elseeker.game.luminoxel.ranking.domain.RankingKey
import org.springframework.jdbc.core.simple.JdbcClient
import org.springframework.stereotype.Repository
import java.time.OffsetDateTime

/** 랭킹 조회. 정렬 순서는 PRD §8.2를 따르며 `idx_game_record_ranking` 인덱스를 쓴다. */
@Repository
class RankingRepository(private val jdbcClient: JdbcClient) {

	fun findTop(rulesVersion: Int, limit: Int): List<RankingEntry> =
		jdbcClient.sql(
			"""
			SELECT nickname, score, level, cleared_lines, play_ticks, created_at
			FROM game_record
			WHERE rules_version = :rulesVersion
			ORDER BY score DESC, cleared_lines DESC, play_ticks ASC, id ASC
			LIMIT :limit
			""".trimIndent(),
		)
			.param("rulesVersion", rulesVersion)
			.param("limit", limit)
			.query { rs, rowNum ->
				RankingEntry(
					rank = rowNum + 1,
					nickname = rs.getString("nickname"),
					score = rs.getLong("score"),
					level = rs.getInt("level"),
					clearedLines = rs.getInt("cleared_lines"),
					playTicks = rs.getInt("play_ticks"),
					createdAt = rs.getObject("created_at", OffsetDateTime::class.java).toInstant(),
				)
			}
			.list()

	/** 같은 규칙 버전에서 [key]보다 앞선 기록 수 */
	fun countAhead(rulesVersion: Int, key: RankingKey): Long =
		jdbcClient.sql(
			"""
			SELECT count(*)
			FROM game_record
			WHERE rules_version = :rulesVersion
			  AND (score > :score
			    OR (score = :score AND cleared_lines > :clearedLines)
			    OR (score = :score AND cleared_lines = :clearedLines AND play_ticks < :playTicks)
			    OR (score = :score AND cleared_lines = :clearedLines AND play_ticks = :playTicks AND id < :recordId))
			""".trimIndent(),
		)
			.param("rulesVersion", rulesVersion)
			.param("score", key.score)
			.param("clearedLines", key.clearedLines)
			.param("playTicks", key.playTicks)
			.param("recordId", key.recordId)
			.query { rs, _ -> rs.getLong(1) }
			.single()

	fun findRulesVersions(): List<Int> =
		jdbcClient.sql("SELECT DISTINCT rules_version FROM game_record")
			.query { rs, _ -> rs.getInt(1) }
			.list()
}
