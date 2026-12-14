package com.elseeker.game.luminoxel.ranking.presentation

import com.elseeker.game.luminoxel.ranking.application.RankingService
import com.elseeker.game.luminoxel.ranking.domain.RankingEntry
import org.springframework.stereotype.Controller
import org.springframework.ui.Model
import org.springframework.web.bind.annotation.GetMapping
import org.springframework.web.bind.annotation.RequestParam
import java.time.Instant
import java.time.ZoneId
import java.time.format.DateTimeFormatter

/** `ranking.html`의 한 줄. 플레이 시간은 m:ss(시간은 분에 합침), 등록 일시는 서버 시간대의 yyyy-MM-dd HH:mm이다. */
data class RankingRow(
	val rank: Int,
	val nickname: String,
	val score: Long,
	val level: Int,
	val clearedLines: Int,
	val playDurationMs: Long,
	val playDurationText: String,
	val createdAt: Instant,
	val createdAtText: String,
) {
	companion object {
		private val CREATED_AT_FORMAT = DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm")

		fun from(entry: RankingEntry): RankingRow {
			val seconds = entry.playDurationMs / 1000
			return RankingRow(
				rank = entry.rank,
				nickname = entry.nickname,
				score = entry.score,
				level = entry.level,
				clearedLines = entry.clearedLines,
				playDurationMs = entry.playDurationMs,
				playDurationText = "%d:%02d".format(seconds / 60, seconds % 60),
				createdAt = entry.createdAt,
				createdAtText = CREATED_AT_FORMAT.format(entry.createdAt.atZone(ZoneId.systemDefault())),
			)
		}
	}
}

@Controller
class RankingPageController(private val rankingService: RankingService) {

	/** PRD §8.5: 기본은 현재 규칙 버전이고, 이전 버전 랭킹은 조회만 할 수 있다. */
	@GetMapping("/ranking")
	fun ranking(@RequestParam(required = false) rulesVersion: Int?, model: Model): String {
		val current = rankingService.currentRulesVersion
		val selected = rulesVersion ?: current
		model.addAttribute("rulesVersion", selected)
		model.addAttribute("currentRulesVersion", current)
		model.addAttribute("availableVersions", rankingService.availableRulesVersions())
		model.addAttribute("entries", rankingService.top(selected).map(RankingRow::from))
		return "ranking"
	}
}
