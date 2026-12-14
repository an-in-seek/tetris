package com.elseeker.game.luminoxel.ranking.domain

import com.elseeker.game.luminoxel.common.PlayDuration
import java.time.Instant

/** 랭킹의 한 줄 (PRD §8.2). 같은 닉네임이 여러 번 나올 수 있다. */
data class RankingEntry(
	val rank: Int,
	val nickname: String,
	val score: Long,
	val level: Int,
	val clearedLines: Int,
	val playTicks: Int,
	val createdAt: Instant,
) {
	val playDurationMs: Long get() = PlayDuration.millis(playTicks)
}

/**
 * 순위를 정하는 값. 점수 내림차순 → 제거한 줄 수 내림차순 → 플레이 tick 오름차순 → 먼저 등록된 기록(`id` 오름차순) 순이다 (PRD §8.2).
 */
data class RankingKey(val score: Long, val clearedLines: Int, val playTicks: Int, val recordId: Long)
