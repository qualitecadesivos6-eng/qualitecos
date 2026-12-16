# Qualitec — v0.5 (pronta para publicar em TESTE)

## v0.5 — pagamento e exclusão de OS (só administrador)
- **Painel do Admin: duas abas novas** — *Pagamento Pendente* e *Pagas*. Elas listam todas as OS, em qualquer situação de produção. Cada OS tem o botão *Marcar como pago* / *Desfazer pagamento* (na linha e nos detalhes).
- **Funcionários não veem pagamento:** o servidor remove `paid`, `paid_at` e `paid_by` das respostas para quem não é admin, e o pagamento não aparece em histórico nem em notificações (fica só no `audit_log`).
- **Excluir OS (só admin):** botão *Excluir OS* nos detalhes do painel e na janela *Gerenciar*, com confirmação. Apaga a OS, observações, histórico, compartilhamentos, notificações e os arquivos do Storage. A exclusão fica registrada no `audit_log`. Não dá para desfazer.
- **Aplicar:** rodar `supabase/migrations/0005_payment.sql` no SQL Editor (não altera dados; OS existentes ficam como *não pagas*). Testes novos em `tests/payment.pg.test.mjs`.

# (histórico) v0.4.0

Etapa v0.4, parte 1 de 3. **Ainda não é uma versão para uso:** a aplicação em produção continua sendo o v0.3 (pasta `legacy/`, intacta).

## O que há de novo
- `supabase/migrations/0001_init.sql`: esquema PostgreSQL completo (chaves estrangeiras, índices, restrições, RLS ligado e sem políticas públicas, tabela `audit_log`).
- `scripts/import-sqlite.mjs`: importa o `qualitec.db` do v0.3. Só lê o SQLite, recusa destino com dados, tem `--dry-run`, preserva os números das OS.
- `tests/`: 5 testes automatizados (`npm test`) rodando em PostgreSQL real (PGlite). Requer Node 22+.

## Como aplicar no Supabase (quando criar o projeto)
1. No painel do Supabase: SQL Editor → colar e executar `supabase/migrations/0001_init.sql`.
2. (Opcional, só se houver dados reais) `DATABASE_URL=... node scripts/import-sqlite.mjs qualitec.db --dry-run` e, se estiver certo, sem `--dry-run`.
3. Contas importadas exigem nova senha; as senhas do v0.3 NÃO são migradas.

## Ainda não existe (próximas partes da v0.4)
Backend nas funções do Vercel, autenticação (Supabase Auth), Storage com URLs assinadas, criação do admin pela variável `ADMIN_INITIAL_PASSWORD`, correções de segurança S1–S8.
Os arquivos de `uploads/` importados ficam com `uploaded=false` até existir o script de envio ao Storage.

## v0.4-alfa2 — backend (Vercel Functions + PostgreSQL)
- `api/index.mjs` (função Vercel) → `lib/router.mjs` (todas as rotas da v0.3 exceto arquivos e gestão de contas) → `lib/domain.mjs` (regras puras) · `lib/db.mjs` (pool PostgreSQL).
- Identificação do usuário é PROVISÓRIA (`lib/auth.mjs`, só com ALLOW_DEV_AUTH=1 fora de produção). O login real vem na alfa3; até lá a interface não consegue entrar.
- Testes: `npm run test:unit` (não precisa de banco) e `npm test` (inclui PostgreSQL via PGlite; precisa de `npm install`).

## v0.4-alfa3 — autenticação (Supabase Auth)
- Login por usuário e senha (o Supabase guarda como `usuario@qualitec.internal`). Sessão em cookies HttpOnly/Secure/SameSite=Strict; bloqueio de 15 min após 5 falhas; a conta é conferida no banco em cada requisição (desativar bloqueia na hora).
- Contas: criar, desativar/reativar, redefinir senha, permissão de compartilhar — só administrador, tudo registrado em `audit_log`. Não permite desativar a si mesmo nem o último admin. Senha mínima: 10 caracteres.
- Primeiro acesso: `node scripts/create-admin.mjs` (usa ADMIN_INITIAL_PASSWORD). Contas importadas da v0.3 ficam sem login até o admin definir uma senha para elas; todas trocam a senha no 1º acesso.
- Aplicar também `supabase/migrations/0002_auth.sql`. `public/index.html` = interface da v0.3 + tela de troca de senha (design inalterado).

## v0.4-beta — arquivos (Supabase Storage)
- Bucket privado `os-files` (migração `0003_storage.sql`, limite 15 MB, tipos permitidos). Envio: o navegador pede autorização (`/files/init`), envia direto ao Storage por link assinado (a Vercel limita o corpo a 4,5 MB) e confirma (`/files/:id/complete`, o servidor confere existência e tamanho). Visualização/baixa: `/api/files/:id` confere o acesso à OS e redireciona para um link assinado de 60 s. Remoção: administrador ou quem enviou.
- Migrar anexos da v0.3: `node scripts/migrate-files.mjs <pasta uploads> --dry-run` e depois sem `--dry-run`. Anexos ainda não migrados ficam ocultos na OS.
- Arquivos enviados mas nunca confirmados ficam como pendentes no banco (limpeza automática: RC).

## v0.4-RC — segurança
Ver `SEGURANCA_E_TESTES.md` (pendências tratadas, premissas a confirmar e roteiro de testes finais). Novas variáveis: DATABASE_CA, CRON_SECRET (e DATABASE_SSL_INSECURE só para testes).

## Publicação
Ver `GUIA_PUBLICACAO.md`. **Status:** código completo e testado só contra simulações; falta a rodada de testes nos serviços reais (roteiro em `SEGURANCA_E_TESTES.md`) e a lista S1–S8 do roadmap.
