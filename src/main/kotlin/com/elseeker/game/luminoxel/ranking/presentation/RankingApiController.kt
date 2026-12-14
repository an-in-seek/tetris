package com.elseeker.game.luminoxel.ranking.presentation

import com.elseeker.game.luminoxel.common.ProblemException
import com.elseeker.game.luminoxel.common.ProblemType
import com.elseeker.game.luminoxel.ranking.application.RankingService
import com.elseeker.game.luminoxel.ranking.domain.RankingEntry
import org.springframework.web.bind.annotation.GetMapping
import org.springframework.web.bind.annotation.RequestParam
import org.springframework.web.bind.annotation.RestController
import java.time.Instant
import java.time.temporal.ChronoUnit

data class RankingResponse(val rulesVersion: Int, val entries: List<RankingEntryResponse>)

data class RankingEntryResponse(
	val rank: Int,
	val nickname: String,
	val score: Long,
	val level: Int,
	val clearedLines: Int,
	val playDurationMs: Long,
	val createdAt: Instant,
) {
	companion object {
		fun from(entry: RankingEntry) = RankingEntryResponse(
			rank = entry.rank,
			nickname = entry.nickname,
			score = entry.score,
			level = entry.level,
			clearedLines = entry.clearedLines,
			playDurationMs = entry.playDurationMs,
			// PRD §9.3 예시처럼 초 단위 ISO-8601 (예: 2026-12-13T09:12:33Z)
			createdAt = entry.createdAt.truncatedTo(ChronoUnit.SECONDS),
		)
	}
}

@RestController
class RankingApiController(private val rankingService: RankingService) {

	/** PRD §9.3. `rulesVersion`을 생략하면 현재 버전, `limit`은 1~100이고 기본 100이다. */
	@GetMapping("/api/v1/rankings")
	fun rankings(
		@RequestParam(required = false) rulesVersion: Int?,
		@RequestParam(defaultValue = "${RankingService.MAX_ENTRIES}") limit: Int,
	): RankingResponse {
		if (limit !in 1..RankingService.MAX_ENTRIES) {
			throw ProblemException(ProblemType.INVALID_REQUEST, "limit은 1~${RankingService.MAX_ENTRIES} 사이여야 합니다.")
		}
		val version = rulesVersion ?: rankingService.currentRulesVersion
		return RankingResponse(version, rankingService.top(version, limit).map(RankingEntryResponse::from))
	}
}
