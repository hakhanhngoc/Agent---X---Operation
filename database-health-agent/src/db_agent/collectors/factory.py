"""Factory cho collectors."""

from __future__ import annotations

from ..models.input import DBType
from .base import BaseCollector
from .mysql_queries import MySQLCollector
from .oracle_queries import OracleCollector
from .postgresql_queries import PostgresCollector


def get_collector(db_type: DBType) -> BaseCollector:
    if db_type == DBType.POSTGRESQL:
        return PostgresCollector()
    if db_type in (DBType.MYSQL, DBType.MARIADB):
        return MySQLCollector()
    if db_type == DBType.ORACLE:
        return OracleCollector()
    raise ValueError(f"Unsupported db_type: {db_type}")
