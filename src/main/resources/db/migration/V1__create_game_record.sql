-- PRD §10.1 game_record
CREATE TABLE game_record
(
    id            BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    game_id       UUID        NOT NULL,
    rules_version INTEGER     NOT NULL,
    seed          BIGINT      NOT NULL,
    nickname      VARCHAR(12) NOT NULL,
    score         BIGINT      NOT NULL,
    level         INTEGER     NOT NULL,
    cleared_lines INTEGER     NOT NULL,
    play_ticks    INTEGER     NOT NULL,
    input_log     BYTEA       NOT NULL,
    created_at    TIMESTAMPTZ NOT NULL,
    CONSTRAINT uk_game_record_game_id UNIQUE (game_id)
);

CREATE INDEX idx_game_record_ranking
    ON game_record (rules_version, score DESC, cleared_lines DESC, play_ticks ASC, id ASC);
