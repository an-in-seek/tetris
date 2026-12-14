package com.elseeker.game.luminoxel.game.infrastructure

import com.elseeker.game.luminoxel.game.domain.InputLog
import org.springframework.stereotype.Component
import tools.jackson.databind.json.JsonMapper
import java.io.ByteArrayOutputStream
import java.util.zip.GZIPOutputStream

/** 조작 이력을 `{"format":1,"endTick":..,"events":[[..],..]}` 형태의 JSON으로 써서 gzip으로 압축한다 (PRD §8.3). */
@Component
class InputLogCompressor(private val jsonMapper: JsonMapper) {

	fun compress(inputLog: InputLog): ByteArray {
		val json = linkedMapOf(
			"format" to inputLog.format,
			"endTick" to inputLog.endTick,
			"events" to inputLog.events.map { intArrayOf(it.tickDelta, it.code) },
		)
		val bytes = ByteArrayOutputStream()
		GZIPOutputStream(bytes).use { jsonMapper.writeValue(it, json) }
		return bytes.toByteArray()
	}
}
