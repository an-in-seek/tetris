package com.elseeker.game.luminoxel.common

import org.springframework.boot.context.properties.ConfigurationProperties

@ConfigurationProperties("luminoxel")
data class LuminoxelProperties(
	/** 서버가 받는 현재 게임 규칙 버전 (PRD §8.5). */
	val rulesVersion: Int,
	/**
	 * 게임 화면의 `?seed=` 로 블록 순서를 고정할 수 있게 한다. E2E용 테스트 서버(`bootTestRun`)에서만 켠다.
	 * 평소에는 꺼 두어 시드를 항상 브라우저가 무작위로 만든다 (PRD §5.2).
	 */
	val seedParameterEnabled: Boolean = false,
)
