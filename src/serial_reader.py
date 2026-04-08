"""
Script leitor da porta Serial para integração do Hardware IoT com o Backend Flask.

Lê dados de forma contínua do Arduino/ESP conectado na porta COM7 a 115200 bps,
espera JSON no formato {"temperatura": 25.0, "umidade": 60.0, "pressao": 1013.2},
e realiza POST na API local.
"""

import sys
import time
import json
import serial
import requests

# Configurações
SERIAL_PORT = "COM7"
BAUD_RATE = 115200
API_URL = "http://localhost:5000/leituras"

def main():
    print(f"[*] Iniciando leitor serial na porta {SERIAL_PORT} a {BAUD_RATE} bps...")
    
    try:
        ser = serial.Serial(SERIAL_PORT, BAUD_RATE, timeout=2)
        print("[+] Conectado à porta serial com sucesso.")
    except serial.SerialException as e:
        print(f"[!] Erro ao conectar na porta {SERIAL_PORT}: {e}")
        print("    Verifique se a placa está conectada e se a porta não está em uso por outro programa (ex: Serial Monitor do Arduino IDE).")
        sys.exit(1)

    print("[*] Aguardando leitura de dados... Pressione Ctrl+C para sair.\n")
    
    # Aguarda o boot da placa caso ela resete na conexão serial
    time.sleep(2)

    try:
        while True:
            if ser.in_waiting > 0:
                line = ser.readline().decode('utf-8', errors='ignore').strip()
                
                if not line:
                    continue
                
                print(f"[SERIAL] Recebido: {line}")
                
                try:
                    payload = json.loads(line)
                    
                    # Faz o POST para o nosso servidor Flask
                    res = requests.post(API_URL, json=payload, timeout=5)
                    
                    if res.status_code == 201:
                        data = res.json()
                        print(f"  -> [POST] Sucesso! Banco de Dados atualizado (ID: {data.get('id')})")
                    else:
                        print(f"  -> [POST] Erro na API (Status {res.status_code}): {res.text}")
                        
                except json.JSONDecodeError:
                    print("  -> [AVISO] Linha ignorada (Não é um JSON válido)")
                except requests.exceptions.RequestException as e:
                    print(f"  -> [ERRO] Falha ao comunicar com a API: {e}")
                    
            else:
                time.sleep(0.1) # Pausa curta para não sobrecarregar CPU
                
    except KeyboardInterrupt:
        print("\n[*] Encerrando leitor serial...")
    finally:
        if 'ser' in locals() and ser.is_open:
            ser.close()
            print("[*] Porta serial desconectada.")

if __name__ == "__main__":
    main()
