CREATE TABLE IF NOT EXISTS orders (
 id TEXT PRIMARY KEY NOT NULL DEFAULT (lower(hex(randomblob(16)))),
 name TEXT NOT NULL, phone TEXT NOT NULL, area TEXT NOT NULL, address TEXT NOT NULL,
 mode TEXT NOT NULL CHECK(mode IN ('single','cart','custom')),
 items TEXT NOT NULL CHECK(json_valid(items) AND json_type(items)='array'),
 total REAL NOT NULL CHECK(total>=0), days INTEGER DEFAULT 0, img TEXT,
 status TEXT NOT NULL DEFAULT 'pending', created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TRIGGER IF NOT EXISTS deduct_order_stock AFTER INSERT ON orders
WHEN NEW.mode <> 'custom'
BEGIN
 SELECT CASE WHEN json_array_length(NEW.items)=0 OR EXISTS (
   SELECT 1 FROM json_each(NEW.items) AS i LEFT JOIN products AS p ON p.id=json_extract(i.value,'$.product_id')
   WHERE p.id IS NULL OR p.active<>1 OR json_type(i.value,'$.qty') IS NOT 'integer'
   OR json_extract(i.value,'$.qty') NOT BETWEEN 1 AND 20
 ) THEN RAISE(ABORT,'invalid_order_items') END;
 SELECT CASE WHEN EXISTS (
   SELECT 1 FROM json_each(NEW.items) AS i JOIN products AS p ON p.id=json_extract(i.value,'$.product_id')
   WHERE p.stock IS NOT NULL GROUP BY p.id,p.stock HAVING sum(json_extract(i.value,'$.qty'))>p.stock
 ) THEN RAISE(ABORT,'insufficient_stock') END;
 UPDATE products SET stock=stock-(SELECT sum(json_extract(i.value,'$.qty')) FROM json_each(NEW.items) AS i WHERE json_extract(i.value,'$.product_id')=products.id)
 WHERE stock IS NOT NULL AND id IN (SELECT json_extract(value,'$.product_id') FROM json_each(NEW.items));
END;