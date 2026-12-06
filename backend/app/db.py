"""MySQL connections and schema migrations.

One short-lived connection per call: the API does a handful of tiny reads, so a
pool is not worth it yet.
"""

import logging
import time
from collections.abc import Iterator
from contextlib import contextmanager
from urllib.parse import unquote, urlparse

import pymysql
from pymysql.cursors import DictCursor

from .config import settings

log = logging.getLogger(__name__)

# Ordered, append-only schema migrations. Applied versions are recorded in
# schema_version, so each step runs once per database.
MIGRATIONS: list[tuple[int, list[str]]] = [
    (
        1,
        [
            """
            CREATE TABLE IF NOT EXISTS npcs (
                id          VARCHAR(64)  PRIMARY KEY,
                name        VARCHAR(255) NOT NULL,
                role        VARCHAR(255) NOT NULL,
                dialogue    JSON         NOT NULL,
                updated_at  TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
            ) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci
            """,
        ],
    ),
    (
        # Branching dialogue trees -> free-text conversations.
        2,
        [
            "ALTER TABLE npcs DROP COLUMN dialogue",
            "ALTER TABLE npcs ADD COLUMN profile JSON NULL AFTER role",
            "DELETE FROM npcs",
            """
            CREATE TABLE conversations (
                id          CHAR(36)    PRIMARY KEY,
                npc_id      VARCHAR(64) NOT NULL,
                created_at  TIMESTAMP   NOT NULL DEFAULT CURRENT_TIMESTAMP,
                CONSTRAINT fk_conversations_npc FOREIGN KEY (npc_id) REFERENCES npcs (id) ON DELETE CASCADE
            ) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci
            """,
            """
            CREATE TABLE messages (
                id               BIGINT AUTO_INCREMENT PRIMARY KEY,
                conversation_id  CHAR(36)                 NOT NULL,
                speaker          ENUM('player', 'npc')    NOT NULL,
                text             TEXT                     NOT NULL,
                created_at       TIMESTAMP(3)             NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
                CONSTRAINT fk_messages_conversation FOREIGN KEY (conversation_id) REFERENCES conversations (id) ON DELETE CASCADE,
                INDEX ix_messages_conversation (conversation_id, id)
            ) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci
            """,
        ],
    ),
    (
        # The language is chosen per conversation (in the game), not per server start.
        3,
        ["ALTER TABLE conversations ADD COLUMN language VARCHAR(8) NOT NULL DEFAULT 'en' AFTER npc_id"],
    ),
]


def _connect_args() -> dict:
    url = urlparse(settings.database_url)
    if url.scheme not in ("mysql", "mysql+pymysql"):
        raise ValueError(f"DATABASE_URL must start with mysql://, got '{url.scheme}://'")
    return {
        "host": url.hostname or "localhost",
        "port": url.port or 3306,
        "user": unquote(url.username or ""),
        "password": unquote(url.password or ""),
        "database": url.path.lstrip("/"),
        "charset": "utf8mb4",
        "cursorclass": DictCursor,
        "autocommit": True,
        "connect_timeout": 5,
    }


@contextmanager
def connection() -> Iterator[pymysql.connections.Connection]:
    conn = pymysql.connect(**_connect_args())
    try:
        yield conn
    finally:
        conn.close()


def wait_for_db(timeout: float = 30) -> None:
    """The healthcheck gates startup, but retry briefly in case the server is still warming up."""
    deadline = time.monotonic() + timeout
    while True:
        try:
            with connection() as conn:
                conn.ping()
            return
        except pymysql.err.OperationalError as exc:
            if time.monotonic() > deadline:
                raise
            log.info("Waiting for MySQL: %s", exc)
            time.sleep(1)


def migrate() -> None:
    with connection() as conn, conn.cursor() as cur:
        cur.execute("CREATE TABLE IF NOT EXISTS schema_version (version INT PRIMARY KEY, applied_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP)")
        cur.execute("SELECT COALESCE(MAX(version), 0) AS v FROM schema_version")
        current = cur.fetchone()["v"]
        for version, statements in MIGRATIONS:
            if version <= current:
                continue
            # MySQL DDL auto-commits, so a step is not atomic: keep each statement simple.
            for sql in statements:
                cur.execute(sql)
            cur.execute("INSERT INTO schema_version (version) VALUES (%s)", (version,))
            log.info("Applied schema migration %d", version)
