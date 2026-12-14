# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## 프로젝트 상태

LUMINOXEL은 로컬 PC에서만 실행하는 웹 기반 낙하 블록 퍼즐 게임이다. PC 웹 MVP(PRD §14 Phase 1~6)를 구현했다. 다음은 PRD v1.6에서 더한 요구사항의 코드 반영(§18 남은 일)이고, 그 뒤가 Phase 7(모바일 웹)이다.

- 엔진: `src/main/resources/static/js/engine/` (순수 JS, 브라우저·Node 공용)
- 입력·렌더러·기록 등록 등 브라우저 코드: `static/js/client/`, 화면 진입점은 `static/js/main.js`(게임)와 `home.js`(메인)
- 서버: `src/main/kotlin/.../{game,ranking,common}`, 기능별로 presentation / application / domain / infrastructure 계층
- 테스트: `src/test/javascript/`(엔진·클라이언트), `src/test/fixtures/replays/`(골든 리플레이), `src/test/e2e/`(Playwright), `src/test/kotlin/`

**[PRD.md](PRD.md)가 유일한 명세다.** 게임 규칙, 점수, 조작, API, DB 스키마, 테스트 범위, 개발 단계(§14)가 모두 여기 있다. 기능을 구현하기 전에 해당 절을 읽고, 수치나 동작을 추측하지 않는다. 명세와 코드가 어긋나거나 명세가 모호하면 코드에서 임의로 정하지 말고 PRD 개정을 제안한다.

## 명령

```bash
./gradlew bootRun                     # 서버 실행
./gradlew test                        # Kotlin 테스트
./gradlew check                       # 전체 검사 (Phase 완료 기준)
./gradlew test --tests "com.elseeker.game.luminoxel.LuminoxelApplicationTests"   # 단일 테스트 클래스
./gradlew test --tests "*ApplicationTests.contextLoads"                         # 단일 테스트 메서드
```

```bash
npm test                              # JS 단위 테스트 (node:test, check의 jsTest와 같다)
node --test src/test/javascript/engine/engine.test.js   # JS 테스트 파일 하나
npm run e2e                           # Playwright E2E (bootTestRun으로 18080 포트에 테스트 서버 기동)
npm run golden                        # 골든 리플레이 기대값 재생성 (rules_version 변경 때만)
```

- JDK 25 toolchain, Kotlin 2.4.21, Spring Boot 4.2.0.
- PostgreSQL 17은 `compose.yaml`로 정의되어 `bootRun` 시 자동 기동한다. 테스트와 `bootTestRun`은 Testcontainers의 일회용 DB를 쓴다. 스키마는 Flyway(`db/migration`)로만 바꾼다.
- `check`는 Node로 JS 단위 테스트(`jsTest`)까지 돌린다. `package.json`은 테스트 도구 전용이며 런타임에 번들하지 않는다.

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
