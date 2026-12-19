import 'dotenv/config';
import './monitoring/instrument.js';
import * as Sentry from '@sentry/node';
import express from 'express';
import multer from 'multer';
import helmet from 'helmet';
import cors from 'cors';
import rateLimit from 'express-rate-limit';
import crypto from 'crypto';
import { logger } from './utils/logger.js';

import authRoutes from './routes/authRoutes.js';
import contaRoutes from './routes/contaRoutes.js';
import userRoutes from './routes/userRoutes.js';
import pharmacistRoutes from './routes/pharmacistRoutes.js';
import pacienteRoutes from './routes/pacienteRoutes.js';
import pagamentoRoutes from './routes/pagamentoRoutes.js';
import avaliacaoRoutes from './routes/avaliacaoRoutes.js';
import adminRoutes from './routes/adminRoutes.js';
import filaRoutes from './routes/filaRoutes.js';
import consultaRoutes from './routes/consultaRoutes.js';
import dependentRoutes from './routes/dependentRoutes.js';
import pushRoutes from './routes/pushRoutes.js';
import lembreteRoutes from './routes/lembreteRoutes.js';
import publicRoutes from './routes/publicRoutes.js';
import webhookRoutes from './routes/webhookRoutes.js';
import assinaturaRoutes from './routes/assinaturaRoutes.js';
import { getDocumentoUpload, getAnexoReceita } from './controllers/ConsultaController.js';
import { getDocumentoIdentidade, DOC_IDENTIDADE_REGEX } from './controllers/PharmacistController.js';
import { authMiddleware } from './middlewares/authMiddleware.js';
import { pipeObject, storageDriver } from './utils/storage.js';

const app = express();

// Render roda atrás de um proxy reverso; sem isso, express-rate-limit não
// confia no X-Forwarded-For e o IP do cliente fica incorreto.
app.set('trust proxy', 1);

// API pura (nunca serve HTML) e uploads consumidos como <img>/<a> a partir do
// domínio do frontend (origem diferente) — CSP não se aplica a JSON e a
// política padrão de mesmo-origin do CORP bloquearia a exibição das imagens
// enviadas (RG/CRF, receitas) no frontend.
app.use(helmet({
  contentSecurityPolicy: false,
  crossOriginResourcePolicy: { policy: 'cross-origin' },
}));

// Request id curto por requisição, propagado no header de resposta e usado
// em todo log estruturado da requisição — facilita correlacionar um erro
// reportado pelo usuário com as linhas de log correspondentes. Log de
// acesso (nível info) desligado em teste para não poluir a saída do vitest;
// erros continuam logados normalmente em qualquer ambiente.
app.use((req, res, next) => {
  req.id = crypto.randomBytes(4).toString('hex');
  res.setHeader('X-Request-Id', req.id);
  if (process.env.NODE_ENV !== 'test') {
    const startedAt = Date.now();
    res.on('finish', () => {
      logger.info('request', {
        requestId: req.id,
        method: req.method,
        path: req.originalUrl,
        status: res.statusCode,
        durationMs: Date.now() - startedAt,
      });
    });
  }
  next();
});

const allowedOrigins = (process.env.FRONTEND_URL || 'http://localhost:5174')
  .split(',')
  .map((o) => o.trim())
  .filter(Boolean);
app.use(cors({
  origin: (origin, cb) => {
    if (!origin || allowedOrigins.includes(origin)) return cb(null, true);
    cb(new Error(`CORS: origem não permitida — ${origin}`));
  },
  credentials: true,
}));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Rate limiting: 20 tentativas de login por IP a cada 15 min
// Em testes, todas as requisições do Supertest saem do mesmo "IP" (loopback),
// então o limite seria atingido em poucos arquivos de teste — desligado com
// NODE_ENV=test (nunca em produção).
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  skip: () => process.env.NODE_ENV === 'test',
  message: { error: 'Muitas tentativas de login. Tente novamente em 15 minutos.' },
});

// Todos os arquivos vivem na camada de storage (S3 em produção, disco em
// dev/teste — ver utils/storage.js). As rotas abaixo preservam exatamente as
// URLs `/uploads/...` já persistidas no banco; nada é servido diretamente do
// sistema de arquivos.

// Receitas/encaminhamentos contêm dados de saúde — exigem checagem de dono,
// por isso são interceptados ANTES da rota genérica.
app.get('/uploads/receitas/:filename', authMiddleware, getDocumentoUpload);

// Anexo de receita enviado pelo paciente (interpretação de receita) — mesma
// checagem de dono/farmacêutico responsável, mesmo motivo.
app.get('/uploads/anexos/:filename', authMiddleware, getAnexoReceita);

// Foto de perfil: `${userId}_photo_${timestamp}.ext` (padrão do multerConfig).
const PHOTO_REGEX = /^[0-9a-f-]{36}_photo_\d+\.(jpe?g|png|pdf)$/i;
const PHOTO_MIME  = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', pdf: 'application/pdf' };

async function servePhoto(req, res) {
  const { filename } = req.params;
  const ext = filename.split('.').pop().toLowerCase();
  try {
    res.setHeader('Cache-Control', 'public, max-age=3600');
    await pipeObject(res, filename, { contentType: PHOTO_MIME[ext] });
  } catch (err) {
    logger.error({ err, filename }, 'servePhoto error');
    if (!res.headersSent) res.status(500).json({ error: 'Erro ao buscar arquivo.' });
  }
}

// `:filename` nunca contém `/`, então esta rota só alcança a raiz do storage:
// documentos de identidade (RG/CRF), que exigem auth, e fotos de perfil, que
// são públicas como antes.
app.get('/uploads/:filename', (req, res, next) => {
  const { filename } = req.params;
  if (DOC_IDENTIDADE_REGEX.test(filename)) {
    return authMiddleware(req, res, () => getDocumentoIdentidade(req, res));
  }
  if (!PHOTO_REGEX.test(filename)) return next();
  return servePhoto(req, res);
});

logger.info({ storageDriver }, 'storage driver ativo');

app.get('/api/health', (req, res) => {
  res.status(200).json({ status: 'OK', timestamp: new Date().toISOString(), message: 'API operante.' });
});

app.use('/api/auth', authLimiter, authRoutes);
app.use('/api', contaRoutes);
app.use('/api', userRoutes);
app.use('/api', pharmacistRoutes);
app.use('/api', pacienteRoutes);
app.use('/api', pagamentoRoutes);
app.use('/api', avaliacaoRoutes);
app.use('/api', adminRoutes);
app.use('/api', filaRoutes);
app.use('/api', consultaRoutes);
app.use('/api', dependentRoutes);
app.use('/api', pushRoutes);
app.use('/api', lembreteRoutes);
app.use('/api', publicRoutes);
app.use('/api', webhookRoutes);
app.use('/api', assinaturaRoutes);

app.use((req, res) => {
  res.status(404).json({ error: 'Endpoint não encontrado.' });
});

// Precisa vir depois de todas as rotas — captura no Sentry qualquer erro
// encaminhado via next(err) (inclusive rejeições de promises assíncronas,
// que o Express 5 já encaminha automaticamente).
Sentry.setupExpressErrorHandler(app);

// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  if (err instanceof multer.MulterError) {
    const msg = err.code === 'LIMIT_FILE_SIZE'
      ? 'Arquivo muito grande. O limite é 5MB.'
      : 'Falha no envio do arquivo.';
    return res.status(400).json({ error: msg });
  }
  if (err.statusCode === 400) {
    return res.status(400).json({ error: err.message });
  }

  logger.error('Erro não tratado', {
    requestId: req.id,
    method: req.method,
    path: req.originalUrl,
    message: err.message,
  });
  res.status(500).json({ error: 'Erro interno do servidor.' });
});

export default app;
