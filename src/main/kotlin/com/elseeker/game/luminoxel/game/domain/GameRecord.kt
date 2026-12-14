package com.elseeker.game.luminoxel.game.domain

import jakarta.persistence.Entity
import jakarta.persistence.GeneratedValue
import jakarta.persistence.GenerationType
import jakarta.persistence.Id
import jakarta.persistence.Table
import java.time.Instant
import java.util.UUID

/** 등록된 게임 기록 (PRD §10.1). 등록 후에는 바뀌지 않는다. */
@Entity
@Table(name = "game_record")
class GameRecord(
	val gameId: UUID,
	val rulesVersion: Int,
	val seed: Long,
	val nickname: String,
	val score: Long,
	val level: Int,
	val clearedLines: Int,
	val playTicks: Int,
	/** gzip으로 압축한 조작 이력 JSON (PRD §8.3) */
	val inputLog: ByteArray,
	val createdAt: Instant,
) {
	@Id
	@GeneratedValue(strategy = GenerationType.IDENTITY)
	var id: Long? = null
		protected set
}
