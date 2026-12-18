from pgvector.psycopg import register_vector
from psycopg import Connection
from psycopg.rows import dict_row
from psycopg_pool import ConnectionPool

from .settings import settings


def _configure(conn: Connection) -> None:
    register_vector(conn)
    conn.row_factory = dict_row  # type: ignore[assignment]


pool = ConnectionPool(
    settings.database_url,
    min_size=1,
    max_size=max(2, settings.worker_concurrency + 1),
    configure=_configure,
    open=False,
)
