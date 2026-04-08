/**
 * views/dashboard.js – View do Dashboard em tempo real.
 *
 * Renderiza:
 *  - Cards de estatísticas (temperatura, umidade, pressão, total)
 *  - Gráfico temporal via Chart.js (duas séries: temp + umidade)
 *  - Tabela das últimas 10 leituras
 *
 * Exporta a função `render(container)` para uso pelo router.js.
 * Retorna uma função de cleanup que cancela o auto-refresh e destrói o chart.
 */

/** Instância ativa do Chart.js (evita duplicação ao re-renderizar). */
let graficoPrincipal = null;

/** ID do intervalo de auto-atualização. */
let intervaloRefresh = null;

// ---------------------------------------------------------------------------
// Fetch helpers
// ---------------------------------------------------------------------------

/**
 * Busca estatísticas agregadas da API.
 * @returns {Promise<Object>} Estatísticas de temperatura, umidade e pressão.
 */
async function fetchEstatisticas() {
    const res = await fetch('/api/estatisticas');
    if (!res.ok) throw new Error(`HTTP ${res.status} ao buscar estatísticas`);
    return res.json();
}

/**
 * Busca leituras paginadas da API.
 * @param {number} [pagina=1] - Página desejada.
 * @returns {Promise<Object>} Objeto { leituras, total, ... }
 */
async function fetchLeituras(pagina = 1) {
    const res = await fetch(`/leituras?pagina=${pagina}`);
    if (!res.ok) throw new Error(`HTTP ${res.status} ao buscar leituras`);
    return res.json();
}

// ---------------------------------------------------------------------------
// Renderização HTML
// ---------------------------------------------------------------------------

/**
 * Gera o HTML dos cards de estatísticas.
 * @param {Object} s - Objeto de estatísticas retornado pela API.
 * @returns {string} HTML dos cards.
 */
function htmlCards(s) {
    const fmt = (v, dec = 1) => v != null ? Number(v).toFixed(dec) : '—';
    return `
    <section class="stats-grid" aria-label="Estatísticas gerais">

        <article class="stat-card stat-card--temp">
            <div class="stat-card__icon">🌡</div>
            <div class="stat-card__body">
                <span class="stat-card__label">Temperatura Média</span>
                <span class="stat-card__value" id="sv-temp">${fmt(s.temp_media)}°C</span>
                <span class="stat-card__range" id="sr-temp">
                    ↓ ${fmt(s.temp_min)}°C &nbsp;|&nbsp; ↑ ${fmt(s.temp_max)}°C
                </span>
            </div>
        </article>

        <article class="stat-card stat-card--umid">
            <div class="stat-card__icon">💧</div>
            <div class="stat-card__body">
                <span class="stat-card__label">Umidade Média</span>
                <span class="stat-card__value" id="sv-umid">${fmt(s.umid_media)}%</span>
                <span class="stat-card__range" id="sr-umid">
                    ↓ ${fmt(s.umid_min)}% &nbsp;|&nbsp; ↑ ${fmt(s.umid_max)}%
                </span>
            </div>
        </article>

        <article class="stat-card stat-card--pres">
            <div class="stat-card__icon">🔵</div>
            <div class="stat-card__body">
                <span class="stat-card__label">Pressão Média</span>
                <span class="stat-card__value" id="sv-pres">${fmt(s.pres_media)} hPa</span>
                <span class="stat-card__range" id="sr-pres">
                    ↓ ${fmt(s.pres_min)} &nbsp;|&nbsp; ↑ ${fmt(s.pres_max)} hPa
                </span>
            </div>
        </article>

        <article class="stat-card stat-card--total">
            <div class="stat-card__icon">📊</div>
            <div class="stat-card__body">
                <span class="stat-card__label">Total de Leituras</span>
                <span class="stat-card__value" id="sv-total">${s.total ?? 0}</span>
                <span class="stat-card__range" id="sr-ultima">
                    Última: ${s.ultima_leitura ?? '—'}
                </span>
            </div>
        </article>

    </section>`;
}

/**
 * Gera o HTML da tabela de últimas leituras.
 * @param {Array<Object>} leituras - Lista de leituras da API.
 * @returns {string} HTML da tabela.
 */
function htmlTabela(leituras) {
    if (!leituras.length) {
        return `
        <div class="empty-state">
            <span class="empty-state__icon">📡</span>
            <p>Nenhuma leitura ainda. Inicie o simulador.</p>
            <code class="empty-state__code">python simulator.py --seed</code>
        </div>`;
    }

    const linhas = leituras.map(l => `
        <tr class="data-table__row">
            <td class="mono">${l.id}</td>
            <td><span class="badge badge--temp">${Number(l.temperatura).toFixed(1)}°C</span></td>
            <td><span class="badge badge--umid">${Number(l.umidade).toFixed(1)}%</span></td>
            <td class="mono">${l.pressao != null ? Number(l.pressao).toFixed(1) + ' hPa' : '—'}</td>
            <td>${l.localizacao}</td>
            <td class="mono text--muted">${l.timestamp}</td>
        </tr>`).join('');

    return `
    <div class="table-wrapper">
        <table class="data-table" id="tabela-recentes">
            <thead>
                <tr>
                    <th>#</th><th>Temperatura</th><th>Umidade</th>
                    <th>Pressão</th><th>Local</th><th>Timestamp</th>
                </tr>
            </thead>
            <tbody>${linhas}</tbody>
        </table>
    </div>`;
}

// ---------------------------------------------------------------------------
// Gráfico
// ---------------------------------------------------------------------------

/**
 * Cria ou recria o gráfico Chart.js com as leituras fornecidas.
 * @param {Array<Object>} leituras - Leituras em ordem DESC (invertidas internamente).
 */
function renderizarGrafico(leituras) {
    const canvas = document.getElementById('grafico-principal');
    if (!canvas || typeof Chart === 'undefined') return;

    const dados      = [...leituras].reverse();
    const labels     = dados.map(l => l.timestamp.slice(11, 19));
    const temps      = dados.map(l => l.temperatura);
    const umids      = dados.map(l => l.umidade);

    if (graficoPrincipal) {
        graficoPrincipal.destroy();
        graficoPrincipal = null;
    }

    graficoPrincipal = new Chart(canvas, {
        type: 'line',
        data: {
            labels,
            datasets: [
                {
                    label: 'Temperatura (°C)',
                    data: temps,
                    borderColor: '#ff7b54',
                    backgroundColor: 'rgba(255,123,84,0.08)',
                    borderWidth: 2,
                    pointRadius: 3,
                    pointHoverRadius: 6,
                    pointBackgroundColor: '#ff7b54',
                    tension: 0.4,
                    fill: true,
                    yAxisID: 'yTemp',
                },
                {
                    label: 'Umidade (%)',
                    data: umids,
                    borderColor: '#38bdf8',
                    backgroundColor: 'rgba(56,189,248,0.08)',
                    borderWidth: 2,
                    pointRadius: 3,
                    pointHoverRadius: 6,
                    pointBackgroundColor: '#38bdf8',
                    tension: 0.4,
                    fill: true,
                    yAxisID: 'yUmid',
                },
            ],
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            interaction: { mode: 'index', intersect: false },
            plugins: {
                legend: { labels: { color: '#8b949e', font: { family: 'Inter', size: 12 }, boxWidth: 12 } },
                tooltip: {
                    backgroundColor: '#1f2937',
                    borderColor: '#30363d',
                    borderWidth: 1,
                    titleColor: '#e6edf3',
                    bodyColor: '#8b949e',
                    padding: 10,
                },
            },
            scales: {
                x: {
                    ticks: { color: '#6e7681', font: { size: 11 }, maxTicksLimit: 8 },
                    grid:  { color: 'rgba(255,255,255,0.04)' },
                },
                yTemp: {
                    position: 'left',
                    ticks: { color: '#ff7b54', font: { size: 11 } },
                    grid:  { color: 'rgba(255,255,255,0.06)' },
                    title: { display: true, text: '°C', color: '#ff7b54', font: { size: 11 } },
                },
                yUmid: {
                    position: 'right',
                    ticks: { color: '#38bdf8', font: { size: 11 } },
                    grid:  { drawOnChartArea: false },
                    title: { display: true, text: '%', color: '#38bdf8', font: { size: 11 } },
                },
            },
        },
    });
}

// ---------------------------------------------------------------------------
// Atualização parcial (sem re-renderizar o DOM inteiro)
// ---------------------------------------------------------------------------

/**
 * Atualiza apenas os textos dos cards de estatísticas sem tocar no DOM global.
 * @param {Object} s - Estatísticas atualizadas.
 */
function atualizarCards(s) {
    const fmt = (v, dec = 1) => v != null ? Number(v).toFixed(dec) : '—';
    const set = (id, txt) => { const el = document.getElementById(id); if (el) el.textContent = txt; };

    set('sv-temp',    `${fmt(s.temp_media)}°C`);
    set('sr-temp',    `↓ ${fmt(s.temp_min)}°C | ↑ ${fmt(s.temp_max)}°C`);
    set('sv-umid',    `${fmt(s.umid_media)}%`);
    set('sr-umid',    `↓ ${fmt(s.umid_min)}% | ↑ ${fmt(s.umid_max)}%`);
    set('sv-pres',    `${fmt(s.pres_media)} hPa`);
    set('sr-pres',    `↓ ${fmt(s.pres_min)} | ↑ ${fmt(s.pres_max)} hPa`);
    set('sv-total',   s.total ?? 0);
    set('sr-ultima',  `Última: ${s.ultima_leitura ?? '—'}`);
}

// ---------------------------------------------------------------------------
// Ponto de entrada da view
// ---------------------------------------------------------------------------

/**
 * Renderiza a view do Dashboard no container informado.
 *
 * @param {HTMLElement} container - Elemento onde a view é montada.
 * @returns {Function} Função de cleanup (cancela intervalo e destrói chart).
 */
export async function render(container) {
    // Cancela timers de visitas anteriores ao dashboard
    if (intervaloRefresh) {
        clearInterval(intervaloRefresh);
        intervaloRefresh = null;
    }

    try {
        const [stats, { leituras }] = await Promise.all([fetchEstatisticas(), fetchLeituras()]);

        container.innerHTML = `
            <section class="page-header">
                <h1 class="page-header__title">Dashboard em Tempo Real</h1>
                <p class="page-header__subtitle">
                    Atualizando automaticamente a cada 5 segundos
                    <span class="pulse-dot" aria-label="ao vivo"></span>
                </p>
            </section>

            ${htmlCards(stats)}

            <section class="chart-section card" aria-label="Gráfico de leituras">
                <div class="card__header">
                    <h2 class="card__title">Histórico das Últimas Leituras</h2>
                    <button class="btn btn--ghost btn--sm" id="btn-refresh" type="button">↺ Atualizar</button>
                </div>
                <div class="chart-wrapper">
                    <canvas id="grafico-principal"
                        role="img"
                        aria-label="Gráfico de temperatura e umidade ao longo do tempo">
                    </canvas>
                </div>
            </section>

            <section class="card" aria-label="Últimas leituras">
                <div class="card__header">
                    <h2 class="card__title">Últimas 10 Leituras</h2>
                    <a href="#/historico" class="btn btn--ghost btn--sm">Ver todas →</a>
                </div>
                ${htmlTabela(leituras)}
            </section>`;

        // Renderiza o gráfico após o DOM estar pronto
        renderizarGrafico(leituras);

        // Botão de refresh manual
        document.getElementById('btn-refresh')?.addEventListener('click', async () => {
            const [s, { leituras: l }] = await Promise.all([fetchEstatisticas(), fetchLeituras()]);
            atualizarCards(s);
            renderizarGrafico(l);
        });

        // Auto-refresh a cada 5 s (silent – não recarrega o DOM inteiro)
        intervaloRefresh = setInterval(async () => {
            try {
                const [s, { leituras: l }] = await Promise.all([fetchEstatisticas(), fetchLeituras()]);
                atualizarCards(s);
                renderizarGrafico(l);
            } catch {
                // Ignora erros silenciosos no refresh automático
            }
        }, 5000);

    } catch (err) {
        container.innerHTML = `
            <div class="alert alert--error">
                ✗ Erro ao carregar dashboard: ${err.message}
            </div>`;
    }

    // Retorna cleanup para o router chamar ao sair desta view
    return () => {
        if (intervaloRefresh) {
            clearInterval(intervaloRefresh);
            intervaloRefresh = null;
        }
        if (graficoPrincipal) {
            graficoPrincipal.destroy();
            graficoPrincipal = null;
        }
    };
}
