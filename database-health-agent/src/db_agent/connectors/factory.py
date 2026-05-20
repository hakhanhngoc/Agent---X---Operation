"""Factory: từ (db_type, node) → DBConnection instance."""

from __future__ import annotations

from ..models.input import DatabaseNodeInput, DBCredentials, DBType
from .base import DBConnection
from .mysql import MySQLConnection
from .oracle import OracleConnection
from .postgresql import PostgresConnection

_DEFAULT_PORTS = {
    DBType.POSTGRESQL: 5432,
    DBType.MYSQL: 3306,
    DBType.MARIADB: 3306,
    DBType.ORACLE: 1521,
}


def get_connector(
    db_type: DBType,
    node: DatabaseNodeInput,
    creds: DBCredentials,
    connect_timeout: int = 10,
    query_timeout: int = 30,
) -> DBConnection:
    """Trả connection (chưa mở) — caller dùng `async with`."""
    port = node.port or _DEFAULT_PORTS[db_type]

    if db_type == DBType.POSTGRESQL:
        return PostgresConnection(
            host=node.host,
            port=port,
            database=node.database or "postgres",
            user=creds.username,
            password=creds.password,
            connect_timeout=connect_timeout,
            query_timeout=query_timeout,
        )
    if db_type in (DBType.MYSQL, DBType.MARIADB):
        return MySQLConnection(
            host=node.host,
            port=port,
            user=creds.username,
            password=creds.password,
            database=node.database,
            connect_timeout=connect_timeout,
            query_timeout=query_timeout,
        )
    if db_type == DBType.ORACLE:
        return OracleConnection(
            host=node.host,
            port=port,
            user=creds.username,
            password=creds.password,
            service_name=node.service_name,
            sid=node.sid,
            connect_timeout=connect_timeout,
            query_timeout=query_timeout,
        )
    raise ValueError(f"Unsupported db_type: {db_type}")
