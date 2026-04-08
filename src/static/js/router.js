/**
 * router.js – Roteador hash-based para a SPA MeteoStation.
 *
 * Escuta eventos `hashchange` e resolve a rota atual contra os handlers
 * registrados, injetando o conteúdo no container informado.
 *
 * Uso:
 *   const router = new Router(document.getElementById('app-container'));
 *   router.addRoute('/',            dashboardHandler);
 *   router.addRoute('/historico',   historicoHandler);
 *   router.addRoute('/editar/:id',  editarHandler);
 *   router.init();
 */

export class Router {
    /**
     * @param {HTMLElement} container - Elemento onde as views são montadas.
     */
    constructor(container) {
        this.container = container;
        this.routes    = [];   // Array de { regex, keys, handler }
        this._cleanup  = null; // Função de limpeza da view atual
    }

    /**
     * Registra uma rota e seu handler.
     *
     * Padrão de rota:
     *   '/'              → rota exata
     *   '/editar/:id'    → parâmetro dinâmico capturado em params.id
     *
     * @param {string}   path    - Padrão de rota.
     * @param {Function} handler - async function(container, params, query) → cleanup|void
     * @returns {Router} this, para encadeamento.
     */
    addRoute(path, handler) {
        const keys     = [];
        const regexStr = path
            // Converte :param em grupo de captura nomeado
            .replace(/:([^/]+)/g, (_, key) => { keys.push(key); return '([^/]+)'; })
            // Escapa barras para regex
            .replace(/\//g, '\\/');

        const regex = new RegExp(`^${regexStr}$`);
        this.routes.push({ regex, keys, handler });
        return this;
    }

    /**
     * Inicializa o roteador: vincula o evento hashchange e resolve a rota inicial.
     */
    init() {
        window.addEventListener('hashchange', () => this._resolve());
        this._resolve();
    }

    /**
     * Navega programaticamente para um caminho de hash.
     *
     * @param {string} path - Ex.: '/historico' ou '/editar/5'
     */
    navigate(path) {
        window.location.hash = path;
    }

    // ------------------------------------------------------------------
    // Internals
    // ------------------------------------------------------------------

    /**
     * Resolve a rota atual a partir do hash da URL.
     * Chama o handler correspondente ou exibe uma tela 404.
     *
     * @private
     */
    async _resolve() {
        // Extrai pathname e query string do hash
        const raw                  = decodeURIComponent(window.location.hash.replace(/^#/, '') || '/');
        const [pathname, queryStr] = raw.split('?');

        // Faz parse da query string → objeto
        const query = {};
        if (queryStr) {
            queryStr.split('&').forEach(pair => {
                const [k, v] = pair.split('=');
                if (k) query[decodeURIComponent(k)] = decodeURIComponent(v || '');
            });
        }

        // Executa limpeza da view anterior (ex.: cancelar timers, destruir charts)
        if (typeof this._cleanup === 'function') {
            this._cleanup();
            this._cleanup = null;
        }

        // Atualiza link ativo no nav
        this._updateNav(pathname);

        // Estado de carregamento
        this._showLoading();

        // Tenta encontrar rota compatível
        for (const { regex, keys, handler } of this.routes) {
            const match = pathname.match(regex);
            if (!match) continue;

            // Mapeia grupos capturados para nomes de parâmetros
            const params = {};
            keys.forEach((key, i) => { params[key] = match[i + 1]; });

            // Chama handler e armazena cleanup retornado (se houver)
            this._cleanup = await handler(this.container, params, query) || null;
            return;
        }

        // Nenhuma rota encontrada → 404 inline
        this._show404();
    }

    /**
     * Atualiza o estado `.nav__link--active` nos links de navegação.
     *
     * @param {string} pathname - Pathname atual extraído do hash.
     * @private
     */
    _updateNav(pathname) {
        document.querySelectorAll('.nav__link[data-route]').forEach(link => {
            const route = link.dataset.route;
            const ativo = route === '/'
                ? pathname === '/'
                : pathname === route || pathname.startsWith(route + '/');

            link.classList.toggle('nav__link--active', ativo);
        });
    }

    /**
     * Exibe spinner de carregamento no container.
     * @private
     */
    _showLoading() {
        this.container.innerHTML = `
            <div class="loading-state">
                <span class="loading-spinner"></span>
                <p>Carregando...</p>
            </div>`;
    }

    /**
     * Exibe mensagem de página não encontrada.
     * @private
     */
    _show404() {
        this.container.innerHTML = `
            <div class="empty-state">
                <span class="empty-state__icon">🔍</span>
                <p>Página não encontrada.</p>
                <a href="#/" class="btn btn--primary">← Voltar ao Dashboard</a>
            </div>`;
    }
}
