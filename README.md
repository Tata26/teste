# EstoqueFácil - MicroSaaS de Gerenciamento de Estoque

O **EstoqueFácil** é um MicroSaaS completo e intuitivo para controle e gestão de estoque de produtos, projetado especificamente para ajudar pequenos e médios empreendedores a abandonarem as planilhas manuais e os cadernos de anotações.

## 🎯 Principais Recursos

- **Landing Page Integrada**: Página de apresentação pública profissional, moderna, com apresentação de problemas/soluções, recursos chave, planos de preços (Gratuito vs Pro) e CTA direto para registro.
- **Autenticação Segura**: Fluxo completo de cadastro, login e logout com criptografia de senhas (bcryptjs) e gerenciamento de sessões de usuário.
- **Painel Geral (Dashboard)**:
  - Indicadores de total de produtos cadastrados, itens em estoque crítico, valor financeiro de custo investido no estoque e fluxo diário de transações.
  - Gráfico de colunas semanal interativo comparando entradas e saídas físicas.
  - Alertas automáticos de reposição de itens abaixo do estoque mínimo.
  - Histórico rápido dos últimos 5 lançamentos de inventário.
- **Gerenciador de Produtos**:
  - CRUD completo para novos produtos (Nome, Categoria, Preço Custo, Preço Venda, Estoque Atual e Mínimo).
  - Pesquisa instantânea por texto e filtro dinâmico por categoria sem recarregamento.
  - Atalho de movimentação rápida em cada linha do produto.
- **Entradas e Saídas**:
  - Lançamentos detalhados de compras (entradas) ou vendas/perdas/consumo (saídas).
  - Validação de segurança que bloqueia saídas sem estoque disponível (evita saldo negativo).
  - Log geral e cronológico das movimentações do negócio.
- **Relatórios Contábeis e de Giro**:
  - Resumo financeiro do patrimônio estocado (valor total de custo, valor total estimado de revenda e projeção de lucro potencial).
  - Exportação de dados do estoque para arquivo de planilha (CSV) compatível com Excel e Google Planilhas.
  - Identificador de itens de maior giro (Top 5 mais movimentados).
  - Identificador de itens com baixo giro (produtos inativos sem vendas nos últimos 30 dias).
- **Configurações do Negócio**:
  - Edição do perfil da empresa (nome, telefone, endereço, símbolo da moeda e limite de alerta de estoque mínimo padrão).
  - CRUD de categorias personalizadas de produtos.
  - Convite de colaboradores da equipe (criação de usuários com nível de acesso "funcionário" restrito).
  - Painel de limites de consumo da conta com base no modelo de monetização SaaS.

---

## 🛠️ Tecnologias Utilizadas

- **Servidor**: Node.js com Express
- **Banco de Dados**: SQLite gerenciado via `better-sqlite3` (persistência real em arquivo local `inventory.db`)
- **Autenticação**: Sessões Express com senhas encriptadas via `bcryptjs`
- **Renderização**: EJS (HTML dinâmico) com modularização por blocos parciais
- **Frontend / Estilos**: CSS Puro com variáveis HSL personalizadas, design moderno "glassmorphism", animações de transição e layout 100% responsivo para celulares e desktops.
- **Gráficos**: Integração com Chart.js via CDN

---

## 🚀 Como Executar o Projeto

Certifique-se de que possui o Node.js instalado (versão 18 ou superior recomendada).

1. Entre no diretório do projeto:
   ```bash
   cd "/home/charles/Área de trabalho/teste"
   ```

2. Como já instalamos os pacotes necessários, basta iniciar o servidor usando:
   ```bash
   npm start
   ```

3. Se preferir rodar em modo de desenvolvimento com recarregamento automático (nodemon), execute:
   ```bash
   npm run dev
   ```

4. Abra o navegador e acesse a aplicação em:
   **[http://localhost:3000](http://localhost:3000)**

---

## 🔒 Fluxo Multi-Tenant (Isolamento de Dados)

O EstoqueFácil foi planejado com arquitetura multi-tenant simples baseada em escopos:
- Cada negócio tem um proprietário (`admin`), cujo `id` define o `business_id`.
- Todos os produtos, movimentações, categorias e configurações pertencem àquele `business_id`.
- Funcionários cadastrados no painel herdam o mesmo `business_id`, permitindo que trabalhem em conjunto no mesmo estoque, porém com restrições operacionais para que não possam alterar configurações corporativas ou excluir categorias básicas.
