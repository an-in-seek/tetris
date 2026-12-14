package com.elseeker.game.luminoxel.game.presentation

import com.elseeker.game.luminoxel.common.LuminoxelProperties
import org.springframework.stereotype.Controller
import org.springframework.ui.Model
import org.springframework.web.bind.annotation.GetMapping

/** 메인 화면과 게임 화면. 현재 규칙 버전은 `data-rules-version` 속성으로 브라우저에 전달된다. */
@Controller
class GamePageController(private val properties: LuminoxelProperties) {

	@GetMapping("/")
	fun index(model: Model): String {
		model.addAttribute("rulesVersion", properties.rulesVersion)
		return "index"
	}

	@GetMapping("/game")
	fun game(model: Model): String {
		model.addAttribute("rulesVersion", properties.rulesVersion)
		model.addAttribute("seedParameterEnabled", properties.seedParameterEnabled)
		return "game"
	}
}
