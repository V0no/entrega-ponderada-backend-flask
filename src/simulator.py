"""
Simulador de sensores IoT para a Estação Meteorológica.

Gera leituras sintéticas de temperatura e umidade com variação suave
(random.gauss) e as envia via POST para a API REST local.

Uso:
    python simulator.py          # loop contínuo
    python simulator.py --seed   # insere 30 leituras históricas antes do loop
"""

import argparse
import random
import time
from datetime import datetime, timedelta
from typing import Optional

import requests

# ---------------------------------------------------------------------------
# Configuração
# ---------------------------------------------------------------------------

API_URL        = "http://localhost:5000/leituras"
INTERVALO_SEG  = 5     # pausa entre leituras em modo contínuo

# Limites realistas dos sensores
TEMP_MIN, TEMP_MAX       = 20.0, 35.0
UMID_MIN, UMID_MAX       = 40.0, 80.0
PRES_MIN, PRES_MAX       = 980.0, 1025.0

# Desvio padrão para variação suave (gaussiana)
TEMP_SIGMA = 0.4
UMID_SIGMA = 0.8
PRES_SIGMA = 0.5

# Backoff exponencial para retry
BACKOFF_BASE   = 2   # segundos
BACKOFF_MAX    = 60  # limite máximo de espera


# ---------------------------------------------------------------------------
# Gerador de valores suaves
# ---------------------------------------------------------------------------

class GeradorSuave:
    """Gerador de valores contínuos com variação gaussiana e limites.

    Attributes:
        valor_atual: Último valor gerado.
        v_min: Valor mínimo permitido.
        v_max: Valor máximo permitido.
        sigma: Desvio padrão da distribuição gaussiana.
    """

    def __init__(self, valor_inicial: float, v_min: float, v_max: float, sigma: float) -> None:
        """Inicializa o gerador com valor e limites.

        Args:
            valor_inicial: Ponto de partida da série.
            v_min: Limite inferior do intervalo.
            v_max: Limite superior do intervalo.
            sigma: Desvio padrão do ruído gaussiano.
        """
        self.valor_atual = valor_inicial
        self.v_min       = v_min
        self.v_max       = v_max
        self.sigma       = sigma

    def proximo(self) -> float:
        """Gera o próximo valor com variação gaussiana suave.

        Returns:
            Novo valor limitado ao intervalo [v_min, v_max], arredondado a 2 casas.
        """
        ruido             = random.gauss(0, self.sigma)
        self.valor_atual  = max(self.v_min, min(self.v_max, self.valor_atual + ruido))
        return round(self.valor_atual, 2)


# ---------------------------------------------------------------------------
# Comunicação com a API
# ---------------------------------------------------------------------------

def enviar_leitura(
    temperatura: float,
    umidade: float,
    pressao: float,
    localizacao: str = "Lab",
    timestamp: Optional[str] = None,
    tentativa: int = 1,
) -> bool:
    """Envia uma leitura para a API REST com retry e backoff exponencial.

    Args:
        temperatura: Temperatura em °C.
        umidade: Umidade relativa em %.
        pressao: Pressão atmosférica em hPa.
        localizacao: Nome do local de coleta.
        timestamp: Data/hora ISO 8601 (None = agora).
        tentativa: Número da tentativa atual (para backoff).

    Returns:
        True se enviado com sucesso, False após falha irrecuperável.
    """
    payload: dict = {
        "temperatura": temperatura,
        "umidade":     umidade,
        "pressao":     pressao,
        "localizacao": localizacao,
    }
    if timestamp:
        payload["timestamp"] = timestamp

    try:
        resposta = requests.post(API_URL, json=payload, timeout=5)
        if resposta.status_code == 201:
            dados = resposta.json()
            ts_exibir = timestamp or datetime.now().strftime("%Y-%m-%d %H:%M:%S")
            print(
                f"[{ts_exibir}] ✓ id={dados['id']:>5} | "
                f"Temp={temperatura:>5.2f}°C | "
                f"Umid={umidade:>5.2f}% | "
                f"Pres={pressao:>7.2f} hPa"
            )
            return True
        else:
            print(f"[AVISO] API retornou {resposta.status_code}: {resposta.text}")
    except requests.exceptions.ConnectionError:
        espera = min(BACKOFF_BASE ** tentativa, BACKOFF_MAX)
        print(f"[ERRO] API indisponível. Tentativa {tentativa}. Retentando em {espera}s...")
        time.sleep(espera)
        return enviar_leitura(
            temperatura, umidade, pressao, localizacao, timestamp, tentativa + 1
        )
    except requests.exceptions.Timeout:
        print("[ERRO] Timeout ao conectar à API.")

    return False


# ---------------------------------------------------------------------------
# Modo semente – dados históricos
# ---------------------------------------------------------------------------

def inserir_historico(
    gerador_temp: GeradorSuave,
    gerador_umid: GeradorSuave,
    gerador_pres: GeradorSuave,
    quantidade: int = 30,
) -> None:
    """Insere leituras históricas retroativas antes de iniciar o loop contínuo.

    Os timestamps são gerados de trás para frente, espaçados de 5 minutos.

    Args:
        gerador_temp: Gerador suave para temperatura.
        gerador_umid: Gerador suave para umidade.
        gerador_pres: Gerador suave para pressão.
        quantidade: Número de leituras históricas a inserir (padrão: 30).
    """
    print(f"\n[SEED] Inserindo {quantidade} leituras históricas...\n")
    agora = datetime.now()

    for i in range(quantidade, 0, -1):
        # Timestamp retroativo: cada leitura fica 5 min antes da anterior
        ts = (agora - timedelta(minutes=5 * i)).strftime("%Y-%m-%d %H:%M:%S")
        enviar_leitura(
            temperatura=gerador_temp.proximo(),
            umidade=gerador_umid.proximo(),
            pressao=gerador_pres.proximo(),
            timestamp=ts,
        )
        time.sleep(0.1)  # pequena pausa para não sobrecarregar a API

    print("\n[SEED] Histórico inserido. Iniciando loop contínuo...\n")


# ---------------------------------------------------------------------------
# Loop principal
# ---------------------------------------------------------------------------

def loop_continuo(
    gerador_temp: GeradorSuave,
    gerador_umid: GeradorSuave,
    gerador_pres: GeradorSuave,
) -> None:
    """Executa o loop de coleta contínua, enviando leituras a cada INTERVALO_SEG.

    Args:
        gerador_temp: Gerador suave para temperatura.
        gerador_umid: Gerador suave para umidade.
        gerador_pres: Gerador suave para pressão.
    """
    print(f"[SIM] Loop contínuo iniciado. Enviando a cada {INTERVALO_SEG}s. Ctrl+C para parar.\n")
    try:
        while True:
            enviar_leitura(
                temperatura=gerador_temp.proximo(),
                umidade=gerador_umid.proximo(),
                pressao=gerador_pres.proximo(),
            )
            time.sleep(INTERVALO_SEG)
    except KeyboardInterrupt:
        print("\n[SIM] Simulador encerrado pelo usuário.")


# ---------------------------------------------------------------------------
# Ponto de entrada
# ---------------------------------------------------------------------------

def main() -> None:
    """Ponto de entrada do simulador com suporte a argumento --seed."""
    parser = argparse.ArgumentParser(
        description="Simulador de sensores para a Estação Meteorológica IoT."
    )
    parser.add_argument(
        "--seed",
        action="store_true",
        help="Insere 30 leituras históricas retroativas antes de iniciar o loop.",
    )
    args = parser.parse_args()

    # Valores iniciais no centro do intervalo para variação suave
    gerador_temp = GeradorSuave(
        valor_inicial=27.5,
        v_min=TEMP_MIN,
        v_max=TEMP_MAX,
        sigma=TEMP_SIGMA,
    )
    gerador_umid = GeradorSuave(
        valor_inicial=60.0,
        v_min=UMID_MIN,
        v_max=UMID_MAX,
        sigma=UMID_SIGMA,
    )
    gerador_pres = GeradorSuave(
        valor_inicial=1013.0,
        v_min=PRES_MIN,
        v_max=PRES_MAX,
        sigma=PRES_SIGMA,
    )

    print("=" * 60)
    print("   Simulador de Estação Meteorológica IoT")
    print(f"   API alvo: {API_URL}")
    print("=" * 60)

    if args.seed:
        inserir_historico(gerador_temp, gerador_umid, gerador_pres, quantidade=30)

    loop_continuo(gerador_temp, gerador_umid, gerador_pres)


if __name__ == "__main__":
    main()
