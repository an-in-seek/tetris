package com.elseeker.game.luminoxel.game.domain

import java.util.UUID

/** 서버 검사(PRD §9.2)를 통과한, 아직 저장하지 않은 게임 기록. */
data class NewGameRecord(
	val gameId: UUID,
	val rulesVersion: Int,
	val seed: Long,
	val nickname: String,
	val score: Long,
	val level: Int,
	val clearedLines: Int,
	val playTicks: Int,
	val inputLog: InputLog,
)

/** 조작 이력 (PRD §8.3). 각 이벤트는 이전 이벤트와의 tick 차이와 동작 코드다. */
data class InputLog(val endTick: Int, val events: List<InputEvent>) {
	val format: Int get() = FORMAT

	companion object {
		const val FORMAT = 1

		/** 논리 동작 코드 범위 (PRD §5.10) */
		val ACTION_CODES = 0..7
	}
}

data class InputEvent(val tickDelta: Int, val code: Int)

object GameRecordRules {
	/** 시드는 uint32다. */
	val SEED_RANGE = 0L..4_294_967_295L

	/** PRD §6.2: 레벨 = floor(제거한 줄 수 ÷ 10) + 1 */
	fun levelFor(clearedLines: Int): Int = clearedLines / 10 + 1
}
