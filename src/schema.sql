-- Esquema do banco de dados da Estação Meteorológica IoT
-- Criação da tabela principal de leituras de sensores

CREATE TABLE IF NOT EXISTS leituras (
    id          INTEGER  PRIMARY KEY AUTOINCREMENT,
    temperatura REAL     NOT NULL,
    umidade     REAL     NOT NULL,
    pressao     REAL,
    localizacao TEXT     DEFAULT 'Lab',
    timestamp   DATETIME DEFAULT (datetime('now', 'localtime'))
);

-- Índice para acelerar buscas por timestamp
CREATE INDEX IF NOT EXISTS idx_leituras_timestamp ON leituras (timestamp DESC);
