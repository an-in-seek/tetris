package com.elseeker.game.luminoxel.common

import org.springframework.http.HttpStatus
import java.net.URI

/** RFC 9457 Problem Details의 `type` (PRD §9.2). 같은 상태 코드 안의 경우를 구분한다. */
enum class ProblemType(val status: HttpStatus, slug: String, val title: String) {
	INVALID_REQUEST(HttpStatus.BAD_REQUEST, "invalid-request", "잘못된 요청"),
	INVALID_NICKNAME(HttpStatus.BAD_REQUEST, "invalid-nickname", "닉네임 규칙 위반"),
	RULES_VERSION_MISMATCH(HttpStatus.CONFLICT, "rules-version-mismatch", "규칙 버전 불일치"),
	PAYLOAD_TOO_LARGE(HttpStatus.CONTENT_TOO_LARGE, "payload-too-large", "요청 본문 크기 초과"),
	;

	val uri: URI = URI.create("urn:luminoxel:problem:$slug")
}

/** [ProblemDetailsExceptionHandler]가 Problem Details 응답으로 바꾼다. [message]는 사용자에게 그대로 보여 줄 수 있는 문장이다. */
class ProblemException(val type: ProblemType, override val message: String) : RuntimeException(message)
