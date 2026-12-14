# LUMINOXEL (루미녹셀)

로컬 PC의 브라우저용 낙하 블록 퍼즐 게임입니다. 어두운 보드와 네온 크리스털 블록, PC 키보드 플레이, 로컬 기록 랭킹을 제공합니다.

## 개발 상태

PC 웹 MVP(PRD §14 Phase 1~6)를 구현했습니다.

- 게임 엔진: 고정 60Hz, 시드 기반 7-bag, SRS 회전, 고정 지연, 홀드, 고스트, 점수와 레벨
- 화면: 메인, 게임(준비 카운트다운, 일시 정지, 게임 종료, 설정), 랭킹
- 기록: 등록 API, 버전별 랭킹, 서버에 닿지 못한 기록의 보관과 자동 재전송
- 테스트: Kotlin 통합 테스트, JS 단위 테스트와 골든 리플레이, Playwright E2E

PC 웹을 먼저 완성한 뒤 Phase 7에서 모바일 웹과 터치 조작을 추가합니다.

## 준비물

| 도구 | 용도 |
| --- | --- |
| JDK 25 | 서버 빌드와 실행 |
| Docker Desktop | PostgreSQL 실행. 서버를 띄우면 자동으로 기동합니다 |
| Node.js 22 이상 | JS 테스트와 E2E 테스트 (게임 실행에는 필요 없음) |

## 로컬 실행

저장소 루트에서 Gradle Wrapper를 실행합니다.

| 작업 | Windows PowerShell | macOS / Linux |
| --- | --- | --- |
| 서버 실행 | `.\gradlew.bat bootRun` | `sh ./gradlew bootRun` |
| 전체 검사 (Kotlin + JS 테스트) | `.\gradlew.bat check` | `sh ./gradlew check` |

서버가 뜨면 [http://127.0.0.1:8080/](http://127.0.0.1:8080/)에 접속합니다. 서버를 종료하려면 실행 중인 터미널에서 `Ctrl+C`를 누릅니다.

- 서버는 `127.0.0.1`에만 바인딩합니다. 같은 네트워크의 다른 기기에서 접속해야 할 때만 `--server.address=0.0.0.0` 옵션이나 `SERVER_ADDRESS` 환경 변수로 엽니다.
- 기록은 Docker 볼륨 `luminoxel_postgres-data`에 남습니다. 서버를 다시 띄워도 랭킹이 유지됩니다.
- 테스트 서버(`gradlew bootTestRun`)에서는 게임 화면 주소에 `?seed=숫자`를 붙여 블록 순서를 고정할 수 있습니다. 일반 실행(`bootRun`)에서는 무시합니다.

## 테스트

| 작업 | 명령 |
| --- | --- |
| JS 단위 테스트만 | `npm test` |
| E2E 테스트 (Chromium, Firefox, WebKit) | `npm install` 후 `npx playwright install` 다음 `npm run e2e` |
| 골든 리플레이 기대값 다시 만들기 | `npm run golden` |

- E2E는 `gradlew bootTestRun`으로 포트 `18080`에 테스트 서버를 띄웁니다. 테스트 서버는 Testcontainers로 일회용 PostgreSQL을 쓰므로 실제 기록을 건드리지 않습니다.
- 골든 리플레이 기대값을 바꾸는 변경은 엔진 규칙이 바뀐 것입니다. `rules_version`을 올리고 바꾼 이유를 함께 기록합니다 (PRD §8.5).

## 프로젝트 문서

- [PRD.md](PRD.md)에서 게임 규칙, 키보드 조작, 화면, 기록 API, 개발 단계와 완료 기준을 확인할 수 있습니다.
- [프로세스 시퀀스 다이어그램](docs/process-sequence.md)에서 게임 플레이, 기록 등록·재시도, 랭킹 조회 흐름을 확인할 수 있습니다.
- [CLAUDE.md](CLAUDE.md)에 저장소 작업 지침과 개발 명령이 있습니다.
