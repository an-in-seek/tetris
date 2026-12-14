package com.elseeker.game.luminoxel.game.presentation

import com.elseeker.game.luminoxel.common.LuminoxelProperties
import com.elseeker.game.luminoxel.common.ProblemException
import com.elseeker.game.luminoxel.common.ProblemType
import com.elseeker.game.luminoxel.game.domain.GameRecordRules
import com.elseeker.game.luminoxel.game.domain.InputEvent
import com.elseeker.game.luminoxel.game.domain.InputLog
import com.elseeker.game.luminoxel.game.domain.NewGameRecord
import com.elseeker.game.luminoxel.game.domain.Nickname
import org.springframework.stereotype.Component
import tools.jackson.core.JacksonException
import tools.jackson.databind.DeserializationFeature
import tools.jackson.databind.JsonNode
import tools.jackson.databind.json.JsonMapper
import java.util.UUID

/**
 * 기록 등록 요청 본문을 PRD §9.2의 서버 검사 순서대로 읽는다.
 * 1단계(본문 크기)는 [GameRecordController]가, 3단계(이미 등록된 gameId)는 서비스가 맡는다.
 * 정수 자리에 1.5나 "1" 같은 값이 오면 거부한다.
 */
@Component
class GameRecordRequestParser(jsonMapper: JsonMapper, private val properties: LuminoxelProperties) {

	private val reader = jsonMapper.readerFor(JsonNode::class.java)
		.with(DeserializationFeature.FAIL_ON_TRAILING_TOKENS)

	/** 2단계: 본문이 JSON 객체인지 */
	fun parseObject(body: ByteArray): JsonNode {
		val json = try {
			reader.readTree(body)
		} catch (_: JacksonException) {
			null
		}
		if (json == null || !json.isObject) throw invalid("요청 본문이 JSON 객체가 아닙니다.")
		return json
	}

	/** 2단계: `gameId`가 UUID 형식인지 */
	fun gameId(json: JsonNode): UUID {
		val value = json.get("gameId")?.takeIf { it.isString }?.stringValue()
		if (value == null || !UUID_PATTERN.matches(value)) throw invalid("게임 ID 형식이 올바르지 않습니다.")
		return UUID.fromString(value)
	}

	/** 4단계(규칙 버전, 409)와 5단계(나머지 값, 400) */
	fun newGameRecord(json: JsonNode, gameId: UUID): NewGameRecord {
		val rulesVersion = json.get("rulesVersion").intOrNull() ?: throw invalid("규칙 버전 형식이 올바르지 않습니다.")
		if (rulesVersion != properties.rulesVersion) {
			throw ProblemException(
				ProblemType.RULES_VERSION_MISMATCH,
				"게임 규칙이 바뀌어 이 기록은 등록할 수 없습니다. 페이지를 새로 고쳐 주세요.",
			)
		}

		val nickname = json.get("nickname")?.takeIf { it.isString }?.stringValue()?.let(Nickname::normalize)
		if (nickname == null || !Nickname.isValid(nickname)) {
			throw ProblemException(ProblemType.INVALID_NICKNAME, "닉네임은 2~12자의 한글, 영문, 숫자, _, -만 쓸 수 있습니다.")
		}
		val seed = json.get("seed").longOrNull()?.takeIf { it in GameRecordRules.SEED_RANGE }
			?: throw invalid("시드 값이 올바르지 않습니다.")

		val result = json.get("result")?.takeIf { it.isObject } ?: throw invalid("게임 결과 형식이 올바르지 않습니다.")
		val score = result.get("score").longOrNull()?.takeIf { it >= 0 } ?: throw invalid("점수가 올바르지 않습니다.")
		val clearedLines = result.get("clearedLines").intOrNull()?.takeIf { it >= 0 }
			?: throw invalid("제거한 줄 수가 올바르지 않습니다.")
		val level = result.get("level").intOrNull() ?: throw invalid("레벨이 올바르지 않습니다.")
		if (level != GameRecordRules.levelFor(clearedLines)) throw invalid("레벨이 제거한 줄 수와 맞지 않습니다.")
		val playTicks = result.get("playTicks").intOrNull()?.takeIf { it >= 1 }
			?: throw invalid("플레이 시간이 올바르지 않습니다.")

		return NewGameRecord(
			gameId = gameId,
			rulesVersion = rulesVersion,
			seed = seed,
			nickname = nickname,
			score = score,
			level = level,
			clearedLines = clearedLines,
			playTicks = playTicks,
			inputLog = inputLog(json.get("inputLog"), playTicks),
		)
	}

	/** PRD §8.3, §9.2: 형식 1, `endTick` = `playTicks`, 이벤트는 `[tick 차이, 동작 코드]`, 누적 tick은 모두 `endTick` 미만 */
	private fun inputLog(node: JsonNode?, playTicks: Int): InputLog {
		if (node == null || !node.isObject) throw invalid("조작 이력 형식이 올바르지 않습니다.")
		if (node.get("format").intOrNull() != InputLog.FORMAT) throw invalid("지원하지 않는 조작 이력 형식입니다.")
		val endTick = node.get("endTick").intOrNull() ?: throw invalid("조작 이력의 종료 tick이 올바르지 않습니다.")
		if (endTick != playTicks) throw invalid("플레이 시간과 조작 이력의 종료 tick이 다릅니다.")
		val events = node.get("events")?.takeIf { it.isArray } ?: throw invalid("조작 이력의 이벤트 형식이 올바르지 않습니다.")

		var tick = 0L
		return InputLog(endTick, events.values().map { event ->
			if (!event.isArray || event.size() != 2) throw invalid("조작 이력의 이벤트 형식이 올바르지 않습니다.")
			val tickDelta = event.get(0).longOrNull()?.takeIf { it >= 0 }
				?: throw invalid("조작 이력의 tick 차이가 올바르지 않습니다.")
			val code = event.get(1).intOrNull()?.takeIf { it in InputLog.ACTION_CODES }
				?: throw invalid("조작 이력의 동작 코드가 올바르지 않습니다.")
			if (tickDelta >= endTick - tick) throw invalid("조작 이력의 tick이 종료 tick을 넘습니다.")
			tick += tickDelta
			InputEvent(tickDelta.toInt(), code)
		})
	}

	private fun invalid(detail: String) = ProblemException(ProblemType.INVALID_REQUEST, detail)

	private fun JsonNode?.longOrNull(): Long? =
		if (this != null && isIntegralNumber && canConvertToLong()) longValue() else null

	private fun JsonNode?.intOrNull(): Int? =
		if (this != null && isIntegralNumber && canConvertToInt()) intValue() else null

	private companion object {
		val UUID_PATTERN = Regex("[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}")
	}
}
