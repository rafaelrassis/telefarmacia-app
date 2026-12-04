// Upload de arquivos: multer em memória + persistência via camada de storage
// (S3 em produção, disco em dev/teste — ver src/utils/storage.js).
//
// Os middlewares exportados mantêm os mesmos nomes e o mesmo contrato de
// antes: depois deles, `req.file` / `req.files[campo][0]` têm `.filename`
// (nome do arquivo, como era com o diskStorage) e `.key` (caminho relativo no
// storage). O buffer é descartado em seguida.

import multer from 'multer';
import path from 'path';
import { putObject } from './storage.js';

const storage = multer.memoryStorage();

const fileFilter = (_req, file, cb) => {
  const allowed = ['image/jpeg', 'image/png', 'application/pdf'];
  if (allowed.includes(file.mimetype)) {
    cb(null, true);
  } else {
    const err = new Error('Formato não suportado. Use JPG, PNG ou PDF.');
    err.statusCode = 400;
    cb(err, false);
  }
};

const limits = { fileSize: 5 * 1024 * 1024 };

const ALLOWED_EXT = new Set(['.jpg', '.jpeg', '.png', '.pdf']);

function safeExt(file) {
  const ext = path.extname(file.originalname || '').toLowerCase();
  if (ALLOWED_EXT.has(ext)) return ext;
  // originalname vem do cliente; se a extensão não bater com a lista, deriva
  // do mimetype (já validado pelo fileFilter) em vez de confiar no nome.
  return file.mimetype === 'application/pdf' ? '.pdf'
       : file.mimetype === 'image/png'       ? '.png'
       : '.jpg';
}

function collectFiles(req) {
  const out = [];
  if (req.file) out.push(req.file);
  if (req.files) {
    if (Array.isArray(req.files)) out.push(...req.files);
    else for (const arr of Object.values(req.files)) out.push(...(arr || []));
  }
  return out;
}

/**
 * Persiste no storage o que o multer deixou em memória.
 * `naming(req, file)` devolve `{ filename, key }`.
 */
function persist(naming) {
  return async (req, _res, next) => {
    try {
      for (const file of collectFiles(req)) {
        if (!file?.buffer) continue;
        const { filename, key } = naming(req, file);
        await putObject(key, file.buffer, file.mimetype);
        file.filename = filename;
        file.key      = key;
        delete file.buffer;
      }
      next();
    } catch (err) {
      next(err);
    }
  };
}

// ── Documentos de ativação do farmacêutico (RG/CNH + CRF) ───────────────────
// Padrão de nome preservado: `${userId}_${fieldname}_${timestamp}.ext` — é o
// que DOC_IDENTIDADE_REGEX (PharmacistController) usa para checar o dono.

const namingRoot = (req, file) => {
  const filename = `${req.user.id}_${file.fieldname}_${Date.now()}${safeExt(file)}`;
  return { filename, key: filename };
};

export const uploadDocs = [
  multer({ storage, fileFilter, limits }).fields([
    { name: 'foto_rg_cnh', maxCount: 1 },
    { name: 'foto_crf',    maxCount: 1 },
  ]),
  persist(namingRoot),
];

// ── Foto de perfil ──────────────────────────────────────────────────────────

export const uploadPhoto = [
  multer({ storage, fileFilter, limits }).single('photo'),
  persist(namingRoot),
];

// ── Anexo da receita a interpretar, enviado pelo paciente ───────────────────
// Nome fixo por consulta (sobrescreve em reenvio), em prefixo próprio porque é
// servido por rota autenticada dedicada (ConsultaController.getAnexoReceita),
// nunca publicamente.

export const uploadAnexoReceita = [
  multer({ storage, fileFilter, limits }).single('anexo'),
  persist((req, file) => {
    const filename = `anexo-receita-${req.params.id}${safeExt(file)}`;
    return { filename, key: `anexos/${filename}` };
  }),
];
