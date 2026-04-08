"""
Aplicação Flask – API REST da Estação Meteorológica IoT (SPA mode).

O frontend é uma Single Page Application servida exclusivamente por GET /.
Todas as demais rotas são endpoints JSON consumidos pelo JavaScript.
"""

from flask import Flask, jsonify, render_template, request
from database import (
    init_db,
    inserir_leitura,
    listar_leituras,
    buscar_leitura,
    atualizar_leitura,
    deletar_leitura,
    contar_leituras,
    obter_estatisticas,
)

# ---------------------------------------------------------------------------
# Configuração
# ---------------------------------------------------------------------------

app = Flask(__name__)

# Registros por página na paginação
LEITURAS_POR_PAGINA = 10


# ---------------------------------------------------------------------------
# Helper de erros padronizados
# ---------------------------------------------------------------------------

def _erro(mensagem: str, codigo: int = 400):
    """Retorna resposta JSON de erro padronizada.

    Args:
        mensagem: Descrição legível do erro.
        codigo: Código HTTP a retornar.

    Returns:
        Tupla (Response JSON, código HTTP).
    """
    return jsonify({"erro": True, "mensagem": mensagem}), codigo


# ---------------------------------------------------------------------------
# SPA Shell – único ponto de entrada HTML
# ---------------------------------------------------------------------------

@app.route("/")
def index():
    """Serve o shell da SPA (Single Page Application).

    Todas as rotas de navegação (#/dashboard, #/historico, #/editar/:id)
    são gerenciadas pelo router.js no cliente.

    Returns:
        HTML da aplicação (index.html).
    """
    return render_template("index.html")


# ---------------------------------------------------------------------------
# API REST – /leituras
# ---------------------------------------------------------------------------

@app.route("/leituras", methods=["GET"])
def get_leituras():
    """Retorna leituras paginadas em JSON.

    Query params:
        pagina (int): Número da página (padrão: 1).

    Returns:
        JSON com lista de leituras e metadados de paginação.
    """
    try:
        pagina = max(1, int(request.args.get("pagina", 1)))
    except ValueError:
        pagina = 1

    offset   = (pagina - 1) * LEITURAS_POR_PAGINA
    leituras = listar_leituras(limite=LEITURAS_POR_PAGINA, offset=offset)
    total    = contar_leituras()

    return jsonify({
        "leituras":      leituras,
        "total":         total,
        "pagina":        pagina,
        "por_pagina":    LEITURAS_POR_PAGINA,
        "total_paginas": max(1, -(-total // LEITURAS_POR_PAGINA)),
    })


@app.route("/leituras", methods=["POST"])
def post_leitura():
    """Insere uma nova leitura via JSON.

    Body JSON:
        temperatura (float): Obrigatório.
        umidade     (float): Obrigatório.
        pressao     (float): Opcional.
        localizacao (str):   Opcional (padrão 'Lab').
        timestamp   (str):   Opcional (ISO 8601).

    Returns:
        JSON com id criado, status 201.
    """
    dados = request.get_json(silent=True)
    if not dados:
        return _erro("Corpo da requisição deve ser JSON válido.")

    for campo in ("temperatura", "umidade"):
        if campo not in dados:
            return _erro(f"Campo obrigatório ausente: '{campo}'.")
        try:
            float(dados[campo])
        except (TypeError, ValueError):
            return _erro(f"Campo '{campo}' deve ser numérico.")

    if "pressao" in dados and dados["pressao"] is not None:
        try:
            float(dados["pressao"])
        except (TypeError, ValueError):
            return _erro("Campo 'pressao' deve ser numérico.")

    novo_id = inserir_leitura(
        temperatura=float(dados["temperatura"]),
        umidade=float(dados["umidade"]),
        pressao=float(dados["pressao"]) if dados.get("pressao") is not None else None,
        localizacao=dados.get("localizacao", "Lab"),
        timestamp=dados.get("timestamp"),
    )

    return jsonify({"id": novo_id, "mensagem": "Leitura inserida com sucesso."}), 201


@app.route("/leituras/<int:leitura_id>", methods=["GET"])
def get_leitura(leitura_id: int):
    """Retorna uma leitura específica pelo ID.

    Args:
        leitura_id: ID da leitura.

    Returns:
        JSON com os dados da leitura ou 404.
    """
    leitura = buscar_leitura(leitura_id)
    if not leitura:
        return _erro(f"Leitura com id={leitura_id} não encontrada.", 404)
    return jsonify(leitura)


@app.route("/leituras/<int:leitura_id>", methods=["PUT"])
def put_leitura(leitura_id: int):
    """Atualiza campos de uma leitura existente.

    Args:
        leitura_id: ID da leitura.

    Body JSON:
        Qualquer subconjunto: temperatura, umidade, pressao,
        localizacao, timestamp.

    Returns:
        JSON com a leitura atualizada ou 404.
    """
    if not buscar_leitura(leitura_id):
        return _erro(f"Leitura com id={leitura_id} não encontrada.", 404)

    dados = request.get_json(silent=True)
    if not dados:
        return _erro("Corpo da requisição deve ser JSON válido.")

    return jsonify(atualizar_leitura(leitura_id, dados))


@app.route("/leituras/<int:leitura_id>", methods=["DELETE"])
def delete_leitura(leitura_id: int):
    """Remove uma leitura pelo ID.

    Args:
        leitura_id: ID da leitura.

    Returns:
        204 No Content em sucesso, 404 se não existir.
    """
    if not deletar_leitura(leitura_id):
        return _erro(f"Leitura com id={leitura_id} não encontrada.", 404)
    return "", 204


# ---------------------------------------------------------------------------
# API REST – /api/estatisticas
# ---------------------------------------------------------------------------

@app.route("/api/estatisticas")
def api_estatisticas():
    """Retorna estatísticas agregadas (média, mín, máx) de todas as grandezas.

    Returns:
        JSON com estatísticas de temperatura, umidade e pressão.
    """
    return jsonify(obter_estatisticas())


# ---------------------------------------------------------------------------
# Handlers de erro globais
# ---------------------------------------------------------------------------

@app.errorhandler(404)
def nao_encontrado(e):
    """Recurso não encontrado."""
    return _erro("Recurso não encontrado.", 404)


@app.errorhandler(405)
def metodo_nao_permitido(e):
    """Método HTTP não suportado."""
    return _erro("Método HTTP não permitido.", 405)


@app.errorhandler(500)
def erro_interno(e):
    """Erro interno do servidor."""
    return _erro("Erro interno do servidor.", 500)


# ---------------------------------------------------------------------------
# Ponto de entrada
# ---------------------------------------------------------------------------

if __name__ == "__main__":
    init_db()
    app.run(debug=True, host="0.0.0.0", port=5000)
