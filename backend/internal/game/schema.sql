CREATE TABLE IF NOT EXISTS players (
    id uuid PRIMARY KEY,
    balance bigint NOT NULL DEFAULT 1000000 CHECK (balance >= 0),
    revision bigint NOT NULL DEFAULT 0
);

-- The unscheduled row reserves a stable ID for next-round bets.
CREATE TABLE IF NOT EXISTS rounds (
    id uuid PRIMARY KEY,
    starts_at bigint,
    crash_x100 integer CHECK (crash_x100 BETWEEN 100 AND 10000),
    ended_at bigint,
    CHECK ((starts_at IS NULL) = (crash_x100 IS NULL)),
    CHECK (ended_at IS NULL OR (starts_at IS NOT NULL AND ended_at >= starts_at))
);
CREATE UNIQUE INDEX IF NOT EXISTS single_pending ON rounds ((true)) WHERE starts_at IS NULL;
CREATE UNIQUE INDEX IF NOT EXISTS single_live ON rounds ((true)) WHERE starts_at IS NOT NULL AND ended_at IS NULL;
CREATE INDEX IF NOT EXISTS history ON rounds (ended_at DESC) WHERE ended_at IS NOT NULL;

CREATE TABLE IF NOT EXISTS bets (
    id uuid PRIMARY KEY,
    round_id uuid NOT NULL REFERENCES rounds,
    player_id uuid NOT NULL REFERENCES players,
    slot smallint NOT NULL CHECK (slot IN (1, 2)),
    amount bigint NOT NULL CHECK (amount BETWEEN 100 AND 100000000),
    auto_x100 integer NOT NULL CHECK (auto_x100 = 0 OR auto_x100 BETWEEN 101 AND 10000),
    state text NOT NULL CHECK (state IN ('open','cancelled','cashed','lost')),
    cash_x100 integer NOT NULL DEFAULT 0 CHECK (cash_x100 BETWEEN 0 AND 10000),
    CHECK ((state = 'cashed') = (cash_x100 >= 100))
);
CREATE UNIQUE INDEX IF NOT EXISTS slot_per_round ON bets (round_id, player_id, slot) WHERE state <> 'cancelled';
CREATE INDEX IF NOT EXISTS pending_targets ON bets (round_id, auto_x100) WHERE state = 'open' AND auto_x100 > 0;

CREATE TABLE IF NOT EXISTS ledger (
    player_id uuid NOT NULL REFERENCES players,
    revision bigint NOT NULL,
    bet_id uuid NOT NULL REFERENCES bets,
    kind text NOT NULL,
    delta bigint NOT NULL,
    balance bigint NOT NULL,
    at_ms bigint NOT NULL,
    PRIMARY KEY (player_id, revision),
    UNIQUE (bet_id, kind)
);
CREATE TABLE IF NOT EXISTS commands (
    player_id uuid NOT NULL REFERENCES players,
    request_id text NOT NULL,
    command jsonb NOT NULL,
    reply jsonb NOT NULL,
    PRIMARY KEY (player_id, request_id)
);
CREATE TABLE IF NOT EXISTS outbox (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    payload jsonb NOT NULL
);
