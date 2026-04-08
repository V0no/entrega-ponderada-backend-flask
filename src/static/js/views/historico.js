/**
 * views/historico.js – View da página de histórico paginado.
 *
 * Renderiza a tabela completa de leituras com:
 *  - Paginação via links de hash (#/historico?pagina=N)
 *  - Deleção de linha via fetch DELETE (sem recarregar a página)
 *  - Animação de saída ao deletar
 *
 * Exporta `render(container, params, query)` para o router.js.
 */

// ---------------------------------------------------------------------------
// Constante de leituras por página (sincronizado com o backend)
// ---------------------------------------------------------------------------
const POR_PAGINA = 10;

// ---------------------------------------------------------------------------
// Fetch helpers
// ---------------------------------------------------------------------------

/**
 * Busca uma página de leituras da API.
 * @param {number} pagina - Número da página.
 * @returns {Promise<Object>} Objeto { leituras, total, pagina, total_paginas }
 */
async function fetchLeituras(pagina) {
    const res = await fetch(`/leituras?pagina=${pagina}`);
    if (!res.ok) throw new Error(`HTTP ${res.status} ao buscar leituras`);
    return res.json();
}

/**
 * Envia requisição DELETE para remover uma leitura.
 * @param {number|string} id - ID da leitura.
 * @returns {Promise<boolean>} true se removido com sucesso.
 */
async function deletarLeitura(id) {
    const res = await fetch(`/leituras/${id}`, { method: 'DELETE' });
    return res.status === 204;
}

// ---------------------------------------------------------------------------
// Geração de HTML
// ---------------------------------------------------------------------------

/**
 * Gera as linhas `<tr>` da tabela de leituras.
 * @param {Array<Object>} leituras - Lista de leituras.
 * @returns {string} HTML das linhas.
 */
function htmlLinhas(leituras) {
    return leituras.map(l => `
        <tr class="data-table__row" id="hist-row-${l.id}">
            <td class="mono">${l.id}</td>
            <td><span class="badge badge--temp">${Number(l.temperatura).toFixed(1)}°C</span></td>
            <td><span class="badge badge--umid">${Number(l.umidade).toFixed(1)}%</span></td>
            <td class="mono">${l.pressao != null ? Number(l.pressao).toFixed(1) + ' hPa' : '—'}</td>
            <td>${l.localizacao}</td>
            <td class="mono text--muted">${l.timestamp}</td>
            <td class="text--center">
                <div class="action-btns">
                    <a href="#/editar/${l.id}"
                       class="btn btn--ghost btn--xs"
                       aria-label="Editar leitura ${l.id}">✏</a>
                    <button class="btn btn--danger btn--xs btn-deletar"
                            data-id="${l.id}"
                            type="button"
                            aria-label="Deletar leitura ${l.id}">🗑</button>
                </div>
            </td>
        </tr>`).join('');
}

/**
 * Gera os botões/links de paginação.
 * @param {number} pagina       - Página atual.
 * @param {number} totalPaginas - Total de páginas.
 * @returns {string} HTML da paginação.
 */
function htmlPaginacao(pagina, totalPaginas) {
    const anterior = pagina > 1
        ? `<a href="#/historico?pagina=${pagina - 1}" class="pagination__btn" id="btn-anterior">← Anterior</a>`
        : `<span class="pagination__btn pagination__btn--disabled">← Anterior</span>`;

    const proximo = pagina < totalPaginas
        ? `<a href="#/historico?pagina=${pagina + 1}" class="pagination__btn" id="btn-proximo">Próximo →</a>`
        : `<span class="pagination__btn pagination__btn--disabled">Próximo →</span>`;

    // Janela de páginas: até 5 botões centrados na página atual
    const inicio = Math.max(1, pagina - 2);
    const fim    = Math.min(totalPaginas, pagina + 2);

    const paginas = [];
    for (let p = inicio; p <= fim; p++) {
        const ativo = p === pagina ? 'pagination__page--active' : '';
        paginas.push(
            `<a href="#/historico?pagina=${p}"
                class="pagination__page ${ativo}"
                id="pag-${p}">${p}</a>`
        );
    }

    return `
    <nav class="pagination" aria-label="Paginação do histórico">
        ${anterior}
        <div class="pagination__pages">${paginas.join('')}</div>
        ${proximo}
    </nav>`;
}

// ---------------------------------------------------------------------------
// Ponto de entrada da view
// ---------------------------------------------------------------------------

/**
 * Renderiza a view do Histórico no container.
 *
 * @param {HTMLElement} container - Elemento onde a view é montada.
 * @param {Object}      _params   - Parâmetros de rota (não utilizados nesta view).
 * @param {Object}      query     - Query string parseada (ex.: { pagina: '2' }).
 * @returns {null} Esta view não possui cleanup assíncrono.
 */
export async function render(container, _params = {}, query = {}) {
    const pagina = Math.max(1, parseInt(query.pagina) || 1);

    try {
        const { leituras, total, total_paginas } = await fetchLeituras(pagina);

        const conteudoTabela = leituras.length
            ? `
            <div class="table-wrapper">
                <table class="data-table" id="tabela-historico">
                    <thead>
                        <tr>
                            <th>#</th><th>Temperatura</th><th>Umidade</th>
                            <th>Pressão</th><th>Local</th><th>Timestamp</th>
                            <th class="text--center">Ações</th>
                        </tr>
                    </thead>
                    <tbody id="tbody-historico">
                        ${htmlLinhas(leituras)}
                    </tbody>
                </table>
            </div>
            ${htmlPaginacao(pagina, total_paginas)}`
            : `
            <div class="empty-state">
                <span class="empty-state__icon">📡</span>
                <p>Nenhuma leitura encontrada. Inicie o simulador.</p>
                <code class="empty-state__code">python simulator.py --seed</code>
            </div>`;

        container.innerHTML = `
            <section class="page-header">
                <h1 class="page-header__title">Histórico de Leituras</h1>
                <p class="page-header__subtitle">${total} leitura(s) registrada(s)</p>
            </section>

            <div class="card">
                <div class="card__header">
                    <span class="card__title">Página ${pagina} / ${total_paginas}</span>
                    <span class="text--muted" style="font-size:0.85rem">${total} registros totais</span>
                </div>
                ${conteudoTabela}
            </div>`;

        // Delegação de evento para botões de deletar
        const tbody = document.getElementById('tbody-historico');
        if (tbody) {
            tbody.addEventListener('click', async (event) => {
                const btn = event.target.closest('.btn-deletar');
                if (!btn) return;

                const id  = btn.dataset.id;
                const row = document.getElementById(`hist-row-${id}`);

                if (!confirm(`Remover leitura #${id}? Esta ação não pode ser desfeita.`)) return;

                btn.disabled    = true;
                btn.textContent = '⏳';

                const ok = await deletarLeitura(id);
                if (ok) {
                    row.classList.add('row-deleting');
                    row.addEventListener('animationend', () => row.remove(), { once: true });
                } else {
                    alert('Erro ao deletar a leitura. Tente novamente.');
                    btn.disabled    = false;
                    btn.textContent = '🗑';
                }
            });
        }

    } catch (err) {
        container.innerHTML = `
            <div class="alert alert--error">
                ✗ Erro ao carregar histórico: ${err.message}
            </div>`;
    }

    return null; // Sem cleanup necessário
}
