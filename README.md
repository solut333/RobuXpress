## Loja de Robux (compliance)

Este projeto disponibiliza uma página informativa com atalhos para a compra **oficial** de Robux no `roblox.com`, respeitando políticas de privacidade e evitando coleta de dados sensíveis.

### Rodando localmente

1. Node 18+ instalado.
2. Instale dependências:
   - `npm install`
3. Ambiente (opcional):
   - Copie `.env.example` para `.env` e ajuste se necessário.
4. Desenvolver:
   - `npm run dev`
5. Produção:
   - `npm start`

### Publicação

- Qualquer host Node (Render, Railway, VPS, etc.).
- Lembre-se de definir `PORT` no ambiente do host se necessário.

### Conformidade e segurança

- Não vendemos Robux aqui. Links apontam para os canais oficiais:
  - `https://www.roblox.com/upgrades/robux`
  - `https://www.roblox.com/giftcards`
- Não colete senhas/cartões. Evite formulários de pagamento próprios.
- Mantenha aviso de não-afiliação ao Roblox.

### Estrutura

- `Backend.js`: servidor Express, Helmet, rate limit, estáticos.
- `public/`: `index.html`, `privacy.html`, `terms.html`, `cookies.html`, `robots.txt`, `sitemap.xml`.


