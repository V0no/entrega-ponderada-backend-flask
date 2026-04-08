"""
Módulo de acesso ao banco de dados SQLite.

Fornece funções CRUD para a tabela de leituras da estação meteorológica,
garantindo conexão otimizada com WAL e busy_timeout configurados.
"""

import sqlite3
import os
from typing import Optional

# Caminho absoluto do banco de dados (mesmo diretório que este módulo)
DATABASE_PATH = os.path.join(os.path.dirname(__file__), "estacao.db")
SCHEMA_PATH   = os.path.join(os.path.dirname(__file__), "schema.sql")


def get_db_connection() -> sqlite3.Connection:
    """Abre e configura uma conexão com o banco de dados SQLite.

    Returns:
        Conexão SQLite configurada com row_factory, WAL e busy_timeout.
    """
    conn = sqlite3.connect(DATABASE_PATH)

    # Retorna linhas como dicionários
    conn.row_factory = sqlite3.Row

    # WAL melhora concorrência entre leituras e escritas
    conn.execute("PRAGMA journal_mode=WAL;")

    # Aguarda até 5 s caso o banco esteja ocupado por outro processo
    conn.execute("PRAGMA busy_timeout=5000;")

    return conn


def init_db() -> None:
    """Inicializa o banco de dados aplicando o schema SQL.

    Cria as tabelas e índices caso ainda não existam.
    """
    with get_db_connection() as conn:
        with open(SCHEMA_PATH, "r", encoding="utf-8") as schema_file:
            conn.executescript(schema_file.read())
    print("[DB] Banco de dados inicializado com sucesso.")


def inserir_leitura(
    temperatura: float,
    umidade: float,
    pressao: Optional[float] = None,
    localizacao: str = "Lab",
    timestamp: Optional[str] = None,
) -> int:
    """Insere uma nova leitura de sensores no banco.

    Args:
        temperatura: Temperatura em graus Celsius.
        umidade: Umidade relativa do ar em percentual (%).
        pressao: Pressão atmosférica em hPa (opcional).
        localizacao: Nome do local de coleta (padrão: 'Lab').
        timestamp: Data/hora em formato ISO 8601 (opcional; usa now se None).

    Returns:
        ID da linha inserida.
    """
    sql = """
        INSERT INTO leituras (temperatura, umidade, pressao, localizacao, timestamp)
        VALUES (?, ?, ?, ?, COALESCE(?, datetime('now', 'localtime')))
    """
    with get_db_connection() as conn:
        cursor = conn.execute(sql, (temperatura, umidade, pressao, localizacao, timestamp))
        conn.commit()
        return cursor.lastrowid


def listar_leituras(limite: int = 10, offset: int = 0) -> list[dict]:
    """Retorna leituras paginadas ordenadas da mais recente para a mais antiga.

    Args:
        limite: Quantidade máxima de registros a retornar.
        offset: Número de registros a pular (para paginação).

    Returns:
        Lista de dicionários representando cada leitura.
    """
    sql = """
        SELECT id, temperatura, umidade, pressao, localizacao, timestamp
        FROM   leituras
        ORDER  BY timestamp DESC
        LIMIT  ? OFFSET ?
    """
    with get_db_connection() as conn:
        rows = conn.execute(sql, (limite, offset)).fetchall()
        return [dict(row) for row in rows]


def buscar_leitura(leitura_id: int) -> Optional[dict]:
    """Busca uma leitura específica pelo seu ID.

    Args:
        leitura_id: Identificador primário da leitura.

    Returns:
        Dicionário com os dados da leitura, ou None se não existir.
    """
    sql = "SELECT * FROM leituras WHERE id = ?"
    with get_db_connection() as conn:
        row = conn.execute(sql, (leitura_id,)).fetchone()
        return dict(row) if row else None


def atualizar_leitura(leitura_id: int, dados: dict) -> Optional[dict]:
    """Atualiza campos de uma leitura existente.

    Apenas os campos presentes em ``dados`` são atualizados (PATCH semântico).

    Args:
        leitura_id: ID da leitura a atualizar.
        dados: Dicionário com campos e novos valores.

    Returns:
        Dicionário com a leitura atualizada, ou None se não existir.
    """
    # Campos permitidos para evitar SQL injection via chaves arbitrárias
    campos_permitidos = {"temperatura", "umidade", "pressao", "localizacao", "timestamp"}
    campos_validos = {k: v for k, v in dados.items() if k in campos_permitidos}

    if not campos_validos:
        return buscar_leitura(leitura_id)

    set_clause = ", ".join(f"{campo} = ?" for campo in campos_validos)
    valores    = list(campos_validos.values()) + [leitura_id]

    sql = f"UPDATE leituras SET {set_clause} WHERE id = ?"
    with get_db_connection() as conn:
        conn.execute(sql, valores)
        conn.commit()

    return buscar_leitura(leitura_id)


def deletar_leitura(leitura_id: int) -> bool:
    """Remove uma leitura do banco de dados.

    Args:
        leitura_id: ID da leitura a remover.

    Returns:
        True se alguma linha foi removida, False caso contrário.
    """
    sql = "DELETE FROM leituras WHERE id = ?"
    with get_db_connection() as conn:
        cursor = conn.execute(sql, (leitura_id,))
        conn.commit()
        return cursor.rowcount > 0


def contar_leituras() -> int:
    """Retorna o total de leituras cadastradas.

    Returns:
        Número inteiro com o total de registros.
    """
    with get_db_connection() as conn:
        row = conn.execute("SELECT COUNT(*) AS total FROM leituras").fetchone()
        return row["total"]


def obter_estatisticas() -> dict:
    """Calcula estatísticas agregadas de temperatura, umidade e pressão.

    Returns:
        Dicionário com média, mínimo e máximo de cada grandeza, além do
        total de leituras e da data da última leitura.
    """
    sql = """
        SELECT
            COUNT(*)            AS total,
            ROUND(AVG(temperatura), 2) AS temp_media,
            ROUND(MIN(temperatura), 2) AS temp_min,
            ROUND(MAX(temperatura), 2) AS temp_max,
            ROUND(AVG(umidade),    2)  AS umid_media,
            ROUND(MIN(umidade),    2)  AS umid_min,
            ROUND(MAX(umidade),    2)  AS umid_max,
            ROUND(AVG(pressao),    2)  AS pres_media,
            ROUND(MIN(pressao),    2)  AS pres_min,
            ROUND(MAX(pressao),    2)  AS pres_max,
            MAX(timestamp)             AS ultima_leitura
        FROM leituras
    """
    with get_db_connection() as conn:
        row = conn.execute(sql).fetchone()
        return dict(row)
