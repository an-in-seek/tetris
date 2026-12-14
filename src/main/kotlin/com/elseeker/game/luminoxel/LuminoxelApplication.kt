package com.elseeker.game.luminoxel

import org.springframework.boot.autoconfigure.SpringBootApplication
import org.springframework.boot.context.properties.ConfigurationPropertiesScan
import org.springframework.boot.runApplication

@SpringBootApplication
@ConfigurationPropertiesScan
class LuminoxelApplication

fun main(args: Array<String>) {
	runApplication<LuminoxelApplication>(*args)
}
