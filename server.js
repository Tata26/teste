const express = require('express');
const session = require('express-session');
const bcrypt = require('bcryptjs');
const path = require('path');
const db = require('./database');

const app = express();
const PORT = process.env.PORT || 3000;

// Configurações do Express
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

app.use(express.urlencoded({ extended: true }));
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// Configuração de Sessão
app.use(session({
  secret: 'estoquefacil-super-secret-session-key',
  resave: false,
  saveUninitialized: false,
  cookie: { 
    maxAge: 24 * 60 * 60 * 1000 // 24 horas
  }
}));

// Middleware Global de Contexto do Usuário
app.use((req, res, next) => {
  res.locals.user = req.session.user || null;
  res.locals.businessName = req.session.businessName || '';
  res.locals.currency = req.session.currency || 'R$';
  next();
});

// Middleware de Proteção de Rotas (Somente Logados)
const requireAuth = (req, res, next) => {
  if (!req.session.userId) {
    return res.redirect('/login?error=Por favor, faça login para acessar o sistema.');
  }
  next();
};

// Middleware para Restringir Funcionários (Apenas Admin)
const requireAdmin = (req, res, next) => {
  if (req.session.user && req.session.user.role !== 'admin') {
    return res.redirect('/dashboard?error=Acesso negado. Apenas administradores podem fazer isso.');
  }
  next();
};

/* ==========================================================================
   ROTAS PÚBLICAS & AUTENTICAÇÃO
   ========================================================================== */

// 1. Landing Page
app.get('/', (req, res) => {
  res.render('landing', { 
    title: 'Gerenciador de Estoque Inteligente para MicroSaaS',
    user: req.session.user || null 
  });
});

// 2. Tela de Login
app.get('/login', (req, res) => {
  if (req.session.userId) return res.redirect('/dashboard');
  res.render('login', { 
    title: 'Entrar no Sistema',
    error: req.query.error || null,
    success: req.query.success || null
  });
});

// 3. Processar Login
app.post('/auth/login', (req, res) => {
  const { email, password } = req.body;
  
  if (!email || !password) {
    return res.render('login', { title: 'Entrar', error: 'Preencha todos os campos.', success: null });
  }

  try {
    const user = db.prepare('SELECT * FROM users WHERE email = ?').get(email);
    if (!user || !bcrypt.compareSync(password, user.password_hash)) {
      return res.render('login', { title: 'Entrar', error: 'E-mail ou senha incorretos.', success: null });
    }

    // Busca configurações do negócio
    const businessSettings = db.prepare('SELECT * FROM business_settings WHERE business_id = ?').get(user.business_id);

    // Salva na sessão
    req.session.userId = user.id;
    req.session.user = {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      business_id: user.business_id
    };
    req.session.businessName = businessSettings ? businessSettings.name : 'Meu Negócio';
    req.session.currency = businessSettings ? businessSettings.currency : 'R$';

    res.redirect('/dashboard');
  } catch (err) {
    console.error('Erro de login:', err);
    res.render('login', { title: 'Entrar', error: 'Ocorreu um erro interno no servidor.', success: null });
  }
});

// 4. Tela de Cadastro
app.get('/register', (req, res) => {
  if (req.session.userId) return res.redirect('/dashboard');
  res.render('register', { 
    title: 'Criar Conta Comercial',
    plan: req.query.plan || 'free',
    error: null
  });
});

// 5. Processar Cadastro
app.post('/auth/register', (req, res) => {
  const { name, businessName, email, password, plan } = req.body;
  const selectedPlan = plan || 'free';

  if (!name || !businessName || !email || !password) {
    return res.render('register', { title: 'Cadastro', plan: selectedPlan, error: 'Todos os campos são obrigatórios.' });
  }

  try {
    // Verifica se usuário já existe
    const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
    if (existing) {
      return res.render('register', { title: 'Cadastro', plan: selectedPlan, error: 'Este e-mail já está sendo utilizado.' });
    }

    // Cria transação para garantir consistência
    const signupTransaction = db.transaction(() => {
      const hash = bcrypt.hashSync(password, 10);
      
      // 1. Cria usuário (admin)
      const userResult = db.prepare(
        'INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, ?)'
      ).run(name, email, hash, 'admin');
      
      const adminId = userResult.lastInsertRowid;

      // 2. Atualiza business_id do próprio admin (ele aponta para si mesmo)
      db.prepare('UPDATE users SET business_id = ? WHERE id = ?').run(adminId, adminId);

      // 3. Cria configurações do negócio
      db.prepare(
        'INSERT INTO business_settings (business_id, name, currency, low_stock_threshold, plan) VALUES (?, ?, ?, ?, ?)'
      ).run(adminId, businessName, 'R$', 5, selectedPlan);

      // 4. Cria categorias de exemplo para ajudar na experiência do usuário
      const cat1 = db.prepare('INSERT INTO categories (name, business_id) VALUES (?, ?)').run('Alimentos', adminId).lastInsertRowid;
      const cat2 = db.prepare('INSERT INTO categories (name, business_id) VALUES (?, ?)').run('Bebidas', adminId).lastInsertRowid;
      db.prepare('INSERT INTO categories (name, business_id) VALUES (?, ?)').run('Diversos', adminId);

      // 5. Cadastra um produto modelo para visualização imediata do Dashboard
      const prodResult = db.prepare(`
        INSERT INTO products (name, category_id, cost_price, sale_price, stock_qty, min_stock, business_id) 
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `).run('Kit Exemplo Copos Ecológicos', cat1, 10.00, 24.90, 15, 5, adminId);

      const prodId = prodResult.lastInsertRowid;

      // 6. Cadastra uma movimentação inicial para o produto modelo
      const todayStr = new Date().toISOString().slice(0, 10);
      db.prepare(`
        INSERT INTO movements (product_id, type, quantity, date, observation, business_id) 
        VALUES (?, ?, ?, ?, ?, ?)
      `).run(prodId, 'entry', 15, todayStr, 'Estoque Inicial de Boas-Vindas', adminId);

      return adminId;
    });

    // Executa transação de cadastro
    const newAdminId = signupTransaction();

    // Loga automaticamente o usuário recém-criado
    req.session.userId = newAdminId;
    req.session.user = {
      id: newAdminId,
      name,
      email,
      role: 'admin',
      business_id: newAdminId
    };
    req.session.businessName = businessName;
    req.session.currency = 'R$';

    res.redirect('/dashboard');

  } catch (err) {
    console.error('Erro ao registrar:', err);
    res.render('register', { title: 'Cadastro', plan: selectedPlan, error: 'Falha ao registrar sua empresa. Tente outro e-mail.' });
  }
});

// 6. Encerra Sessão (Logout)
app.get('/logout', (req, res) => {
  req.session.destroy(() => {
    res.redirect('/login?success=Sessão encerrada com sucesso.');
  });
});


/* ==========================================================================
   PAINEL DO DASHBOARD (ROTAS PROTEGIDAS)
   ========================================================================== */

// 1. Dashboard Principal
app.get('/dashboard', requireAuth, (req, res) => {
  const businessId = req.session.user.business_id;

  try {
    // Total de produtos cadastrados
    const totalProducts = db.prepare('SELECT COUNT(id) as count FROM products WHERE business_id = ?').get(businessId).count || 0;

    // Itens com estoque baixo
    const lowStockProducts = db.prepare('SELECT * FROM products WHERE business_id = ? AND stock_qty <= min_stock').all(businessId);
    const lowStockCount = lowStockProducts.length;

    // Avaliação financeira do estoque
    const totalStockValue = db.prepare('SELECT SUM(stock_qty * cost_price) as val FROM products WHERE business_id = ?').get(businessId).val || 0;

    // Movimentações no dia de hoje
    const todayStr = new Date().toISOString().slice(0, 10);
    const movementsCountToday = db.prepare('SELECT COUNT(id) as count FROM movements WHERE business_id = ? AND date = ?').get(businessId, todayStr).count || 0;

    // Histórico das últimas 5 movimentações
    const recentMovements = db.prepare(`
      SELECT m.*, p.name as product_name 
      FROM movements m 
      JOIN products p ON m.product_id = p.id 
      WHERE m.business_id = ? 
      ORDER BY m.id DESC LIMIT 5
    `).all(businessId);

    // Dados do gráfico (últimos 7 dias de entradas vs saídas)
    const chartLabels = [];
    const entriesData = [];
    const exitsData = [];

    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const dateStr = d.toISOString().slice(0, 10);
      const label = d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
      chartLabels.push(label);

      const entrySum = db.prepare(`
        SELECT SUM(quantity) as qty FROM movements 
        WHERE business_id = ? AND type = 'entry' AND date = ?
      `).get(businessId, dateStr).qty || 0;

      const exitSum = db.prepare(`
        SELECT SUM(quantity) as qty FROM movements 
        WHERE business_id = ? AND type = 'exit' AND date = ?
      `).get(businessId, dateStr).qty || 0;

      entriesData.push(entrySum);
      exitsData.push(exitSum);
    }

    const chartData = {
      labels: chartLabels,
      entries: entriesData,
      exits: exitsData
    };

    res.render('dashboard', {
      title: 'Painel Geral',
      activePage: 'dashboard',
      pageTitle: 'Painel Geral de Estoque',
      stats: {
        totalProducts,
        lowStockCount,
        totalStockValue,
        movementsCountToday
      },
      lowStockProducts,
      recentMovements,
      chartData
    });

  } catch (err) {
    console.error('Erro ao renderizar dashboard:', err);
    res.status(500).send('Erro interno do servidor ao carregar o dashboard.');
  }
});

// 2. Gerenciamento de Produtos
app.get('/products', requireAuth, (req, res) => {
  const businessId = req.session.user.business_id;

  try {
    const products = db.prepare(`
      SELECT p.*, c.name as category_name 
      FROM products p 
      LEFT JOIN categories c ON p.category_id = c.id 
      WHERE p.business_id = ? 
      ORDER BY p.name ASC
    `).all(businessId);

    const categories = db.prepare('SELECT * FROM categories WHERE business_id = ? ORDER BY name ASC').all(businessId);

    res.render('products', {
      title: 'Gerenciar Produtos',
      activePage: 'products',
      pageTitle: 'Gerenciamento de Produtos',
      products,
      categories,
      success: req.query.success || null,
      error: req.query.error || null
    });
  } catch (err) {
    console.error(err);
    res.status(500).send('Erro ao buscar produtos.');
  }
});

// Cadastrar Produto (com validação de limites SaaS do plano Free)
app.post('/products', requireAuth, (req, res) => {
  const businessId = req.session.user.business_id;
  const { name, category_id, cost_price, sale_price, stock_qty, min_stock } = req.body;

  try {
    // 1. Busca plano e limite
    const settings = db.prepare('SELECT plan FROM business_settings WHERE business_id = ?').get(businessId);
    const totalProds = db.prepare('SELECT COUNT(id) as count FROM products WHERE business_id = ?').get(businessId).count || 0;

    if ((!settings || settings.plan === 'free') && totalProds >= 20) {
      return res.redirect('/products?error=Limite de 20 produtos excedido no Plano Gratuito. Faça upgrade nas Configurações!');
    }

    db.transaction(() => {
      // 2. Insere produto
      const insertResult = db.prepare(`
        INSERT INTO products (name, category_id, cost_price, sale_price, stock_qty, min_stock, business_id) 
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `).run(
        name, 
        category_id === '' ? null : category_id, 
        parseFloat(cost_price) || 0, 
        parseFloat(sale_price) || 0, 
        parseInt(stock_qty) || 0, 
        parseInt(min_stock) || 5, 
        businessId
      );

      const prodId = insertResult.lastInsertRowid;

      // 3. Se inseriu estoque inicial, cria movimento correspondente
      const qtyInit = parseInt(stock_qty) || 0;
      if (qtyInit > 0) {
        const todayStr = new Date().toISOString().slice(0, 10);
        db.prepare(`
          INSERT INTO movements (product_id, type, quantity, date, observation, business_id) 
          VALUES (?, ?, ?, ?, ?, ?)
        `).run(prodId, 'entry', qtyInit, todayStr, 'Saldo Inicial de Estoque', businessId);
      }
    })();

    res.redirect('/products?success=Produto cadastrado com sucesso.');

  } catch (err) {
    console.error(err);
    res.redirect('/products?error=Erro ao salvar o produto no banco.');
  }
});

// Editar Produto
app.post('/products/edit/:id', requireAuth, (req, res) => {
  const businessId = req.session.user.business_id;
  const productId = req.params.id;
  const { name, category_id, cost_price, sale_price, stock_qty, min_stock } = req.body;

  try {
    db.prepare(`
      UPDATE products 
      SET name = ?, category_id = ?, cost_price = ?, sale_price = ?, stock_qty = ?, min_stock = ? 
      WHERE id = ? AND business_id = ?
    `).run(
      name, 
      category_id === '' ? null : category_id, 
      parseFloat(cost_price) || 0, 
      parseFloat(sale_price) || 0, 
      parseInt(stock_qty) || 0, 
      parseInt(min_stock) || 5, 
      productId, 
      businessId
    );

    res.redirect('/products?success=Produto atualizado com sucesso.');
  } catch (err) {
    console.error(err);
    res.redirect('/products?error=Erro ao atualizar produto.');
  }
});

// Excluir Produto
app.post('/products/delete/:id', requireAuth, (req, res) => {
  const businessId = req.session.user.business_id;
  const productId = req.params.id;

  try {
    db.prepare('DELETE FROM products WHERE id = ? AND business_id = ?').run(productId, businessId);
    res.redirect('/products?success=Produto removido com sucesso.');
  } catch (err) {
    console.error(err);
    res.redirect('/products?error=Erro ao excluir produto.');
  }
});


// 3. Movimentações (Entrada / Saída)
app.get('/movements', requireAuth, (req, res) => {
  const businessId = req.session.user.business_id;

  try {
    const products = db.prepare('SELECT * FROM products WHERE business_id = ? ORDER BY name ASC').all(businessId);
    
    const movements = db.prepare(`
      SELECT m.*, p.name as product_name 
      FROM movements m 
      JOIN products p ON m.product_id = p.id 
      WHERE m.business_id = ? 
      ORDER BY m.id DESC
    `).all(businessId);

    res.render('movements', {
      title: 'Entradas & Saídas',
      activePage: 'movements',
      pageTitle: 'Movimentações de Estoque',
      products,
      movements,
      success: req.query.success || null,
      error: req.query.error || null
    });
  } catch (err) {
    console.error(err);
    res.status(500).send('Erro ao carregar movimentações.');
  }
});

// Registrar Movimentação
app.post('/movements', requireAuth, (req, res) => {
  const businessId = req.session.user.business_id;
  const { product_id, type, quantity, date, observation, redirect } = req.body;
  const redirectPath = redirect || '/movements';

  if (!product_id || !type || !quantity || !date) {
    return res.redirect(`${redirectPath}?error=Campos obrigatórios ausentes.`);
  }

  const qty = parseInt(quantity);
  if (qty <= 0) {
    return res.redirect(`${redirectPath}?error=A quantidade precisa ser maior que zero.`);
  }

  try {
    // 1. Verifica se produto pertence ao negócio e busca estoque atual
    const product = db.prepare('SELECT stock_qty, name FROM products WHERE id = ? AND business_id = ?').get(product_id, businessId);
    if (!product) {
      return res.redirect(`${redirectPath}?error=Produto não encontrado.`);
    }

    // 2. Se for saída, valida limite de estoque
    if (type === 'exit' && product.stock_qty < qty) {
      return res.redirect(`${redirectPath}?error=Saldo insuficiente do produto "${product.name}" para realizar essa saída (Disponível: ${product.stock_qty} unid).`);
    }

    // 3. Atualiza o estoque e registra o log em uma transação segura
    db.transaction(() => {
      const newQty = type === 'entry' ? product.stock_qty + qty : product.stock_qty - qty;
      
      // Atualiza produto
      db.prepare('UPDATE products SET stock_qty = ? WHERE id = ? AND business_id = ?').run(newQty, product_id, businessId);
      
      // Registra log
      db.prepare(`
        INSERT INTO movements (product_id, type, quantity, date, observation, business_id) 
        VALUES (?, ?, ?, ?, ?, ?)
      `).run(product_id, type, qty, date, observation, businessId);
    })();

    res.redirect(`${redirectPath}?success=Movimentação de ${type === 'entry' ? 'entrada' : 'saída'} lançada com sucesso.`);

  } catch (err) {
    console.error(err);
    res.redirect(`${redirectPath}?error=Ocorreu um erro ao processar a movimentação.`);
  }
});


// 4. Relatórios
app.get('/reports', requireAuth, (req, res) => {
  const businessId = req.session.user.business_id;

  try {
    // Estatísticas financeiras resumidas
    const products = db.prepare(`
      SELECT p.*, c.name as category_name 
      FROM products p 
      LEFT JOIN categories c ON p.category_id = c.id 
      WHERE p.business_id = ? 
      ORDER BY p.name ASC
    `).all(businessId);

    let totalItems = 0;
    let totalCost = 0;
    let totalSales = 0;

    products.forEach(p => {
      totalItems += p.stock_qty;
      totalCost += (p.stock_qty * p.cost_price);
      totalSales += (p.stock_qty * p.sale_price);
    });

    const financialStats = { totalItems, totalCost, totalSales };

    // Top 5 mais movimentados (Entradas + Saídas somadas)
    const topMoved = db.prepare(`
      SELECT p.name as product_name, COUNT(m.id) as total_movements, SUM(m.quantity) as total_qty 
      FROM movements m 
      JOIN products p ON m.product_id = p.id 
      WHERE m.business_id = ? 
      GROUP BY m.product_id 
      ORDER BY total_qty DESC LIMIT 5
    `).all(businessId);

    // Baixo giro (produtos que NÃO possuem nenhuma movimentação nos últimos 30 dias)
    const lowTurnover = db.prepare(`
      SELECT id, name, stock_qty 
      FROM products 
      WHERE business_id = ? 
      AND id NOT IN (
        SELECT DISTINCT product_id 
        FROM movements 
        WHERE business_id = ? 
        AND date >= date('now', '-30 days')
      ) 
      ORDER BY stock_qty DESC LIMIT 5
    `).all(businessId, businessId);

    res.render('reports', {
      title: 'Relatórios do Sistema',
      activePage: 'reports',
      pageTitle: 'Relatórios Financeiros e Operacionais',
      financialStats,
      products,
      topMoved,
      lowTurnover
    });

  } catch (err) {
    console.error(err);
    res.status(500).send('Erro ao gerar relatórios.');
  }
});


// 5. Configurações (Perfil + Categorias + Equipe + Limites)
app.get('/settings', requireAuth, (req, res) => {
  const businessId = req.session.user.business_id;

  try {
    const settings = db.prepare('SELECT * FROM business_settings WHERE business_id = ?').get(businessId);
    const categories = db.prepare('SELECT * FROM categories WHERE business_id = ? ORDER BY name ASC').all(businessId);
    
    // Lista colaboradores da empresa (exclui o admin logado para fins estéticos)
    const employees = db.prepare('SELECT name, email, role FROM users WHERE business_id = ? ORDER BY role ASC, name ASC').all(businessId);
    
    const productsCount = db.prepare('SELECT COUNT(id) as count FROM products WHERE business_id = ?').get(businessId).count || 0;

    res.render('settings', {
      title: 'Configurações',
      activePage: 'settings',
      pageTitle: 'Configurações do Negócio',
      settings,
      categories,
      employees,
      productsCount,
      success: req.query.success || null,
      error: req.query.error || null
    });
  } catch (err) {
    console.error(err);
    res.status(500).send('Erro ao abrir configurações.');
  }
});

// Post Configurações do Negócio
app.post('/settings/business', requireAuth, requireAdmin, (req, res) => {
  const businessId = req.session.user.business_id;
  const { name, phone, address, currency, low_stock_threshold } = req.body;

  try {
    db.prepare(`
      UPDATE business_settings 
      SET name = ?, phone = ?, address = ?, currency = ?, low_stock_threshold = ? 
      WHERE business_id = ?
    `).run(name, phone, address, currency, parseInt(low_stock_threshold) || 5, businessId);

    // Atualiza dados na sessão do usuário atual
    req.session.businessName = name;
    req.session.currency = currency;

    res.redirect('/settings?success=Configurações da empresa atualizadas.');
  } catch (err) {
    console.error(err);
    res.redirect('/settings?error=Erro ao salvar configurações.');
  }
});

// Adicionar Categoria
app.post('/settings/categories', requireAuth, (req, res) => {
  const businessId = req.session.user.business_id;
  const { name } = req.body;

  if (!name || name.trim() === '') {
    return res.redirect('/settings?error=Nome da categoria inválido.');
  }

  try {
    db.prepare('INSERT INTO categories (name, business_id) VALUES (?, ?)').run(name.trim(), businessId);
    res.redirect('/settings?success=Categoria criada com sucesso.');
  } catch (err) {
    console.error(err);
    res.redirect('/settings?error=Erro ao cadastrar categoria.');
  }
});

// Excluir Categoria
app.post('/settings/categories/delete/:id', requireAuth, (req, res) => {
  const businessId = req.session.user.business_id;
  const categoryId = req.params.id;

  try {
    // A chave estrangeira está configurada como ON DELETE SET NULL, então os produtos vinculados não serão perdidos.
    db.prepare('DELETE FROM categories WHERE id = ? AND business_id = ?').run(categoryId, businessId);
    res.redirect('/settings?success=Categoria excluída.');
  } catch (err) {
    console.error(err);
    res.redirect('/settings?error=Erro ao excluir categoria.');
  }
});

// Convidar Colaborador (Apenas Admin)
app.post('/settings/employees', requireAuth, requireAdmin, (req, res) => {
  const businessId = req.session.user.business_id;
  const { name, email, password } = req.body;

  if (!name || !email || !password) {
    return res.redirect('/settings?error=Preencha todos os campos do colaborador.');
  }

  try {
    // Verifica se e-mail de acesso já está em uso globalmente
    const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
    if (existing) {
      return res.redirect('/settings?error=Este endereço de e-mail já possui acesso ao sistema.');
    }

    // Criptografa senha
    const hash = bcrypt.hashSync(password, 10);

    // Insere usuário como employee com o mesmo business_id
    db.prepare(
      'INSERT INTO users (name, email, password_hash, role, business_id) VALUES (?, ?, ?, ?, ?)'
    ).run(name, email, hash, 'employee', businessId);

    res.redirect('/settings?success=Colaborador cadastrado com sucesso. Ele já pode fazer login!');

  } catch (err) {
    console.error(err);
    res.redirect('/settings?error=Erro ao criar colaborador.');
  }
});

// Inicialização do Servidor
app.listen(PORT, () => {
  console.log(`Servidor rodando com sucesso em http://localhost:${PORT}`);
});
