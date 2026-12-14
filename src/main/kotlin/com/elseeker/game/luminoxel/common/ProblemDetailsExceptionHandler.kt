package com.elseeker.game.luminoxel.common

import org.slf4j.LoggerFactory
import org.springframework.http.HttpHeaders
import org.springframework.http.HttpStatus
import org.springframework.http.HttpStatusCode
import org.springframework.http.ProblemDetail
import org.springframework.http.ResponseEntity
import org.springframework.web.ErrorResponse
import org.springframework.web.bind.annotation.ExceptionHandler
import org.springframework.web.bind.annotation.RestControllerAdvice
import org.springframework.web.context.request.WebRequest
import org.springframework.web.servlet.mvc.method.annotation.ResponseEntityExceptionHandler

/** 모든 오류를 RFC 9457 Problem Details(`application/problem+json`)로 응답한다 (PRD §9.1). 스택 트레이스는 내보내지 않는다. */
@RestControllerAdvice
class ProblemDetailsExceptionHandler : ResponseEntityExceptionHandler() {

	private val log = LoggerFactory.getLogger(javaClass)

	@ExceptionHandler(ProblemException::class)
	fun handleProblem(ex: ProblemException): ResponseEntity<ProblemDetail> =
		ResponseEntity.status(ex.type.status).body(problemOf(ex.type, ex.message))

	@ExceptionHandler(Exception::class)
	fun handleUnexpected(ex: Exception): ResponseEntity<ProblemDetail> {
		log.error("Unexpected error", ex)
		val problem = ProblemDetail.forStatusAndDetail(
			HttpStatus.INTERNAL_SERVER_ERROR,
			"서버에서 오류가 발생했습니다. 잠시 후 다시 시도해 주세요.",
		)
		return ResponseEntity.internalServerError().body(problem)
	}

	/** Spring MVC가 만든 오류 응답(파라미터 형식 오류, 없는 주소 등)도 한국어 설명으로 맞추고, 400은 같은 `type`을 쓴다. */
	override fun handleExceptionInternal(
		ex: Exception,
		body: Any?,
		headers: HttpHeaders,
		statusCode: HttpStatusCode,
		request: WebRequest,
	): ResponseEntity<Any>? {
		val problem = when (statusCode.value()) {
			HttpStatus.BAD_REQUEST.value() -> problemOf(ProblemType.INVALID_REQUEST, "요청 형식이 올바르지 않습니다.")
			HttpStatus.NOT_FOUND.value() -> problemBody(ex, body)?.apply { detail = "요청한 주소를 찾을 수 없습니다." }
			HttpStatus.METHOD_NOT_ALLOWED.value() -> problemBody(ex, body)?.apply { detail = "지원하지 않는 요청 방식입니다." }
			else -> body
		}
		return super.handleExceptionInternal(ex, problem, headers, statusCode, request)
	}

	private fun problemBody(ex: Exception, body: Any?): ProblemDetail? =
		body as? ProblemDetail ?: (ex as? ErrorResponse)?.body

	private fun problemOf(type: ProblemType, detail: String): ProblemDetail =
		ProblemDetail.forStatusAndDetail(type.status, detail).apply {
			this.type = type.uri
			this.title = type.title
		}
}
