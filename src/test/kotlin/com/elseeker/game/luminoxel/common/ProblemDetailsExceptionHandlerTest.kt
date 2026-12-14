package com.elseeker.game.luminoxel.common

import org.junit.jupiter.api.Test
import org.springframework.http.HttpStatus
import kotlin.test.assertEquals
import kotlin.test.assertFalse

class ProblemDetailsExceptionHandlerTest {

	private val handler = ProblemDetailsExceptionHandler()

	@Test
	fun `unexpected errors become a 500 problem without internal details`() {
		val response = handler.handleUnexpected(IllegalStateException("secret internal state"))

		assertEquals(HttpStatus.INTERNAL_SERVER_ERROR, response.statusCode)
		val problem = response.body!!
		assertEquals(500, problem.status)
		assertFalse(problem.detail.orEmpty().contains("secret"))
		assertEquals(null, problem.properties)
	}

	@Test
	fun `problem exceptions keep their type, status and detail`() {
		val response = handler.handleProblem(ProblemException(ProblemType.PAYLOAD_TOO_LARGE, "너무 큽니다."))

		assertEquals(413, response.statusCode.value())
		val problem = response.body!!
		assertEquals("urn:luminoxel:problem:payload-too-large", problem.type.toString())
		assertEquals("너무 큽니다.", problem.detail)
	}
}
