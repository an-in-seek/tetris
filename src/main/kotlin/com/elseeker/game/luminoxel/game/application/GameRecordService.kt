package com.elseeker.game.luminoxel.game.application

import com.elseeker.game.luminoxel.common.PlayDuration
import com.elseeker.game.luminoxel.game.domain.GameRecord
import com.elseeker.game.luminoxel.game.domain.NewGameRecord
import com.elseeker.game.luminoxel.game.infrastructure.GameRecordRepository
import com.elseeker.game.luminoxel.game.infrastructure.InputLogCompressor
import com.elseeker.game.luminoxel.ranking.application.RankingService
import com.elseeker.game.luminoxel.ranking.domain.RankingKey
import org.springframework.dao.DataIntegrityViolationException
import org.springframework.stereotype.Service
import java.time.Instant
import java.time.temporal.ChronoUnit
import java.util.UUID

/** 등록된 기록과 그 시점의 순위 */
data class Registration(val recordId: Long, val playDurationMs: Long, val rank: Int)

/** [created]가 false면 같은 `gameId`로 이미 저장된 기록이다. */
data class RegistrationOutcome(val registration: Registration, val created: Boolean)

@Service
class GameRecordService(
	private val gameRecordRepository: GameRecordRepository,
	private val inputLogCompressor: InputLogCompressor,
	private val rankingService: RankingService,
) {

	/** 같은 `gameId`의 기존 기록. 다시 보낸 요청의 내용과 상관없이 처음 등록한 기록을 돌려준다 (PRD §9.2). */
	fun findRegistration(gameId: UUID): Registration? =
		gameRecordRepository.findByGameId(gameId)?.let(::registrationOf)

	fun register(newRecord: NewGameRecord): RegistrationOutcome {
		val record = with(newRecord) {
			GameRecord(
				gameId = gameId,
				rulesVersion = rulesVersion,
				seed = seed,
				nickname = nickname,
				score = score,
				level = level,
				clearedLines = clearedLines,
				playTicks = playTicks,
				inputLog = inputLogCompressor.compress(inputLog),
				createdAt = Instant.now().truncatedTo(ChronoUnit.MICROS),
			)
		}
		val saved = try {
			gameRecordRepository.saveAndFlush(record)
		} catch (e: DataIntegrityViolationException) {
			// 같은 gameId가 동시에 들어와 UNIQUE 제약을 위반하면 먼저 저장된 기록으로 응답한다 (PRD §9.2).
			val existing = gameRecordRepository.findByGameId(newRecord.gameId) ?: throw e
			return RegistrationOutcome(registrationOf(existing), created = false)
		}
		return RegistrationOutcome(registrationOf(saved), created = true)
	}

	private fun registrationOf(record: GameRecord): Registration {
		val recordId = checkNotNull(record.id)
		val key = RankingKey(record.score, record.clearedLines, record.playTicks, recordId)
		return Registration(
			recordId = recordId,
			playDurationMs = PlayDuration.millis(record.playTicks),
			rank = rankingService.rankOf(record.rulesVersion, key),
		)
	}
}
