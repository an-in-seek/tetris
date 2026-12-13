# LUMINOXEL (루미녹셀)

로컬 PC의 브라우저용 낙하 블록 퍼즐 게임입니다. 첫 버전은 어두운 보드와 네온 크리스털 블록, PC 키보드 플레이, 로컬 기록 랭킹을 목표로 합니다.

## 개발 상태

현재는 Kotlin과 Spring Boot로 만든 기본 애플리케이션을 실행할 수 있습니다. 게임 화면, 플레이 엔진, 기록 저장과 랭킹은 개발 예정입니다.

- Phase 1에서 기본 화면과 PostgreSQL(Docker Compose), Flyway를 추가합니다.
- PC 웹을 먼저 완성한 뒤 Phase 7에서 모바일 웹과 터치 조작을 추가합니다.

## 로컬 실행

JDK 25를 설치한 뒤 저장소 루트에서 Gradle Wrapper를 실행합니다.

| 작업 | Windows PowerShell | macOS / Linux |
| --- | --- | --- |
| 서버 실행 | `.\gradlew.bat bootRun` | `sh ./gradlew bootRun` |
| 테스트 및 검사 | `.\gradlew.bat check` | `sh ./gradlew check` |

서버는 기본 포트 `8080`에서 실행됩니다. 게임 화면을 연결하기 전에는 [로컬 서버 주소](http://127.0.0.1:8080/)에 접속하면 404가 표시됩니다. 서버를 종료하려면 실행 중인 터미널에서 `Ctrl+C`를 누릅니다.

## 프로젝트 문서

- [PRD.md](PRD.md)에서 게임 규칙, 키보드 조작, 화면, 기록 API, 개발 단계와 완료 기준을 확인할 수 있습니다.
- [프로세스 시퀀스 다이어그램](docs/process-sequence.md)에서 게임 플레이, 기록 등록·재시도, 랭킹 조회 흐름을 확인할 수 있습니다.
- [CLAUDE.md](CLAUDE.md)에 저장소 작업 지침과 개발 명령이 있습니다.
