package com.elseeker.game.luminoxel

import org.springframework.boot.fromApplication
import org.springframework.boot.with

/**
 * `./gradlew bootTestRun`: compose.yaml 대신 일회용 Testcontainers PostgreSQL로 서버를 띄운다 (E2E용).
 * 포트는 `--args='--server.port=18080'`이나 `SERVER_PORT=18080`으로 바꾼다.
 * E2E가 블록 순서를 고정할 수 있도록 게임 화면의 `?seed=` 를 켠다.
 */
fun main(args: Array<String>) {
	fromApplication<LuminoxelApplication>()
		.with(TestcontainersConfiguration::class)
		.run("--spring.docker.compose.enabled=false", "--luminoxel.seed-parameter-enabled=true", *args)
}
