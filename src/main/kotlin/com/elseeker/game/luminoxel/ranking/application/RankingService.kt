package com.elseeker.game.luminoxel.ranking.application

import com.elseeker.game.luminoxel.common.LuminoxelProperties
import com.elseeker.game.luminoxel.ranking.domain.RankingEntry
import com.elseeker.game.luminoxel.ranking.domain.RankingKey
import com.elseeker.game.luminoxel.ranking.infrastructure.RankingRepository
import org.springframework.stereotype.Service

@Service
class RankingService(
	private val rankingRepository: RankingRepository,
	private val properties: LuminoxelProperties,
) {
	val currentRulesVersion: Int get() = properties.rulesVersion

	fun top(rulesVersion: Int, limit: Int = MAX_ENTRIES): List<RankingEntry> {
		require(limit in 1..MAX_ENTRIES) { "limit must be in 1..$MAX_ENTRIES: $limit" }
		return rankingRepository.findTop(rulesVersion, limit)
	}

	fun rankOf(rulesVersion: Int, key: RankingKey): Int =
		Math.toIntExact(rankingRepository.countAhead(rulesVersion, key) + 1)

	/** 기록이 있는 규칙 버전과 현재 버전을 최신순으로 */
	fun availableRulesVersions(): List<Int> =
		(rankingRepository.findRulesVersions() + currentRulesVersion).distinct().sortedDescending()

	companion object {
		/** PRD §8.2: 랭킹은 상위 100개다. */
		const val MAX_ENTRIES = 100
	}
}
