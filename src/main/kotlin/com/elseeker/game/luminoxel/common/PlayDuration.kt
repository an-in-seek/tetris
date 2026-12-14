package com.elseeker.game.luminoxel.common

/** PRD §8.1: 플레이 시간은 tick 단위로 저장하고, API의 밀리초 값은 floor(play_ticks × 1000 ÷ 60)이다. */
object PlayDuration {
	const val TICKS_PER_SECOND = 60

	fun millis(playTicks: Int): Long = playTicks * 1000L / TICKS_PER_SECOND
}
