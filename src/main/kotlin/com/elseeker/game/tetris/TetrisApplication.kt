package com.elseeker.game.tetris

import org.springframework.boot.autoconfigure.SpringBootApplication
import org.springframework.boot.runApplication

@SpringBootApplication
class TetrisApplication

fun main(args: Array<String>) {
	runApplication<TetrisApplication>(*args)
}
