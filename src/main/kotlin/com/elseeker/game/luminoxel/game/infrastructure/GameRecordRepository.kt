package com.elseeker.game.luminoxel.game.infrastructure

import com.elseeker.game.luminoxel.game.domain.GameRecord
import org.springframework.data.jpa.repository.JpaRepository
import java.util.UUID

interface GameRecordRepository : JpaRepository<GameRecord, Long> {
	fun findByGameId(gameId: UUID): GameRecord?
}
