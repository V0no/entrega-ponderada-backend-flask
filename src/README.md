# Estação Meteorológica - Backend com Flask

Sistema de **Estação Meteorológica IoT** robusto e escalável.  
Arquitetura: **Flask + SQLite** (backend) + **SPA em JS Puro** (frontend) + **Simulador/Serial Reader** (ingestão de dados).

---

## Decisões de Arquitetura

O projeto foi evoluído de uma estrutura de múltiplas páginas para uma **SPA (Single Page Application)**. As principais motivações foram:

- **Separação de Preocupações**: O Flask atua exclusivamente como uma API REST, enquanto o frontend é responsável por toda a lógica de visualização e roteamento.
- **Experiência do Usuário (UX)**: A navegação é instantânea e não requer recarregamento de página, utilizando roteamento baseado em *hash* (`#/dashboard`, `#/historico`).
- **Escalabilidade**: A interface é modularizada em arquivos de visualização (`views/`), facilitando a manutenção e adição de novas telas.
- **Consumo de API**: Toda a comunicação entre as camadas é feita via JSON, seguindo padrões modernos de desenvolvimento web.

---

## Estrutura de Arquivos

```
src/
├── app.py                  # Aplicação Flask (API REST)
├── database.py             # Módulo de acesso ao banco SQLite (CRUD)
├── schema.sql              # DDL da tabela de leituras
├── simulator.py            # Simulador de sensores IoT
├── serial_reader.py        # Leitor de Porta Serial para Hardware Real
├── static/
│   ├── css/style.css       # Estilos da aplicação
│   └── js/
│       ├── main.js         # Inicialização do frontend
│       ├── router.js       # Sistema de roteamento SPA
│       └── views/          # Componentes de visualização (SPA)
│           ├── dashboard.js
│           ├── editar.js
│           └── historico.js
├── templates/
│   └── index.html          # Template principal da SPA
└── README.md               # Este arquivo
```

---

## Requisitos

- Python **3.11+**
- pip

---

## Instalação

```bash
# 1. Clonar / acessar o projeto
cd src/

# 2. Criar e ativar ambiente virtual
python -m venv .venv

# Windows
.venv\Scripts\activate

# macOS / Linux
source .venv/bin/activate

# 3. Instalar dependências
pip install flask requests pyserial
```

> **Sem banco de dados externo** – o SQLite é criado automaticamente em `src/estacao.db` na primeira execução.

---

## Execução

### Terminal 1 – Backend Flask

```bash
cd src/
python app.py
```

O servidor inicia em `http://localhost:5000`.  
O banco de dados é inicializado automaticamente se não existir.

---

### Terminal 2 – Captura de Dados do Hardware (Arduino)

O projeto está pronto para integração com seu Arduino conectado! Para isso:

```bash
cd src/
python serial_reader.py
```

> **Atenção:** O script assume `COM7` com baud rate de `115200`. Se sua placa estiver em outra porta, edite a variável `SERIAL_PORT` dentro do arquivo `serial_reader.py`.

---

### Terminal 3 (Opcional) – Simulador de Sensores

Se o seu hardware não estiver conectado, você pode usar o simulador:

**Modo contínuo** (uma leitura a cada 5 segundos):

```bash
cd src/
python simulator.py
```

**Com dados históricos** (insere 30 leituras retroativas e depois inicia o loop):

```bash
python simulator.py --seed
```

> A flag `--seed` é ideal para popular o banco antes de explorar o dashboard e os gráficos.

---

## Rotas da Aplicação

### Navegação (SPA - Client-side Routing)

A aplicação utiliza rotas baseadas em Hash (`#`) gerenciadas pelo `router.js`.

| Rota | View | Descrição |
|------|------|-----------|
| `GET /#/dashboard` | `dashboard.js` | Dashboard com últimas 10 leituras, cards de estatísticas e gráfico temporal (padrão) |
| `GET /#/historico` | `historico.js` | Tabela paginada com botões de editar e deletar |
| `GET /#/editar/:id` | `editar.js` | Formulário para editar uma leitura específica |

### API REST – Leituras

| Método | Rota | Descrição | Resposta |
|--------|------|-----------|----------|
| `GET` | `/leituras` | Lista paginada | JSON |
| `GET` | `/leituras?pagina=2` | Busca página específica | JSON |
| `POST` | `/leituras` | Insere nova leitura | `201 {"id": N}` |
| `GET` | `/leituras/<id>` | Busca leitura por ID | JSON |
| `PUT` | `/leituras/<id>` | Atualiza campos enviados | JSON |
| `DELETE` | `/leituras/<id>` | Remove leitura | `204 No Content` |

### API REST – Estatísticas

| Método | Rota | Descrição |
|--------|------|-----------|
| `GET` | `/api/estatisticas` | Média, mín e máx de temp, umidade e pressão |

---

## Exemplos de Requisições

### Inserir leitura (POST)

```bash
curl -X POST http://localhost:5000/leituras \
     -H "Content-Type: application/json" \
     -d '{"temperatura": 28.5, "umidade": 65.0, "pressao": 1013.2, "localizacao": "Lab"}'
```

Resposta `201`:
```json
{"id": 1, "mensagem": "Leitura inserida com sucesso."}
```

---

### Buscar leitura (GET)

```bash
curl http://localhost:5000/leituras/1
```

Resposta `200`:
```json
{
  "id": 1,
  "temperatura": 28.5,
  "umidade": 65.0,
  "pressao": 1013.2,
  "localizacao": "Lab",
  "timestamp": "2025-01-01 10:00:00"
}
```

---

### Atualizar leitura (PUT)

```bash
curl -X PUT http://localhost:5000/leituras/1 \
     -H "Content-Type: application/json" \
     -d '{"temperatura": 29.1, "localizacao": "Externo"}'
```

---

### Deletar leitura (DELETE)

```bash
curl -X DELETE http://localhost:5000/leituras/1
# Retorna 204 No Content
```

---

### Estatísticas (GET)

```bash
curl http://localhost:5000/api/estatisticas
```

Resposta `200`:
```json
{
  "total": 30,
  "temp_media": 27.4,
  "temp_min": 20.1,
  "temp_max": 34.9,
  "umid_media": 60.2,
  "umid_min": 40.3,
  "umid_max": 79.8,
  "pres_media": 1012.5,
  "pres_min": 980.1,
  "pres_max": 1024.7,
  "ultima_leitura": "2025-01-01 10:30:00"
}
```

---

## Formato de Erros Padronizado

Todas as rotas da API retornam erros no formato:

```json
{
  "erro": true,
  "mensagem": "Descrição legível do erro."
}
```

Exemplos de códigos de status: `400` (validação), `404` (não encontrado), `405` (método inválido), `500` (interno).

---

## Banco de Dados

**Tabela `leituras`:**

| Coluna | Tipo | Restrição |
|--------|------|-----------|
| `id` | INTEGER | PK AUTOINCREMENT |
| `temperatura` | REAL | NOT NULL |
| `umidade` | REAL | NOT NULL |
| `pressao` | REAL | (opcional) |
| `localizacao` | TEXT | DEFAULT 'Lab' |
| `timestamp` | DATETIME | DEFAULT now (localtime) |

**PRAGMAs ativos:**
- `PRAGMA journal_mode=WAL` – melhor concorrência leitura/escrita
- `PRAGMA busy_timeout=5000` – aguarda 5 s em lock de banco

---

## Simulador – Detalhes Técnicos

O `simulator.py` usa a classe `GeradorSuave` que aplica ruído gaussiano (`random.gauss`) sobre o valor anterior, garantindo séries temporais plausíveis:

- **Temperatura**: 20–35 °C, σ = 0.4
- **Umidade**: 40–80 %, σ = 0.8  
- **Pressão**: 980–1025 hPa, σ = 0.5

Em caso de API indisponível, o simulador realiza **retry com backoff exponencial** (máx. 60 s).

---

## Boas Práticas Implementadas

Para garantir a robustez e a conformidade com os requisitos do projeto, foram adotadas as seguintes práticas:

- **Concorrência no SQLite**: Uso do `PRAGMA journal_mode=WAL` (Write-Ahead Logging) e `busy_timeout`, permitindo que o Flask e o leitor serial/simulador escrevam no banco simultaneamente sem travamentos.
- **Tratamento de Erros**: API com respostas padronizadas em JSON e códigos de status HTTP apropriados (`400`, `404`, `500`).
- **Validação de Dados**: Verificação rigorosa de tipos e campos obrigatórios no backend antes de qualquer inserção ou atualização no banco.
- **Segurança e Configuração**: Uso do modo `debug=True` restrito ao ambiente de desenvolvimento e modularização de funções de banco de dados para evitar acoplamento.

---

## Tecnologias

| Camada | Tecnologia |
|--------|-----------|
| Backend | Python 3.11+, Flask, SQLite |
| Frontend | HTML5, CSS3 (Vanilla), JavaScript (ES2022) |
| Gráficos | Chart.js 4.4 (CDN) |
| Tipografia | Inter + JetBrains Mono (Google Fonts) |
| ORM | Nenhum – SQLite nativo via `sqlite3` |
