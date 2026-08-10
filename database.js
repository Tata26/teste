const Database = require('better-sqlite3');
const path = require('path');
const dbPath = path.join(__dirname, 'inventory.db');

const db = new Database(dbPath);

// Habilita chaves estrangeiras
db.pragma('foreign_keys = ON');

// Cria as tabelas do sistema se não existirem
db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    email TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL CHECK(role IN ('admin', 'employee')),
    business_id INTEGER
  );

  CREATE TABLE IF NOT EXISTS business_settings (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    business_id INTEGER UNIQUE NOT NULL,
    name TEXT NOT NULL,
    phone TEXT,
    address TEXT,
    currency TEXT DEFAULT 'R$',
    low_stock_threshold INTEGER DEFAULT 5,
    plan TEXT DEFAULT 'free',
    FOREIGN KEY(business_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS categories (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    business_id INTEGER NOT NULL,
    FOREIGN KEY(business_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS products (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    category_id INTEGER,
    cost_price REAL DEFAULT 0.0,
    sale_price REAL DEFAULT 0.0,
    stock_qty INTEGER DEFAULT 0,
    min_stock INTEGER DEFAULT 5,
    business_id INTEGER NOT NULL,
    FOREIGN KEY(category_id) REFERENCES categories(id) ON DELETE SET NULL,
    FOREIGN KEY(business_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS movements (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    product_id INTEGER NOT NULL,
    type TEXT NOT NULL CHECK(type IN ('entry', 'exit')),
    quantity INTEGER NOT NULL,
    date TEXT NOT NULL,
    observation TEXT,
    business_id INTEGER NOT NULL,
    FOREIGN KEY(product_id) REFERENCES products(id) ON DELETE CASCADE,
    FOREIGN KEY(business_id) REFERENCES users(id) ON DELETE CASCADE
  );
`);

// Garante que a coluna 'plan' existe para bancos de dados criados antes dessa versão
try {
  db.prepare("ALTER TABLE business_settings ADD COLUMN plan TEXT DEFAULT 'free'").run();
} catch (err) {
  // Ignora o erro se a coluna já existir (SQLite gera erro se a coluna for duplicada)
}

console.log('Banco de dados SQLite inicializado com sucesso.');

module.exports = db;
