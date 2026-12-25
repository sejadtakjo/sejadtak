CREATE TABLE IF NOT EXISTS offers(id TEXT PRIMARY KEY,kicker TEXT,title TEXT,badge TEXT,body TEXT,cta TEXT,act TEXT,img TEXT,active INTEGER DEFAULT 1,sort INTEGER DEFAULT 99,created_at TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS reviews(id TEXT PRIMARY KEY,name TEXT,stars INTEGER,body TEXT,img TEXT,pending INTEGER DEFAULT 0,active INTEGER DEFAULT 0,sort INTEGER DEFAULT 99,created_at TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS promo_codes(code TEXT PRIMARY KEY,percent INTEGER,active INTEGER);
CREATE TABLE IF NOT EXISTS events(type TEXT,sid TEXT,vid TEXT,pid TEXT,label TEXT,secs INTEGER,created_at TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE INDEX IF NOT EXISTS events_time ON events(created_at);
CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY,expires INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS attempts(ip TEXT PRIMARY KEY,expiry INTEGER,n INTEGER);
CREATE TABLE IF NOT EXISTS media(key TEXT PRIMARY KEY,created_at TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE UNIQUE INDEX IF NOT EXISTS order_idempotency ON orders(id);
CREATE TRIGGER IF NOT EXISTS cancel_stock AFTER UPDATE OF status ON orders WHEN NEW.status='cancel' AND OLD.status<>'cancel' AND OLD.mode<>'custom'
BEGIN
 UPDATE products SET stock=stock+(SELECT sum(json_extract(value,'$.qty')) FROM json_each(OLD.items) WHERE json_extract(value,'$.product_id')=products.id) WHERE stock IS NOT NULL AND id IN (SELECT json_extract(value,'$.product_id') FROM json_each(OLD.items));
END;
CREATE TRIGGER IF NOT EXISTS closed_order BEFORE UPDATE OF status ON orders WHEN OLD.status='cancel' AND NEW.status<>'cancel' BEGIN SELECT RAISE(ABORT,'cancelled'); END;
