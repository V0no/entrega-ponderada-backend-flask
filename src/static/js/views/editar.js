/**
 * views/editar.js – View do formulário de edição de leitura.
 *
 * Busca a leitura pelo ID via GET /leituras/:id,
 * exibe formulário pré-preenchido e submete via fetch PUT.
 *
 * Exporta `render(container, params)` para o router.js.
 */

// ---------------------------------------------------------------------------
// Fetch helpers
// ---------------------------------------------------------------------------

/**
 * Busca uma leitura específica pela API.
 * @param {number|string} id - ID da leitura.
 * @returns {Promise<Object>} Dados da leitura.
 */
async function fetchLeitura(id) {
    const res = await fetch(`/leituras/${id}`);
    if (res.status === 404) throw new Error(`Leitura #${id} não encontrada.`);
    if (!res.ok) throw new Error(`HTTP ${res.status} ao buscar leitura`);
    return res.json();
}

/**
 * Envia a atualização via PUT para a API.
 * @param {number|string} id    - ID da leitura.
 * @param {Object}        dados - Campos a atualizar.
 * @returns {Promise<Object>} Leitura atualizada.
 */
async function putLeitura(id, dados) {
    const res = await fetch(`/leituras/${id}`, {
        method:  'PUT',
        headers: { 'Content-Type': 'application/json' },
        body:    JSON.stringify(dados),
    });
    const body = await res.json();
    if (!res.ok) throw new Error(body.mensagem || `HTTP ${res.status}`);
    return body;
}

// ---------------------------------------------------------------------------
// Geração de HTML
// ---------------------------------------------------------------------------

/**
 * Gera o HTML do formulário de edição pré-preenchido.
 * @param {Object} l - Dados da leitura.
 * @returns {string} HTML do formulário.
 */
function htmlFormulario(l) {
    const fmt = (v, dec = 2) => v != null ? Number(v).toFixed(dec) : '';

    return `
    <section class="page-header">
        <h1 class="page-header__title">
            Editar Leitura <span class="mono">#${l.id}</span>
        </h1>
        <p class="page-header__subtitle">
            Registrada em ${l.timestamp} &nbsp;|&nbsp; ${l.localizacao}
        </p>
    </section>

    <div class="card card--form">
        <div class="card__header">
            <span class="card__title">Dados do Sensor</span>
            <a href="#/historico" class="btn btn--ghost btn--sm">← Voltar</a>
        </div>

        <!-- Alerta de feedback (preenchido via JS) -->
        <div id="form-alerta" class="alert" role="alert" hidden></div>

        <form id="form-editar" class="form" novalidate>
            <input type="hidden" id="leitura-id" value="${l.id}">

            <div class="form__row">
                <!-- Temperatura -->
                <div class="form__group">
                    <label class="form__label" for="campo-temperatura">
                        🌡 Temperatura (°C)
                        <span class="form__required" aria-label="obrigatório">*</span>
                    </label>
                    <input class="form__input" type="number" id="campo-temperatura"
                           name="temperatura" step="0.01" min="-50" max="60"
                           value="${fmt(l.temperatura)}" required
                           aria-describedby="help-temperatura">
                    <span class="form__help" id="help-temperatura">Ex.: 27.50</span>
                </div>

                <!-- Umidade -->
                <div class="form__group">
                    <label class="form__label" for="campo-umidade">
                        💧 Umidade (%)
                        <span class="form__required" aria-label="obrigatório">*</span>
                    </label>
                    <input class="form__input" type="number" id="campo-umidade"
                           name="umidade" step="0.01" min="0" max="100"
                           value="${fmt(l.umidade)}" required
                           aria-describedby="help-umidade">
                    <span class="form__help" id="help-umidade">Ex.: 60.00</span>
                </div>
            </div>

            <div class="form__row">
                <!-- Pressão -->
                <div class="form__group">
                    <label class="form__label" for="campo-pressao">🔵 Pressão (hPa)</label>
                    <input class="form__input" type="number" id="campo-pressao"
                           name="pressao" step="0.01" min="800" max="1100"
                           value="${fmt(l.pressao)}"
                           aria-describedby="help-pressao">
                    <span class="form__help" id="help-pressao">Opcional. Ex.: 1013.25</span>
                </div>

                <!-- Localização -->
                <div class="form__group">
                    <label class="form__label" for="campo-localizacao">📍 Localização</label>
                    <input class="form__input" type="text" id="campo-localizacao"
                           name="localizacao" maxlength="100"
                           value="${l.localizacao}" placeholder="Lab"
                           aria-describedby="help-localizacao">
                    <span class="form__help" id="help-localizacao">Nome do local de coleta</span>
                </div>
            </div>

            <!-- Timestamp -->
            <div class="form__group form__group--full">
                <label class="form__label" for="campo-timestamp">🕒 Timestamp</label>
                <input class="form__input form__input--mono" type="text"
                       id="campo-timestamp" name="timestamp"
                       pattern="\\d{4}-\\d{2}-\\d{2} \\d{2}:\\d{2}:\\d{2}"
                       value="${l.timestamp}" placeholder="AAAA-MM-DD HH:MM:SS"
                       aria-describedby="help-timestamp">
                <span class="form__help" id="help-timestamp">Formato: AAAA-MM-DD HH:MM:SS</span>
            </div>

            <div class="form__actions">
                <a href="#/historico" class="btn btn--ghost" id="btn-cancelar">Cancelar</a>
                <button class="btn btn--primary" type="submit" id="btn-salvar">
                    <span class="btn__text">Salvar Alterações</span>
                    <span class="btn__spinner" hidden>⏳</span>
                </button>
            </div>
        </form>
    </div>`;
}

// ---------------------------------------------------------------------------
// Helpers de feedback
// ---------------------------------------------------------------------------

/**
 * Exibe alerta inline no formulário.
 * @param {'success'|'error'|'warning'} tipo - Classe do alerta.
 * @param {string} msg - Mensagem a exibir.
 */
function mostrarAlerta(tipo, msg) {
    const el = document.getElementById('form-alerta');
    if (!el) return;
    el.className  = `alert alert--${tipo}`;
    el.textContent = msg;
    el.hidden     = false;
    if (tipo === 'success') setTimeout(() => { el.hidden = true; }, 5000);
}

// ---------------------------------------------------------------------------
// Ponto de entrada da view
// ---------------------------------------------------------------------------

/**
 * Renderiza a view de edição no container.
 *
 * @param {HTMLElement} container - Elemento onde a view é montada.
 * @param {Object}      params    - Parâmetros de rota ({ id: '5' }).
 * @returns {null} Esta view não possui cleanup assíncrono.
 */
export async function render(container, params = {}) {
    const id = params.id;

    if (!id || isNaN(Number(id))) {
        container.innerHTML = `
            <div class="alert alert--error">ID de leitura inválido.</div>
            <a href="#/historico" class="btn btn--ghost" style="margin-top:1rem">← Voltar</a>`;
        return null;
    }

    try {
        const leitura = await fetchLeitura(id);
        container.innerHTML = htmlFormulario(leitura);

        // ---------------------------------------------------------------
        // Handler do formulário – submit via fetch PUT
        // ---------------------------------------------------------------
        const form     = document.getElementById('form-editar');
        const btnSalvar = document.getElementById('btn-salvar');
        const btnText  = btnSalvar.querySelector('.btn__text');
        const spinner  = btnSalvar.querySelector('.btn__spinner');

        form.addEventListener('submit', async (ev) => {
            ev.preventDefault();

            // Estado de carregamento
            btnSalvar.disabled = true;
            btnText.hidden     = true;
            spinner.hidden     = false;

            // Coleta apenas os campos presentes e não-vazios
            const dados = {};
            const temperatura = document.getElementById('campo-temperatura').value.trim();
            const umidade     = document.getElementById('campo-umidade').value.trim();
            const pressao     = document.getElementById('campo-pressao').value.trim();
            const localizacao = document.getElementById('campo-localizacao').value.trim();
            const timestamp   = document.getElementById('campo-timestamp').value.trim();

            if (temperatura) dados.temperatura = parseFloat(temperatura);
            if (umidade)     dados.umidade     = parseFloat(umidade);
            if (pressao)     dados.pressao     = parseFloat(pressao);
            if (localizacao) dados.localizacao = localizacao;
            if (timestamp)   dados.timestamp   = timestamp;

            try {
                await putLeitura(id, dados);
                mostrarAlerta('success', `✓ Leitura #${id} atualizada com sucesso!`);
            } catch (err) {
                mostrarAlerta('error', `✗ ${err.message}`);
            } finally {
                btnSalvar.disabled = false;
                btnText.hidden     = false;
                spinner.hidden     = true;
            }
        });

    } catch (err) {
        container.innerHTML = `
            <div class="alert alert--error">✗ ${err.message}</div>
            <a href="#/historico" class="btn btn--ghost" style="margin-top:1rem">← Voltar</a>`;
    }

    return null;
}
