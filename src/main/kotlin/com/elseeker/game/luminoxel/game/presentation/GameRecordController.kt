package com.elseeker.game.luminoxel.game.presentation

import com.elseeker.game.luminoxel.common.ProblemException
import com.elseeker.game.luminoxel.common.ProblemType
import com.elseeker.game.luminoxel.game.application.GameRecordService
import com.elseeker.game.luminoxel.game.application.Registration
import jakarta.servlet.http.HttpServletRequest
import org.springframework.http.HttpStatus
import org.springframework.http.ResponseEntity
import org.springframework.web.bind.annotation.PostMapping
import org.springframework.web.bind.annotation.RestController

@RestController
class GameRecordController(
	private val requestParser: GameRecordRequestParser,
	private val gameRecordService: GameRecordService,
) {

	/** PRD §9.2. 아래 순서로 검사하고 처음 실패한 단계의 응답을 돌려준다. */
	@PostMapping("/api/v1/game-records")
	fun register(request: HttpServletRequest): ResponseEntity<Registration> {
		val body = readBody(request) // 1. 본문 크기 (413)
		val json = requestParser.parseObject(body) // 2. JSON 객체 (400)
		val gameId = requestParser.gameId(json) //    gameId 형식 (400)
		gameRecordService.findRegistration(gameId)?.let { return ResponseEntity.ok(it) } // 3. 이미 등록된 gameId (200)
		val newRecord = requestParser.newGameRecord(json, gameId) // 4. 규칙 버전 (409), 5. 나머지 값 (400)

		val outcome = gameRecordService.register(newRecord)
		val status = if (outcome.created) HttpStatus.CREATED else HttpStatus.OK
		return ResponseEntity.status(status).body(outcome.registration)
	}

	/** JSON을 읽기 전에 크기를 검사한다. `Content-Length`가 없는(chunked) 본문은 읽은 바이트 수로 막는다. */
	private fun readBody(request: HttpServletRequest): ByteArray {
		if (request.contentLengthLong > MAX_BODY_BYTES) throw payloadTooLarge()
		val body = request.inputStream.readNBytes(MAX_BODY_BYTES + 1)
		if (body.size > MAX_BODY_BYTES) throw payloadTooLarge()
		return body
	}

	private fun payloadTooLarge() = ProblemException(ProblemType.PAYLOAD_TOO_LARGE, "기록이 너무 커서 등록할 수 없습니다. (최대 5MB)")

	companion object {
		/** 5 MiB */
		const val MAX_BODY_BYTES = 5 * 1024 * 1024
	}
}
