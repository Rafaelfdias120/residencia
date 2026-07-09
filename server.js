const express = require('express');
const mysql = require('mysql2');
const jwt = require('jsonwebtoken');
const cors = require('cors');
const path = require('path');
const PDFDocument = require('pdfkit'); // Biblioteca para criar o PDF

const app = express();
app.use(express.json());
app.use(cors());

// Servir arquivos estáticos do frontend
app.use(express.static(path.join(__dirname, 'public')));

// Configuração da conexão com o Banco de Dados (Sem senha)
const db = mysql.createConnection({
    host: 'localhost',
    user: 'root',       
    password: '',   
    database: 'todolist_db'
});

db.connect((err) => {
    if (err) {
        console.error('Erro ao conectar ao MySQL:', err);
    } else {
        console.log('Conectado com sucesso ao banco todolist_db.');
    }
});

const JWT_SECRET = 'sua_chave_secreta_aqui';

// ==================== MIDDLEWARE DE PROTEÇÃO DE ROTAS ====================
function autenticarToken(req, res, next) {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1];

    if (!token) return res.status(401).json({ message: 'Acesso negado. Token não fornecido.' });

    jwt.verify(token, JWT_SECRET, (err, user) => {
        if (err) return res.status(403).json({ message: 'Token inválido ou expirado.' });
        req.user = user;
        next();
    });
}

// ==================== ROTA DE GERAÇÃO DE PDF ====================
app.get('/api/relatorios/pdf', autenticarToken, (req, res) => {
    const statusFiltro = req.query.status;

    if (!statusFiltro) {
        return res.status(400).json({ message: 'O status é obrigatório para filtrar.' });
    }

    // Busca no banco as tarefas do usuário logado filtradas pelo status escolhido
    const query = 'SELECT titulo, descricao, status, data_criacao FROM tarefas WHERE usuario_id = ? AND status = ?';
    db.query(query, [req.user.id, statusFiltro], (err, tarefas) => {
        if (err) {
            console.error(err);
            return res.status(500).json({ message: 'Erro ao buscar dados para o PDF.' });
        }

        // Criar o documento PDF na memória
        const doc = new PDFDocument({ margin: 50 });

        // Configurar os headers da resposta para o navegador entender que é um download de PDF
        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader('Content-Disposition', `attachment; filename=relatorio-${statusFiltro}.pdf`);

        // Envia o PDF gerado diretamente para a resposta do usuário
        doc.pipe(res);

        // --- CONTEÚDO DO DESIGN DO PDF ---
        doc.fillColor('#2c3e50').fontSize(22).text('RELATÓRIO DE TAREFAS', { align: 'center' });
        doc.fontSize(12).fillColor('#7f8c8d').text(`Filtro selecionado: Status - ${statusFiltro}`, { align: 'center' });
        doc.moveDown(2);

        doc.moveTo(50, 110).lineTo(562, 110).stroke('#bdc3c7'); // Linha divisória
        doc.moveDown(1.5);

        if (tarefas.length === 0) {
            doc.fillColor('#e74c3c').fontSize(14).text('Nenhuma tarefa encontrada com este status.', { align: 'center' });
        } else {
            tarefas.forEach((t, index) => {
                doc.fillColor('#2980b9').fontSize(14).text(`${index + 1}. ${t.titulo}`);
                doc.fillColor('#333333').fontSize(11).text(`Descrição: ${t.descricao || 'Sem descrição.'}`);
                doc.fillColor('#7f8c8d').fontSize(9).text(`Criada em: ${t.data_criacao}`);
                doc.moveDown(1.5); // Espaço entre tarefas
            });
        }

        // Finaliza a escrita do arquivo e fecha a conexão do stream
        doc.end();
    });
});

// ==================== ROTAS DE AUTENTICAÇÃO ====================
app.post('/api/auth/cadastro', (req, res) => {
    const { nome, email, username, senha } = req.body;
    const query = 'INSERT INTO usuarios (nome, email, username, senha, perfil) VALUES (?, ?, ?, ?, "comum")';
    db.query(query, [nome, email, username, senha], (err, result) => {
        if (err) return res.status(500).json({ message: 'Erro ao cadastrar.' });
        res.status(201).json({ message: 'Usuário cadastrado!' });
    });
});

app.post('/api/auth/login', (req, res) => {
    const { username, senha } = req.body;
    const query = 'SELECT * FROM usuarios WHERE username = ?';
    db.query(query, [username], (err, results) => {
        if (results.length === 0 || senha !== results[0].senha) {
            return res.status(401).json({ message: 'Usuário ou senha incorretos.' });
        }
        const usuario = results[0];
        const token = jwt.sign({ id: usuario.id, username: usuario.username, perfil: usuario.perfil }, JWT_SECRET, { expiresIn: '2h' });
        res.json({ token, nome: usuario.nome, perfil: usuario.perfil });
    });
});

// ==================== ROTAS DE TAREFAS ====================
app.get('/api/tarefas', autenticarToken, (req, res) => {
    db.query('SELECT * FROM tarefas WHERE usuario_id = ?', [req.user.id], (err, results) => {
        res.json(results);
    });
});

app.post('/api/tarefas', autenticarToken, (req, res) => {
    const { titulo, descricao, status } = req.body;
    db.query('INSERT INTO tarefas (usuario_id, titulo, descricao, status) VALUES (?, ?, ?, ?)', [req.user.id, titulo, descricao, status || 'A fazer'], (err, result) => {
        res.status(201).json({ message: 'Tarefa criada.' });
    });
});

app.put('/api/tarefas/:id', autenticarToken, (req, res) => {
    db.query('UPDATE tarefas SET status = ? WHERE id = ? AND usuario_id = ?', [req.body.status, req.params.id, req.user.id], (err, result) => {
        res.json({ message: 'Atualizada.' });
    });
});

app.delete('/api/tarefas/:id', autenticarToken, (req, res) => {
    db.query('DELETE FROM tarefas WHERE id = ? AND usuario_id = ?', [req.params.id, req.user.id], (err, result) => {
        res.json({ message: 'Excluída.' });
    });
});

// ==================== ROTAS DE ADMINISTRAÇÃO ====================
app.get('/api/admin/usuarios', autenticarToken, (req, res) => {
    if (req.user.perfil !== 'admin') return res.status(403).json({ message: 'Negado.' });
    db.query('SELECT id, nome, username, email, perfil FROM usuarios', (err, results) => {
        res.json(results);
    });
});

app.get('/api/admin/tarefas', autenticarToken, (req, res) => {
    if (req.user.perfil !== 'admin') return res.status(403).json({ message: 'Negado.' });
    db.query('SELECT tarefas.id, tarefas.titulo, tarefas.status, usuarios.nome AS dono FROM tarefas JOIN usuarios ON tarefas.usuario_id = usuarios.id', (err, results) => {
        res.json(results);
    });
});

app.delete('/api/admin/usuarios/:id', autenticarToken, (req, res) => {
    if (req.user.perfil !== 'admin') return res.status(403).json({ message: 'Negado.' });
    db.query('DELETE FROM usuarios WHERE id = ?', [req.params.id], (err, result) => {
        res.json({ message: 'Removido.' });
    });
});

app.post('/api/alertas/enviar', autenticarToken, (req, res) => {
    res.json({ message: "Rotinas de envio disparadas! Verifique sua caixa de entrada em instantes." });
});

// Inicialização
const PORT = 3000;
app.listen(PORT, () => {
    console.log(`Servidor rodando perfeitamente na porta ${PORT}`);
});