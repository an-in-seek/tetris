# LUMINOXEL 프로세스 시퀀스 다이어그램

[PRD v1.5](../PRD.md)에 정의된 PC 웹 MVP의 흐름을 나타냅니다. 로컬 서버 실행부터 브라우저에서 게임을 끝내고 기록과 순위를 확인하기까지의 과정입니다.

## 로컬 실행과 게임 플레이

브라우저가 게임 화면을 불러오면 입력 처리, 게임 진행, 조작 이력 기록이 모두 브라우저 안에서 이루어집니다.

```mermaid
sequenceDiagram
    actor Player as 플레이어
    participant Browser as 브라우저
    participant Engine as 게임 엔진
    participant Server as Spring Boot
    participant DB as PostgreSQL

    Player->>Server: 로컬 터미널에서 bootRun 실행
    Server->>DB: Docker Compose로 DB 기동 및 Flyway 마이그레이션
    Player->>Browser: 로컬 주소에 접속
    Browser->>Server: GET /
    Server-->>Browser: 메인 화면 반환
    Player->>Browser: 게임 시작
    Browser->>Server: GET /game
    Server-->>Browser: 게임 화면 반환
    Browser->>Browser: 시드와 gameId 생성, 1.5초 준비 카운트다운
    Browser->>Engine: 시드로 게임 초기화

    loop 게임이 끝날 때까지 60Hz 고정 tick
        opt 수동 정지 또는 탭·창 비활성화
            Browser->>Browser: tick 중단, 보드·NEXT·HOLD 가림, 눌린 키 해제
            Player->>Browser: 재개
            Browser->>Browser: 3초 카운트다운 후 tick 재개
            Note right of Browser: 정지·재개 카운트다운 중에는 정지·재개 입력만 수신
        end
        Browser->>Browser: 재개용 SOFT_DROP_END(해당 시) → 키 입력 → DAS/ARR 자동 이동
        Browser->>Engine: step(actions)
        Engine->>Engine: 논리 동작 처리 후 게임이 계속되면 중력과 Lock 판정
        Engine-->>Browser: 게임 상태와 동작 처리 결과
        Browser->>Browser: 규칙에 따라 조작 이력 기록 및 화면 렌더링
        Note over Browser,Engine: 종료 시 남은 동작을 버리고 endTick은 종료 tick 번호 + 1
    end

    Browser->>Browser: 이번 점수가 더 높으면 규칙 버전별 개인 최고 점수 갱신
    Browser-->>Player: 최종 점수, 레벨, 줄 수, 플레이 시간 표시
```

결과 화면에서 다시 시작하면 페이지 새로고침 없이 새 시드와 `gameId`를 생성하고 준비 카운트다운부터 진행합니다.

## 기록 등록, 재시도 및 랭킹

플레이어가 닉네임을 입력하고 등록한 게임만 서버에 저장됩니다. 연결 실패나 응답 유실로 재전송할 때는 같은 `gameId`를 사용합니다.

```mermaid
sequenceDiagram
    actor Player as 플레이어
    participant Browser as 브라우저
    participant Queue as IndexedDB
    participant Server as Spring Boot
    participant DB as PostgreSQL

    Player->>Browser: 닉네임 입력 후 기록 등록
    loop 최초 제출 및 재시도 이벤트마다
        opt 저장된 요청 재전송
            Browser->>Queue: 재시도 버튼 또는 메인·게임 화면 진입 시 대기 요청 읽기
            Queue-->>Browser: 기존 gameId가 포함된 요청
        end
        Browser->>Server: POST /api/v1/game-records
        opt 요청이 서버에 도착함
            Server->>Server: Host·Origin·Content-Type → 5MiB 크기 제한 → JSON 객체와 gameId 형식 검사
            alt 호스트, 출처, 미디어 타입, 크기 또는 형식 오류
                Server-->>Browser: 403, 415, 413 또는 400 응답 전송
            else 헤더, 크기, 형식 검사 통과
                Server->>DB: gameId로 기존 기록 조회
                DB-->>Server: 조회 결과
                alt 이미 등록된 gameId
                    Server->>DB: 기존 기록의 현재 순위 조회
                    Server-->>Browser: 200 OK, recordId·playDurationMs·rank
                else 새 gameId
                    Server->>Server: rulesVersion → 닉네임·결과·조작 이력 등 검사
                    alt 규칙 버전 또는 값 검사 실패
                        Server-->>Browser: 409 또는 400 응답 전송
                    else 검사 통과
                        Server->>DB: 기록 저장 및 순위 조회
                        alt 새 기록이 저장됨
                            Server-->>Browser: 201 Created, recordId·playDurationMs·rank
                        else 같은 gameId가 먼저 저장됨
                            Server->>DB: 기존 기록과 순위 다시 조회
                            Server-->>Browser: 200 OK, recordId·playDurationMs·rank
                        end
                    end
                end
            end
        end
        alt 브라우저가 정수 rank가 담긴 201 또는 200을 받음
            Browser->>Queue: 대기 항목이 있으면 삭제
            Browser-->>Player: 등록 성공 및 순위 표시
        else 브라우저가 400·409·413을 받음
            Browser->>Queue: 대기 항목이 있으면 삭제
            Browser-->>Player: 등록 실패 사유 안내
        else 브라우저가 403·415를 받음
            Browser->>Queue: 등록 요청 보관
            alt 보관 성공
                Browser-->>Player: 페이지 주소 확인과 새로 고침 안내
            else 보관 실패
                Browser-->>Player: 보관 실패 안내 및 현재 화면에서 다시 등록 가능
            end
        else 응답 없음(10초 타임아웃 포함), 5xx, 정수 rank를 읽을 수 없는 201·200
            Browser->>Queue: 등록 요청 보관
            alt 보관 성공
                Browser-->>Player: 재시도 버튼 표시
            else 보관 실패
                Browser-->>Player: 보관 실패 안내 및 현재 화면에서 다시 등록 가능
            end
        end
    end

    opt 플레이어가 랭킹 화면을 엶
        Player->>Browser: 랭킹 보기
        Browser->>Server: GET /ranking
        Server->>DB: 선택한 규칙 버전의 상위 100개 조회, 기본은 현재 버전
        DB-->>Server: 랭킹 데이터
        Server-->>Browser: 랭킹 화면 반환
    end
```
