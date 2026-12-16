# Qualitec v0.4 — Guia de publicação (GitHub + Supabase + Vercel)

> Os nomes de botões e menus abaixo podem variar um pouco, pois os painéis mudam. **Nada deste guia foi testado nos serviços reais.**
> Faça tudo primeiro num projeto de TESTE. Só depois repita (ou promova) para produção.

## 0. Antes de começar
- Contas gratuitas em github.com, supabase.com e vercel.com.
- Node 22+ e Git instalados na sua máquina. Abra o terminal dentro da pasta `Qualitec_v0_4`.
- Segredos (chaves, senhas) ficam SÓ no painel da Vercel e no seu `.env.local`. Nunca no GitHub, nunca em mensagens.

## 1. Supabase
1. **New project**: escolha nome, região próxima (ex.: São Paulo) e uma senha forte do banco (guarde-a).
2. **SQL Editor**: cole e execute, uma de cada vez e nesta ordem, os arquivos `supabase/migrations/0001_init.sql`, `0002_auth.sql`, `0003_storage.sql`, `0004_priority.sql` e `0005_payment.sql` (pagamento das OS; se o site já está no ar, rode só a 0005).
3. **Project Settings → API**: copie *Project URL*, a chave *anon* e a chave *service_role* (secreta).
4. **Project Settings → Database**: copie a *connection string* do **pooler, modo Transaction**, e baixe/copie o **certificado SSL** (vai em `DATABASE_CA`).
5. **Storage**: confirme que existe o bucket `os-files` e que está **privado**.

## 2. Teste na sua máquina
```
npm install
npm test                      # deve passar tudo (inclui PostgreSQL de verdade)
cp .env.example .env.local    # preencha com os valores do passo 1
```
Criar o SEU administrador (não existe senha padrão; escolha usuário e senha agora, pois o usuário não pode ser trocado depois pela tela).
Regras: usuário de 3 a 30 caracteres (letras minúsculas, números, ponto, hífen ou _), senha de 12+ caracteres, só sua.
Windows (PowerShell), com as variáveis do `.env.local` também definidas (`DATABASE_URL`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `DATABASE_CA`):
```
$env:ADMIN_INITIAL_USERNAME="seu.usuario"; $env:ADMIN_INITIAL_PASSWORD="sua-senha-longa-e-unica"
node scripts/create-admin.mjs
Remove-Item Env:ADMIN_INITIAL_PASSWORD
```
No primeiro login o sistema pede para trocar essa senha. Depois crie um 2º administrador de reserva.
Se `npm test` ou o script falhar, copie a mensagem de erro e me envie.

## 3. GitHub (repositório PRIVADO)
1. github.com → **New repository** → nome `qualitec` → **Private**. Não marque README.
2. No terminal:
```
git init
git add .
git commit -m "Qualitec v0.4"
git branch -M main
git remote add origin https://github.com/SEU_USUARIO/qualitec.git
git push -u origin main
```
3. Confira no GitHub que NÃO existe `.env` nem `.env.local` no repositório.

## 4. Vercel
1. **Add New → Project** → importe o repositório `qualitec`.
2. Framework Preset: **Other**. Não precisa de build command. A pasta `public/` é servida e `api/` vira as funções.
3. **Settings → General → Node.js Version: 22.x**.
4. **Settings → Environment Variables** (Production e Preview):

| Variável | De onde vem |
|---|---|
| `DATABASE_URL` | Supabase: connection string do pooler (Transaction) |
| `DATABASE_CA` | Certificado SSL do banco (cole o texto inteiro) |
| `SUPABASE_URL` | Project URL |
| `SUPABASE_ANON_KEY` | chave anon |
| `SUPABASE_SERVICE_ROLE_KEY` | chave service_role (SECRETA) |
| `CRON_SECRET` | gere com `openssl rand -hex 32` |
| `SUPABASE_BUCKET` | opcional (`os-files`) |

NÃO cadastre `DATABASE_SSL_INSECURE`. Depois de cadastrar, faça **Deploy** (ou *Redeploy*).
5. Plano: o aviso de horário a cada 5 minutos (`/api/cron`) exige o plano **Pro**. No gratuito o cron roda 1x/dia; se o deploy recusar o agendamento, edite `vercel.json` para `"0 8 * * *"`.

## 5. Domínio e HTTPS
- A Vercel já entrega `seu-projeto.vercel.app` com HTTPS automático.
- Domínio próprio: **Settings → Domains → Add**, e crie no site onde registrou o domínio o registro DNS que a Vercel indicar (CNAME/A). O HTTPS é emitido sozinho em minutos.

## 6. Testes finais (no endereço publicado)
Siga o roteiro de `SEGURANCA_E_TESTES.md` (seção "Roteiro de testes finais"). Atenção especial a:
envio de foto pelo celular, visualização da foto, bloqueio de funcionário (criar OS), troca obrigatória de senha, aviso do cron.
Se algo falhar, me envie: o que fez, o que esperava, o que aconteceu e a mensagem de erro (Vercel → *Logs*).

## 7. Colocar a equipe para usar
1. Só depois dos testes: entre como admin e crie as contas dos funcionários (senha provisória de 10+ caracteres; eles trocam no 1º acesso).
2. Dados da v0.3 (se houver dados reais): `node scripts/import-sqlite.mjs qualitec.db --dry-run` → conferir → rodar sem `--dry-run` → `node scripts/migrate-files.mjs <pasta uploads> --dry-run` → sem `--dry-run`. Contas importadas ficam sem login até o admin definir a senha de cada uma.

## 8. Rotina e segurança
- **Backup:** confirme no Supabase se seu plano inclui backups automáticos; se não, faça `pg_dump` periódico e guarde o arquivo fora do Supabase. Guarde também os ZIPs do projeto.
- Mantenha ao menos 2 administradores ativos e troque a senha do admin inicial.
- Se uma chave vazar: gere nova no Supabase, atualize na Vercel e faça *Redeploy*.
- **Voltar atrás:** Vercel → *Deployments* → escolha o anterior → *Promote to Production*.
