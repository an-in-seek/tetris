package com.elseeker.game.luminoxel

import java.util.UUID

/** 기록 등록 요청 본문. 기본값은 PRD §9.2의 예시이고, 값을 바꿔 잘못된 요청을 만들 수 있게 가변 맵으로 만든다. */
object GameRecordRequests {

	fun validRequest(
		gameId: UUID = UUID.randomUUID(),
		rulesVersion: Int = 1,
		nickname: String = "블록장인",
		score: Long = 24800,
		clearedLines: Int = 48,
		playTicks: Int = 41235,
		seed: Long = 3141592653,
		events: List<List<Int>> = listOf(listOf(12, 0), listOf(0, 2), listOf(30, 6)),
	): MutableMap<String, Any?> = mutableMapOf(
		"gameId" to gameId.toString(),
		"rulesVersion" to rulesVersion,
		"seed" to seed,
		"nickname" to nickname,
		"result" to mutableMapOf<String, Any?>(
			"score" to score,
			"level" to clearedLines / 10 + 1,
			"clearedLines" to clearedLines,
			"playTicks" to playTicks,
		),
		"inputLog" to mutableMapOf<String, Any?>(
			"format" to 1,
			"endTick" to playTicks,
			"events" to events,
		),
	)

	@Suppress("UNCHECKED_CAST")
	val MutableMap<String, Any?>.result: MutableMap<String, Any?>
		get() = this["result"] as MutableMap<String, Any?>

	@Suppress("UNCHECKED_CAST")
	val MutableMap<String, Any?>.inputLog: MutableMap<String, Any?>
		get() = this["inputLog"] as MutableMap<String, Any?>
}
