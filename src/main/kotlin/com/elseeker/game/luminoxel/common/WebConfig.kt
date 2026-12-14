package com.elseeker.game.luminoxel.common

import jakarta.servlet.DispatcherType
import org.springframework.boot.web.servlet.FilterRegistrationBean
import org.springframework.context.annotation.Bean
import org.springframework.context.annotation.Configuration
import org.springframework.core.Ordered
import org.springframework.web.filter.ShallowEtagHeaderFilter

@Configuration(proxyBeanMethods = false)
class WebConfig {

	@Bean
	fun securityHeadersFilter() = FilterRegistrationBean(SecurityHeadersFilter()).apply {
		order = Ordered.HIGHEST_PRECEDENCE
		setDispatcherTypes(DispatcherType.REQUEST, DispatcherType.ERROR)
	}

	/**
	 * PRD §8.5: 정적 파일은 `Cache-Control: no-cache`(application.yaml)와 ETag로 매번 재검증한다.
	 * `If-None-Match`가 맞으면 304를 돌려준다.
	 */
	@Bean
	fun staticResourceEtagFilter() = FilterRegistrationBean(ShallowEtagHeaderFilter()).apply {
		addUrlPatterns("/css/*", "/js/*", "/assets/*")
	}
}
