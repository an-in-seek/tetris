package com.elseeker.game.luminoxel.common

import jakarta.servlet.Filter
import jakarta.servlet.FilterChain
import jakarta.servlet.ServletRequest
import jakarta.servlet.ServletResponse
import jakarta.servlet.http.HttpServletResponse

/** 모든 응답에 보안 헤더를 붙인다 (PRD §12). 인라인 스크립트는 금지하고 서버 값은 `data-*` 속성으로 전달한다. */
class SecurityHeadersFilter : Filter {

	override fun doFilter(request: ServletRequest, response: ServletResponse, chain: FilterChain) {
		(response as HttpServletResponse).apply {
			setHeader("Content-Security-Policy", CONTENT_SECURITY_POLICY)
			setHeader("X-Content-Type-Options", "nosniff")
			setHeader("Referrer-Policy", "no-referrer")
		}
		chain.doFilter(request, response)
	}

	companion object {
		const val CONTENT_SECURITY_POLICY =
			"default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; " +
				"font-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'"
	}
}
