// Servidor Express seguro para site de redirecionamento oficial de Robux
require('dotenv').config();
const path = require('path');
const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const compression = require('compression');
const rateLimit = require('express-rate-limit');
const morgan = require('morgan');

const app = express();

// Configurações via ambiente
const PORT = process.env.PORT || 3000;
const NODE_ENV = process.env.NODE_ENV || 'production';
const CORS_ORIGIN = process.env.CORS_ORIGIN || '*';
const RATE_LIMIT_WINDOW_MS = Number(process.env.RATE_LIMIT_WINDOW_MS || 60_000);
const RATE_LIMIT_MAX = Number(process.env.RATE_LIMIT_MAX || 60);

// Proxy (útil se estiver atrás de um provedor como Render/Heroku)
app.set('trust proxy', 1);

// Logs básicos
app.use(morgan(NODE_ENV === 'production' ? 'combined' : 'dev'));

// Segurança com Helmet (CSP básica permitindo domínios do Roblox)
app.use(
  helmet({
    contentSecurityPolicy: {
      useDefaults: true,
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'", 'https:', "'unsafe-inline'"],
        imgSrc: ["'self'", 'data:', 'https:'],
        connectSrc: ["'self'", CORS_ORIGIN === '*' ? '*' : CORS_ORIGIN],
        frameSrc: ["'self'", 'https://www.roblox.com'],
        objectSrc: ["'none'"],
        upgradeInsecureRequests: [],
      },
    },
    crossOriginEmbedderPolicy: false,
  })
);

// CORS controlado
app.use(
  cors({
    origin: CORS_ORIGIN === '*' ? true : CORS_ORIGIN,
    credentials: false,
  })
);

// Compactação
app.use(compression());

// Body parsers seguros
app.use(express.json({ limit: '100kb' }));
app.use(express.urlencoded({ extended: true, limit: '100kb' }));

// Rate limit para evitar abuso
const limiter = rateLimit({
  windowMs: RATE_LIMIT_WINDOW_MS,
  max: RATE_LIMIT_MAX,
  standardHeaders: true,
  legacyHeaders: false,
});
app.use(limiter);

// Sessão e autenticação simples (demo)
const session = require('express-session');
const cookieParser = require('cookie-parser');
const bcrypt = require('bcrypt');
const { v4: uuidv4 } = require('uuid');

const SESSION_SECRET = process.env.SESSION_SECRET || 'change-me-in-env';
app.use(cookieParser());
app.use(
  session({
    name: 'sid',
    secret: SESSION_SECRET,
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      sameSite: 'lax',
      secure: NODE_ENV === 'production',
      maxAge: 1000 * 60 * 60 * 8,
    },
  })
);

// Armazenamento em memória (apenas demonstração)
const users = new Map(); // key: email -> { id, email, passwordHash, createdAt }

function ensureAuthenticated(req, res, next) {
  if (req.session && req.session.userId) return next();
  // Se o cliente espera HTML, redireciona para a página inicial (login/registro)
  if (req.accepts('html')) {
    return res.redirect(302, '/');
  }
  return res.status(401).json({ error: 'Não autenticado' });
}

app.post('/api/auth/register', async (req, res) => {
  const { email, password } = req.body || {};
  if (!email || !password) return res.status(400).json({ error: 'Campos obrigatórios' });
  if (users.has(email)) return res.status(409).json({ error: 'Usuário já existe' });
  try {
    const passwordHash = await bcrypt.hash(password, 12);
    const user = { id: uuidv4(), email, passwordHash, createdAt: new Date().toISOString() };
    users.set(email, user);
    req.session.userId = user.id;
    res.json({ ok: true, user: { id: user.id, email: user.email } });
  } catch (e) {
    res.status(500).json({ error: 'Falha ao registrar' });
  }
});

app.post('/api/auth/login', async (req, res) => {
  const { email, password } = req.body || {};
  if (!email || !password) return res.status(400).json({ error: 'Campos obrigatórios' });
  const user = users.get(email);
  if (!user) return res.status(401).json({ error: 'Credenciais inválidas' });
  const match = await bcrypt.compare(password, user.passwordHash);
  if (!match) return res.status(401).json({ error: 'Credenciais inválidas' });
  req.session.userId = user.id;
  res.json({ ok: true, user: { id: user.id, email: user.email } });
});

app.post('/api/auth/logout', (req, res) => {
  req.session.destroy(() => {
    res.clearCookie('sid');
    res.json({ ok: true });
  });
});

// Integração Pix (PagSeguro) - placeholders configuráveis
const axios = require('axios');
const PAGSEGURO_BASE_URL = process.env.PAGSEGURO_BASE_URL || 'https://sandbox.api.pagseguro.com';
const PAGSEGURO_TOKEN = process.env.PAGSEGURO_TOKEN || '';
const PAGSEGURO_NOTIFICATION_URL = process.env.PAGSEGURO_NOTIFICATION_URL || '';

app.post('/api/pagamentos/pix', ensureAuthenticated, async (req, res) => {
  const { amount, description } = req.body || {};
  const value = Number(amount);
  if (!value || value <= 0) return res.status(400).json({ error: 'Valor inválido' });
  try {
    // Exemplo genérico de criação de cobrança Pix via PagSeguro (sandbox)
    // Ajuste o payload conforme a API exata habilitada na sua conta PagSeguro.
    const response = await axios.post(
      `${PAGSEGURO_BASE_URL}/pix/charges`,
      {
        amount: { value: Math.round(value * 100), currency: 'BRL' },
        description: description || 'Compra Robux (site)',
        notification_urls: PAGSEGURO_NOTIFICATION_URL ? [PAGSEGURO_NOTIFICATION_URL] : [],
      },
      {
        headers: {
          Authorization: `Bearer ${PAGSEGURO_TOKEN}`,
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        timeout: 15000,
      }
    );

    // Resposta esperada: payload com dados do QR Code (depende da API PagSeguro)
    res.json({ ok: true, charge: response.data });
  } catch (e) {
    const status = e.response?.status || 500;
    res.status(status).json({ error: 'Falha ao criar cobrança Pix', details: e.response?.data || e.message });
  }
});

// Webhook de notificações (configure a URL no painel do PagSeguro)
app.post('/api/pagamentos/pix/webhook', async (req, res) => {
  // Valide assinatura/autorização conforme documentação do PagSeguro.
  // Atualize status do pedido no seu banco (aqui omitido por simplicidade).
  res.status(200).json({ received: true });
});

// Rotas de páginas com controle de sessão antes dos estáticos
const publicIndexPath = path.join(__dirname, 'public', 'index.html');
const publicHomePath = path.join(__dirname, 'public', 'home.html');

app.get('/', (req, res) => {
  if (req.session && req.session.userId) {
    return res.sendFile(publicHomePath);
  }
  return res.sendFile(publicIndexPath);
});

app.get('/home', ensureAuthenticated, (req, res) => {
  res.sendFile(publicHomePath);
});

// Compatibilidade com página antiga
app.get('/comprar.html', (req, res) => {
  res.redirect(302, '/home');
});

// Arquivos estáticos públicos
const publicDir = path.join(__dirname, 'public');
app.use(express.static(publicDir, { maxAge: NODE_ENV === 'production' ? '1h' : 0 }));

// Health check
app.get('/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// Rota fallback para SPA estática (index.html)
app.get('*', (req, res, next) => {
  if (req.method !== 'GET') return next();
  res.sendFile(path.join(publicDir, 'index.html'));
});

app.listen(PORT, () => {
  // eslint-disable-next-line no-console
  console.log(`Servidor iniciado em http://localhost:${PORT}`);
});
