/**
 * main.js – Entry point da SPA MeteoStation IoT.
 *
 * Importa o Router e as três views, registra as rotas e inicializa a aplicação.
 *
 * Rotas hash disponíveis:
 *   #/              → Dashboard (cards + gráfico + tabela)
 *   #/historico     → Histórico paginado com deleção
 *   #/historico?pagina=N → Página N do histórico
 *   #/editar/:id    → Formulário de edição da leitura :id
 */

import { Router }  from './router.js';
import { render as renderDashboard } from './views/dashboard.js';
import { render as renderHistorico } from './views/historico.js';
import { render as renderEditar    } from './views/editar.js';

// ---------------------------------------------------------------------------
// Bootstrap
// ---------------------------------------------------------------------------

document.addEventListener('DOMContentLoaded', () => {
    const container = document.getElementById('app-container');

    const router = new Router(container);

    // Rota raiz → Dashboard
    router.addRoute('/', renderDashboard);

    // Histórico paginado (query ?pagina=N passada pelo router)
    router.addRoute('/historico', renderHistorico);

    // Edição de leitura por ID (:id capturado como params.id)
    router.addRoute('/editar/:id', renderEditar);

    // Inicializa: vincula hashchange e resolve a rota atual
    router.init();
});
