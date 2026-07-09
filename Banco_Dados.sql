-- 1. Limpa o banco anterior para evitar conflito de dados
DROP DATABASE IF EXISTS todolist_db;
CREATE DATABASE todolist_db;
USE todolist_db;

-- 2. Criação da tabela de Usuários primeiro
CREATE TABLE usuarios (
    id INT AUTO_INCREMENT PRIMARY KEY,
    nome VARCHAR(100) NOT NULL,
    email VARCHAR(100) NOT NULL UNIQUE,
    username VARCHAR(50) NOT NULL UNIQUE,
    senha VARCHAR(255) NOT NULL,
    perfil ENUM('comum', 'admin') DEFAULT 'comum',
    data_criacao TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 3. Criação da tabela de Tarefas depois (pois depende da tabela de usuários)
CREATE TABLE tarefas (
    id INT AUTO_INCREMENT PRIMARY KEY,
    usuario_id INT NOT NULL,
    titulo VARCHAR(150) NOT NULL,
    descricao TEXT,
    status ENUM('A fazer', 'Em andamento', 'Concluída') DEFAULT 'A fazer',
    data_criacao TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE CASCADE
);

-- 4. Inserção dos usuários administrativos (Senhas em texto puro)
INSERT INTO usuarios (nome, email, username, senha, perfil) 
VALUES ('Administrador Geral', 'admin@email.com', 'admin', 'admin123', 'admin');

INSERT INTO usuarios (nome, email, username, senha, perfil) 
VALUES ('Suporte Técnico', 'suporte@email.com', 'suporte123', 'suporte123', 'admin');

-- 5. Salva as alterações permanentemente
COMMIT;

-- 6. Lista os usuários criados para você confirmar na tela
SELECT id, nome, username, senha, perfil FROM usuarios;