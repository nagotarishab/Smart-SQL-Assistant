-- ==========================================
-- E-Commerce Mock Database Initialization
-- ==========================================

-- Drop tables if they exist to allow clean re-runs
DROP TABLE IF EXISTS order_items CASCADE;
DROP TABLE IF EXISTS orders CASCADE;
DROP TABLE IF EXISTS products CASCADE;
DROP TABLE IF EXISTS users CASCADE;

-- 1. Users Table
CREATE TABLE users (
    user_id SERIAL PRIMARY KEY,
    first_name VARCHAR(100) NOT NULL,
    last_name VARCHAR(100) NOT NULL,
    email VARCHAR(255) UNIQUE NOT NULL,
    signup_date TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    last_login TIMESTAMP WITH TIME ZONE
);

-- 2. Products Table
CREATE TABLE products (
    product_id SERIAL PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    category VARCHAR(100) NOT NULL,
    price DECIMAL(10, 2) NOT NULL CHECK (price >= 0),
    stock_quantity INT NOT NULL DEFAULT 0 CHECK (stock_quantity >= 0),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 3. Orders Table
CREATE TABLE orders (
    order_id SERIAL PRIMARY KEY,
    user_id INT NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
    order_date TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    status VARCHAR(50) NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'PROCESSING', 'SHIPPED', 'DELIVERED', 'CANCELLED')),
    total_amount DECIMAL(10, 2) NOT NULL DEFAULT 0.00
);

-- 4. Order Items Table
CREATE TABLE order_items (
    order_item_id SERIAL PRIMARY KEY,
    order_id INT NOT NULL REFERENCES orders(order_id) ON DELETE CASCADE,
    product_id INT NOT NULL REFERENCES products(product_id) ON DELETE RESTRICT,
    quantity INT NOT NULL CHECK (quantity > 0),
    unit_price DECIMAL(10, 2) NOT NULL
);

-- Indices for performance
CREATE INDEX idx_users_email ON users(email);
CREATE INDEX idx_products_category ON products(category);
CREATE INDEX idx_orders_user_id ON orders(user_id);
CREATE INDEX idx_orders_status ON orders(status);
CREATE INDEX idx_order_items_order_id ON order_items(order_id);
CREATE INDEX idx_order_items_product_id ON order_items(product_id);


-- ==========================================
-- Seed Data
-- ==========================================

-- Insert Users
INSERT INTO users (first_name, last_name, email, signup_date, last_login) VALUES
('Alice', 'Smith', 'alice.smith@example.com', '2023-01-15 10:00:00', '2023-10-20 14:30:00'),
('Bob', 'Johnson', 'bob.j@example.com', '2023-02-20 11:15:00', '2023-10-21 09:45:00'),
('Charlie', 'Brown', 'charlie.b@example.com', '2023-03-05 08:20:00', '2023-09-15 16:10:00'),
('Diana', 'Prince', 'diana.p@example.com', '2023-06-10 13:40:00', '2023-10-22 18:25:00'),
('Evan', 'Wright', 'evan.w@example.com', '2023-08-01 09:00:00', '2023-10-01 10:00:00');

-- Insert Products
INSERT INTO products (name, category, price, stock_quantity) VALUES
('Laptop Pro 15', 'Electronics', 1299.99, 50),
('Wireless Mouse', 'Electronics', 29.99, 200),
('Mechanical Keyboard', 'Electronics', 89.99, 100),
('Desk Chair', 'Furniture', 199.50, 20),
('Coffee Mug', 'Kitchen', 12.00, 500),
('Noise Cancelling Headphones', 'Electronics', 249.99, 75);

-- Insert Orders
INSERT INTO orders (user_id, order_date, status, total_amount) VALUES
(1, '2023-09-01 10:30:00', 'DELIVERED', 1329.98),
(2, '2023-09-15 14:00:00', 'DELIVERED', 89.99),
(1, '2023-10-05 11:20:00', 'SHIPPED', 199.50),
(4, '2023-10-20 09:15:00', 'PROCESSING', 279.98),
(3, '2023-10-21 16:45:00', 'PENDING', 12.00);

-- Insert Order Items
INSERT INTO order_items (order_id, product_id, quantity, unit_price) VALUES
-- Order 1 (Alice): Laptop + Mouse
(1, 1, 1, 1299.99),
(1, 2, 1, 29.99),
-- Order 2 (Bob): Keyboard
(2, 3, 1, 89.99),
-- Order 3 (Alice): Desk Chair
(3, 4, 1, 199.50),
-- Order 4 (Diana): Headphones + Mouse
(4, 6, 1, 249.99),
(4, 2, 1, 29.99),
-- Order 5 (Charlie): Coffee Mug
(5, 5, 1, 12.00);
