package com.elseeker.game.luminoxel.common

import com.elseeker.game.luminoxel.IntegrationTestSupport
import org.junit.jupiter.params.ParameterizedTest
import org.junit.jupiter.params.provider.ValueSource
import java.net.http.HttpRequest
import java.net.http.HttpResponse
import kotlin.test.assertEquals
import kotlin.test.assertNotNull
import kotlin.test.assertTrue
import org.junit.jupiter.api.Test

/** PRD §12 보안 헤더와 §8.5 정적 파일 재검증. 실제 서버(Tomcat)로 확인한다. */
class WebHeadersTest : IntegrationTestSupport() {

	@ParameterizedTest
	@ValueSource(strings = ["/", "/game", "/ranking", "/api/v1/rankings", "/api/v1/rankings?limit=0", "/no-such-page", "/css/cache-probe.css"])
	fun `every response has security headers`(path: String) {
		assertSecurityHeaders(get(path))
	}

	@Test
	fun `error responses have security headers and no stack trace`() {
		val request = HttpRequest.newBuilder(uri("/api/v1/game-records"))
			.header("Content-Type", "application/json")
			.POST(HttpRequest.BodyPublishers.ofString("{"))
			.build()
		val response = httpClient.send(request, HttpResponse.BodyHandlers.ofString())

		assertEquals(400, response.statusCode())
		assertEquals("application/problem+json", response.headers().firstValue("Content-Type").orElseThrow())
		assertSecurityHeaders(response)
		assertTrue("trace" !in response.body() && "Exception" !in response.body(), response.body())

		val notFound = get("/no-such-page")
		assertEquals(404, notFound.statusCode())
		assertEquals("application/problem+json", notFound.headers().firstValue("Content-Type").orElseThrow())
		assertEquals("요청한 주소를 찾을 수 없습니다.", jsonMapper.readTree(notFound.body())["detail"].stringValue())

		val wrongMethod = get("/api/v1/game-records")
		assertEquals(405, wrongMethod.statusCode())
		assertEquals("application/problem+json", wrongMethod.headers().firstValue("Content-Type").orElseThrow())
	}

	@Test
	fun `problem details keep their media type when the client accepts application json`() {
		val request = HttpRequest.newBuilder(uri("/api/v1/game-records"))
			.header("Content-Type", "application/json")
			.header("Accept", "application/json")
			.POST(HttpRequest.BodyPublishers.ofString("[]"))
			.build()
		val response = httpClient.send(request, HttpResponse.BodyHandlers.ofString())

		assertEquals(400, response.statusCode())
		assertEquals("application/problem+json", response.headers().firstValue("Content-Type").orElseThrow())
		assertEquals("urn:luminoxel:problem:invalid-request", jsonMapper.readTree(response.body())["type"].stringValue())
	}

	@ParameterizedTest
	@ValueSource(strings = ["/css/cache-probe.css", "/js/cache-probe.js", "/assets/cache-probe.svg"])
	fun `static resources are revalidated with no-cache and ETag`(path: String) {
		val first = get(path)
		assertEquals(200, first.statusCode())
		assertEquals("no-cache", first.headers().firstValue("Cache-Control").orElseThrow())
		val etag = assertNotNull(first.headers().firstValue("ETag").orElse(null))

		val revalidated = get(path, mapOf("If-None-Match" to etag))
		assertEquals(304, revalidated.statusCode())
		assertEquals("", revalidated.body())

		assertEquals(200, get(path, mapOf("If-None-Match" to "\"stale\"")).statusCode())
	}

	private fun assertSecurityHeaders(response: HttpResponse<String>) {
		val headers = response.headers()
		assertEquals(SecurityHeadersFilter.CONTENT_SECURITY_POLICY, headers.firstValue("Content-Security-Policy").orElse(null))
		assertEquals("nosniff", headers.firstValue("X-Content-Type-Options").orElse(null))
		assertEquals("no-referrer", headers.firstValue("Referrer-Policy").orElse(null))
	}
}
