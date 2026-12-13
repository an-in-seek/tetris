# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## 프로젝트 상태

LUMINOXEL은 로컬 PC에서만 실행하는 웹 기반 낙하 블록 퍼즐 게임이다. 현재는 Phase 0(이름·디자인 확정)까지 끝났고, 코드는 Spring Boot 뼈대뿐이다.

**[PRD.md](PRD.md)가 유일한 명세다.** 게임 규칙, 점수, 조작, API, DB 스키마, 테스트 범위, 개발 단계(§14)가 모두 여기 있다. 기능을 구현하기 전에 해당 절을 읽고, 수치나 동작을 추측하지 않는다. 명세와 코드가 어긋나거나 명세가 모호하면 코드에서 임의로 정하지 말고 PRD 개정을 제안한다.

## 명령

```bash
./gradlew bootRun                     # 서버 실행
./gradlew test                        # Kotlin 테스트
./gradlew check                       # 전체 검사 (Phase 완료 기준)
./gradlew test --tests "com.elseeker.game.luminoxel.LuminoxelApplicationTests"   # 단일 테스트 클래스
./gradlew test --tests "*ApplicationTests.contextLoads"                         # 단일 테스트 메서드
```

- JDK 25 toolchain, Kotlin 2.4.21, Spring Boot 4.2.0, Gradle Wrapper 9.9.4.
- PRD상 Phase 1에서 PostgreSQL(Docker Compose, `bootRun` 시 자동 기동), Flyway, JS 단위 테스트(`node:test`), E2E(Playwright)가 추가된다. 추가되면 이 절을 갱신한다.

## 아키텍처 (PRD §2, §5, §11)

- **게임은 브라우저에서 돈다.** 서버는 화면(Thymeleaf), 기록 등록 API, 랭킹 API, PostgreSQL 저장만 맡는다. 로컬 전용이라 서버는 리플레이를 재검증하지 않는다(공개 배포용 항목은 PRD 부록 A).
- **결정적 엔진:** 고정 60Hz tick, mulberry32 PRNG + 7-bag, 같은 시드와 조작 이력이면 어느 브라우저에서도 같은 결과가 나와야 한다. 엔진 코드는 DOM, `window`, rAF, `Date`, `performance`, `Math.random`을 쓰지 않는다(정적 검사로 강제할 예정).
- **계층 분리:** 엔진 / 입력 / 렌더링 / UI를 처음부터 나눈다. Phase 7(모바일 웹)에서 입력과 UI만 추가하고 엔진은 다시 쓰지 않는 것이 목표다.
- **입력은 논리 동작(코드 0–7)으로 바뀌어 엔진에 들어가고**, 상태를 바꾼 동작만 조작 이력에 기록된다(§5.10). tick 처리 순서는 §5.9 의사코드를 그대로 따른다.
- **`rules_version`:** 엔진 동작이나 결과가 바뀌는 변경(버그 수정 포함)은 `rules_version`을 올리고, 골든 리플레이 기대값을 바꾼 이유를 함께 기록한다(§8.5). 랭킹은 버전별로 나뉜다.
- 프론트엔드는 번들러 없는 Vanilla JS ES Modules + Canvas 2D다. 빌드 도구를 들이지 않는다.

## 지켜야 할 제약

- **로컬 전용:** 서버는 기본적으로 `127.0.0.1`에만 바인딩한다. LAN 공개는 설정으로만 켠다.
- **지식재산권(§17):** 장르 공통 규칙(SRS, 7-bag, 홀드, 고스트 등)은 쓰되, 이름·외형은 독자적으로 유지한다.
  - "Tetris" 및 유사 명칭을 코드 식별자 이외의 화면·문서·자산에 쓰지 않는다. 4줄 제거는 "Quad"라 부른다. "tetromino"는 수학 용어라 써도 된다.
  - 블록 색은 §7.2 팔레트를 쓴다. 공식 가이드라인의 블록별 색 배정(I 하늘·O 노랑·T 보라·S 초록·Z 빨강·J 파랑·L 주황)과 겹치게 바꾸지 않는다.
  - 화면 배치도 전형적인 3열 배치(왼쪽 HOLD·가운데 보드·오른쪽 NEXT)를 따르지 않는다(§7.4).
- GitHub 저장소(`an-in-seek/tetris`, Phase 1에 `luminoxel`로 이름 변경 예정)는 Private이다.

## 작업 관례

- 문서, 커밋 메시지, 사용자와의 대화는 한국어로 쓴다. 커밋 메시지는 한 줄 요약 뒤에 변경 항목을 `-` 목록으로 적는다.
- PRD를 고칠 때는 상단 문서 버전과 변경 이력 표를 함께 갱신한다.
- Windows 환경이며 `core.autocrlf`가 켜져 있어 커밋 시 LF→CRLF 경고가 나오는 것은 정상이다.
