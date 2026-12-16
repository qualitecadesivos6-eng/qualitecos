# Front-end Qualitec — Versão 3 + melhorias (tema, prioridade, indicadores, PDF)

Abas: Ordem de Serviço, Serviços do Dia e Painel do Administrador (somente administradores).
Tudo do front-end está em `public/` (HTML, CSS e JavaScript puros, sem build):
`index.html`, `css/app.css`, `js/main.js`, `js/api.js`, `js/ui.js`, `js/pages/os.js`, `js/pages/day.js`, `js/pages/admin.js`, `img/logo.png`.
O back-end (`api/`, `lib/`, `supabase/`, `scripts/`, `tests/`) não foi alterado.

Para rodar: abra esta pasta no VS Code, `npm install`, copie `.env.example` para `.env.local`, preencha e use `npx vercel dev`.

## Como VER o front-end agora (sem Supabase) — demonstração local
`legacy/server.py` é do sistema ANTIGO (v0.3) e mostra a tela antiga. Para ver o front-end novo:

    python preview/demo_server.py        (no Windows: py preview\demo_server.py)

Abra http://localhost:8000 — os logins e as senhas (sorteadas a cada início) aparecem no terminal: `admin` vê as 3 abas; `yarley.martins` é funcionário.
Os dados são de exemplo, ficam só na memória e somem ao fechar. O sistema real usa o back-end da Vercel/Supabase (ver GUIA_PUBLICACAO.md).

## Melhorias desta entrega (back-end + banco + front-end)
**Banco (OBRIGATÓRIO antes de publicar):** rodar `supabase/migrations/0004_priority.sql` no SQL Editor do Supabase.
Cria `service_orders.priority` (`urgente` | `media` | `baixa`, padrão `media` → as OS antigas viram "Média", nenhum outro dado é alterado) e os índices de prioridade e de `created_at`. Pode ser rodada mais de uma vez.

**Back-end alterado:** `lib/router.mjs`, `lib/domain.mjs`, `lib/auth.mjs`.
- `priority` em criar/editar/listar OS; só o administrador grava (as rotas de escrita já são `need()` de admin; sem `priority` no corpo, a atual é preservada).
- `can_view_value` agora é aplicado de verdade: sem a permissão o servidor devolve `value: null` em `GET /api/os` e `GET /api/os/:id`. Antes a coluna existia mas nenhuma rota a usava.
- `GET /api/indicators` (novo): somas e contagens feitas no PostgreSQL; mês = [dia 1, dia 1 do mês seguinte) no fuso America/Sao_Paulo, sobre `service_orders.created_at`; não multiplica pela quantidade. Admin: todas as OS; funcionário: só as OS que pode ver, e valores só com `can_view_value`.
- `PUT /api/users/:id` aceita `can_view_value` (com registro em `audit_log`); `GET /api/users` (admin) e `GET /api/me` o devolvem.

**Front-end:** tema claro/escuro (Configurações no menu do usuário; salvo no aparelho), sidebar sem ilustração/frase e recolhível, cartões de indicadores no Painel do Admin, prioridade em todas as telas e filtros, modal de OS reorganizado (prioridade e situação), botão **Baixar OS** (PDF montado no navegador com pdf-lib, arquivo local em `public/js/vendor/`).

**Testes novos:** `tests/priority.pg.test.mjs` (PostgreSQL/PGlite: migração, prioridade, can_view_value, indicadores e virada de mês) — precisa de `npm install`; `tests/domain.test.mjs` atualizado.

## Ajustes visuais (versão melhorias 2)
- **Configurações** agora fica no menu lateral (abaixo de um separador) e abre uma janela: *Aparência* (Fundo preto / Fundo branco, com miniatura) e *Barra lateral* (interruptor "Iniciar recolhida", salvo no aparelho). Saiu do menu do usuário.
- **Modo claro**: a barra lateral continua preta (com a logo escura); só a área de conteúdo, o cabeçalho e os cartões ficam claros.
- **Barra lateral**: botão redondo vermelho na borda para recolher/expandir (o botão de menu do cabeçalho continua funcionando). Ao recolher, a logo some e ficam só os ícones. Recolher pelo botão vale só para a sessão; "Iniciar recolhida" define como a tela abre.
- **Painel do Admin**: removido o cartão "Urgência e avisos". A prioridade das OS continua manual (Urgente/Média/Baixa); os valores de urgência por dias e a antecedência do aviso seguem com os padrões do sistema (rota `/api/settings` mantida no back-end, sem tela).
