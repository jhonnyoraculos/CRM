# CRM JR Ferragens & Madeiras

Projeto fullstack com:
- Frontend: `crm-web` (Vite + React + TypeScript + Tailwind)
- API: `crm-api` (Node + Express + PostgreSQL)
- Deploy: Render (frontend + API + banco)

## 1. Execucao local

### API (`crm-api`)
```powershell
cd "c:\Users\jrferragens\OneDrive - JR Ferragens & Madeiras\01\PROTOTIPO CRM\crm-api"
copy .env.example .env
# editar DATABASE_URL e JWT_SECRET no .env
npm install
npm run dev
```

API local: `http://localhost:4000`

### Frontend (`crm-web`)
```powershell
cd "c:\Users\jrferragens\OneDrive - JR Ferragens & Madeiras\01\PROTOTIPO CRM\crm-web"
copy .env.example .env
npm install
npm run dev
```

Frontend local (padrao): `http://localhost:5173`

Importante: rode os comandos dentro da pasta correta (`crm-api` ou `crm-web`).  
Se rodar na raiz `PROTOTIPO CRM`, vai dar erro de `package.json` ausente.

## 2. Credenciais seed

- Admin: `admin@empresa.com` / `123456`
- Vendedor 1: `vendas@empresa.com` / `123456`
- Vendedor 2: `vendas2@empresa.com` / `123456`
- Vendedor 3: `vendas3@empresa.com` / `123456`

## 3. Deploy no Render (com banco no Render)

1. Suba este repositorio para GitHub.
2. No Render, escolha **Blueprint** e selecione o repo.
3. O Render vai ler `render.yaml` e criar:
   - `crm-api` (web service)
   - `crm-frontend` (static site)
   - `crm-db` (PostgreSQL)
4. Preencha variaveis:
   - `crm-api`:
     - `CORS_ORIGIN` = URL do frontend no Render
     - `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`
     - `NOTIFICATION_ADMIN_RECIPIENTS` = e-mails que recebem digest de gestao
     - opcional: `NOTIFICATION_AUTO_EVERY_MINUTES` (ex: `1440` para 1x ao dia)
   - `crm-frontend`:
     - `VITE_API_URL` = URL publica da API (`https://...onrender.com`)
5. Deploy.

## 4. Regra de negocio aplicada

- Vendedor nao cria/edita/exclui venda manualmente na UI.
- API tambem bloqueia mutacoes de venda para usuario nao admin.
- Metas mensais sao editaveis apenas por admin.
- Funil real de vendas com etapas customizaveis (admin), probabilidade e previsao de fechamento.
- Timeline 360 do cliente com vendas, agenda, propostas e observacoes.
- Modulo de propostas/orcamentos com itens, desconto, margem e status.
- Alertas por e-mail com carteira inativa, follow-up atrasado e pipeline parado.
