CREATE TABLE IF NOT EXISTS la_tercer_nota.ltn_control (id INT PRIMARY KEY,revision BIGINT NOT NULL);

CREATE TABLE IF NOT EXISTS la_tercer_nota.ltn_productos (
  clave VARCHAR(128) PRIMARY KEY,
  posicion BIGINT NOT NULL,
  v_name TEXT,
  v_brand TEXT,
  v_ml DECIMAL(18,2),
  v_stock DECIMAL(18,2),
  v_price DECIMAL(18,2),
  v_cost DECIMAL(18,2),
  v_status TEXT,
  datos LONGTEXT NOT NULL
) DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE IF NOT EXISTS la_tercer_nota.ltn_usuarios (
  clave VARCHAR(128) PRIMARY KEY,
  posicion BIGINT NOT NULL,
  v_email TEXT,
  v_role TEXT,
  datos LONGTEXT NOT NULL
) DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE IF NOT EXISTS la_tercer_nota.ltn_pedidos (
  clave VARCHAR(128) PRIMARY KEY,
  posicion BIGINT NOT NULL,
  v_user TEXT,
  v_status TEXT,
  v_total DECIMAL(18,2),
  v_date TEXT,
  datos LONGTEXT NOT NULL
) DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE IF NOT EXISTS la_tercer_nota.ltn_detalle_pedido (
  clave VARCHAR(128) PRIMARY KEY,
  posicion BIGINT NOT NULL,
  v_orderid VARCHAR(128),
  v_sku VARCHAR(128),
  v_qty DECIMAL(18,2),
  v_price DECIMAL(18,2),
  datos LONGTEXT NOT NULL,
  FOREIGN KEY (v_orderid) REFERENCES la_tercer_nota.ltn_pedidos(clave),
  FOREIGN KEY (v_sku) REFERENCES la_tercer_nota.ltn_productos(clave)
) DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE IF NOT EXISTS la_tercer_nota.ltn_movimientos (
  clave VARCHAR(128) PRIMARY KEY,
  posicion BIGINT NOT NULL,
  v_sku VARCHAR(128),
  v_delta DECIMAL(18,2),
  v_date TEXT,
  datos LONGTEXT NOT NULL
) DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE IF NOT EXISTS la_tercer_nota.ltn_proveedores (
  clave VARCHAR(128) PRIMARY KEY,
  posicion BIGINT NOT NULL,
  v_name TEXT,
  datos LONGTEXT NOT NULL
) DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE IF NOT EXISTS la_tercer_nota.ltn_gastos (
  clave VARCHAR(128) PRIMARY KEY,
  posicion BIGINT NOT NULL,
  v_amount DECIMAL(18,2),
  v_date TEXT,
  datos LONGTEXT NOT NULL
) DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE IF NOT EXISTS la_tercer_nota.ltn_compras (
  clave VARCHAR(128) PRIMARY KEY,
  posicion BIGINT NOT NULL,
  v_sku VARCHAR(128),
  v_qty DECIMAL(18,2),
  v_amount DECIMAL(18,2),
  datos LONGTEXT NOT NULL
) DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE IF NOT EXISTS la_tercer_nota.ltn_eventos (
  clave VARCHAR(128) PRIMARY KEY,
  posicion BIGINT NOT NULL,
  v_type TEXT,
  v_date TEXT,
  datos LONGTEXT NOT NULL
) DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE IF NOT EXISTS la_tercer_nota.ltn_auditoria (
  clave VARCHAR(128) PRIMARY KEY,
  posicion BIGINT NOT NULL,
  v_action TEXT,
  v_date TEXT,
  datos LONGTEXT NOT NULL
) DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE IF NOT EXISTS la_tercer_nota.ltn_resenas (
  clave VARCHAR(128) PRIMARY KEY,
  posicion BIGINT NOT NULL,
  v_sku VARCHAR(128),
  v_user TEXT,
  v_stars DECIMAL(18,2),
  datos LONGTEXT NOT NULL
) DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE IF NOT EXISTS la_tercer_nota.ltn_newsletter (
  clave VARCHAR(128) PRIMARY KEY,
  posicion BIGINT NOT NULL,
  datos LONGTEXT NOT NULL
) DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE IF NOT EXISTS la_tercer_nota.ltn_cupones (
  clave VARCHAR(128) PRIMARY KEY,
  posicion BIGINT NOT NULL,
  v_code TEXT,
  datos LONGTEXT NOT NULL
) DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE IF NOT EXISTS la_tercer_nota.ltn_suscriptores (
  clave VARCHAR(128) PRIMARY KEY,
  posicion BIGINT NOT NULL,
  v_email TEXT,
  datos LONGTEXT NOT NULL
) DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE IF NOT EXISTS la_tercer_nota.ltn_campanas (
  clave VARCHAR(128) PRIMARY KEY,
  posicion BIGINT NOT NULL,
  v_subject TEXT,
  v_date TEXT,
  datos LONGTEXT NOT NULL
) DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE IF NOT EXISTS la_tercer_nota.ltn_ajustes (
  clave VARCHAR(128) PRIMARY KEY,
  posicion BIGINT NOT NULL,
  datos LONGTEXT NOT NULL
) DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

INSERT IGNORE INTO la_tercer_nota.ltn_control (id,revision) VALUES (1,0);
