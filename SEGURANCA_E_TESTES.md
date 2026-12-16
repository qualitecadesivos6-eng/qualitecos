# Qualitec v0.4-RC — segurança e roteiro de testes

## Pendências de segurança tratadas (identificadas por mim — NÃO são a lista S1–S8, que ainda não recebi)
| # | Pendência | Situação |
|---|---|---|
| P1 | Conexão com o banco não validava certificado | Corrigido: valida por padrão (`DATABASE_CA`); inseguro só com opt-in |
| P2 | Lembretes de horário e atraso não existiam na Vercel | Feito: `/api/cron` (a cada 5 min, protegido por `CRON_SECRET`) |
| P3 | Envios abandonados ficavam no Storage/banco | Feito: limpeza diária na mesma rotina |
| P4 | Troca de senha sem limite de tentativas | Feito: 5 erros = bloqueio de 15 min |
| P5 | Sem cabeçalhos de segurança | Feito em `vercel.json` (HSTS, CSP, anti-iframe…). Limite: a CSP precisa de `unsafe-inline` porque a interface é um arquivo único |
| P6 | Textos sem limite de tamanho | Feito (descrição/local 200, observações 2000, mensagem 500) |
| P7 | Sessões abertas continuam válidas após redefinir senha | **NÃO resolvido**: depende do comportamento do Supabase que não pude verificar. Desativar conta bloqueia na hora; redefinir senha não derruba sessões (expiram em até 1 h, renovação até 14 dias) |
| P8 | Cron da Vercel no plano gratuito roda no máximo 1x/dia | Aviso: para avisos a cada 5 min é preciso plano Pro |

## Premissas sobre o Supabase a confirmar (não verificadas)
Formato do link assinado de upload/download e da consulta de tamanho; PUT direto do navegador (corpo bruto vs FormData, CORS); banimento de usuário; `/auth/v1/user` recusando token expirado; `/api/cron` não ser capturado pelo rewrite de `/api/(.*)`.

## Roteiro de testes finais (ambiente de teste, nunca direto em produção)
0. `npm install && npm test` (inclui PostgreSQL via PGlite) — todos devem passar.
1. Aplicar migrações 0001–0003; `create-admin.mjs`; (opcional) importar v0.3 e migrar anexos com `--dry-run` antes.
2. Login: correto, senha errada, usuário inexistente, 5 falhas (bloqueio), troca obrigatória de senha, logout, sessão após fechar o navegador.
3. Permissões: funcionário NÃO vê botão nem consegue `POST /api/os` (403); funcionário não abre OS sem acesso (404); não cria contas; só admin vê Painel.
4. OS: criar, editar (histórico e notificação), observar, compartilhar, remover acesso, agendar, conflito, status, concluir (aviso ao admin).
5. Arquivos: enviar foto e PDF; ver; baixar; remover (dono/admin vs outro); tipo proibido; arquivo > 15 MB; link assinado expira em ~60 s.
6. Persistência: reiniciar/redeploy e conferir que tudo continua; testar em celular e computador.
7. Cron: agendar OS para daqui a poucos minutos e conferir o aviso; chamar `/api/cron` sem segredo (401).
8. Desativar funcionário logado → perde acesso na próxima ação.


## Atualização (melhorias de prioridade, valores, indicadores e PDF)
- `can_view_value` passou a ser aplicado no servidor (antes não era usado por nenhuma rota). Testar com um funcionário sem a permissão: `GET /api/os`, `GET /api/os/:id`, `GET /api/indicators` e o PDF não podem conter valores.
- Prioridade: `POST/PUT /api/os` são só de administrador (403 para funcionário); conferir também pela API.
- P7 (sessões antigas após redefinir senha) continua NÃO resolvido: depende de comportamento do Supabase Auth que não pude verificar aqui.
- O PDF é gerado no navegador a partir das rotas já protegidas; as imagens vêm de links assinados de 60 s (`GET /api/files/:id`). Premissa a confirmar no Supabase real: o link assinado do Storage precisa aceitar leitura a partir da página (CORS), senão as imagens aparecem no PDF como "Imagem não pôde ser carregada".
