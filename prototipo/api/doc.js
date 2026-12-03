const { put, list } = require('@vercel/blob');

const KEY_RE = /^[a-z0-9-]{1,64}$/;
const MAX_BYTES = 3 * 1024 * 1024;

module.exports = async (req, res) => {
  const key = (req.query.key || '').toString();
  if (!KEY_RE.test(key)) {
    res.status(400).json({ error: 'chave inválida' });
    return;
  }
  const pathname = `docs/${key}.html`;

  if (req.method === 'GET') {
    try {
      const { blobs } = await list({ prefix: pathname, limit: 1 });
      const blob = blobs.find((b) => b.pathname === pathname);
      if (!blob) {
        res.status(404).json({ found: false });
        return;
      }
      const upstream = await fetch(blob.url);
      const html = await upstream.text();
      res.status(200).json({ found: true, html, updatedAt: blob.uploadedAt });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
    return;
  }

  if (req.method === 'POST' || req.method === 'PUT') {
    try {
      let body = req.body;
      if (typeof body === 'string') {
        try { body = JSON.parse(body); } catch (e) { body = {}; }
      }
      const html = (body && typeof body.html === 'string') ? body.html : '';
      if (Buffer.byteLength(html, 'utf8') > MAX_BYTES) {
        res.status(413).json({ error: 'documento grande demais' });
        return;
      }
      const blob = await put(pathname, html, {
        access: 'public',
        contentType: 'text/html; charset=utf-8',
        addRandomSuffix: false,
        allowOverwrite: true,
      });
      res.status(200).json({ ok: true, url: blob.url });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
    return;
  }

  res.status(405).json({ error: 'método não suportado' });
};
