// Service de conversion .ppt -> .pptx via LibreOffice headless
//
// Endpoints :
//   GET  /            -> Page d'info
//   GET  /healthz     -> Healthcheck (Render le ping toutes les ~15 min)
//   POST /convert     -> multipart "file" -> renvoie le .pptx en binaire
//
// Limites :
//   - Fichier max : 50 MB
//   - Timeout conversion : 60s (Render free tier coupe a ~60-120s)
//   - Memoire : LibreOffice headless ~300-500 MB, OK sur Render free (512 MB)

import express from 'express';
import multer from 'multer';
import cors from 'cors';
import { spawn } from 'node:child_process';
import { mkdtemp, readFile, writeFile, rm, readdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const app = express();
const PORT = process.env.PORT || 10000;

// CORS permissif (le compositeur tourne sur caplogy-compositeur.pages.dev)
app.use(
  cors({
    origin: '*',
    methods: ['GET', 'POST', 'OPTIONS'],
    allowedHeaders: ['Content-Type'],
  })
);

// Upload : memoire, max 50 MB
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 50 * 1024 * 1024 },
});

app.get('/', (_req, res) => {
  res.type('text/plain').send(
    'PPT -> PPTX Conversion Service\n' +
      '\n' +
      'POST /convert avec un fichier multipart "file" (.ppt) renvoie le .pptx en binaire.\n' +
      'GET  /healthz -> 200 OK\n'
  );
});

app.get('/healthz', (_req, res) => {
  res.status(200).json({ ok: true, service: 'ppt-to-pptx', uptime: process.uptime() });
});

// Convertit un .ppt en .pptx via LibreOffice
async function convertPptToPptx(buffer, originalName) {
  const workDir = await mkdtemp(join(tmpdir(), 'ppt-conv-'));
  const safeName = (originalName || 'input.ppt').replace(/[^a-zA-Z0-9._-]/g, '_');
  const inputPath = join(workDir, safeName);

  try {
    await writeFile(inputPath, buffer);

    // LibreOffice headless. Le profil utilisateur est isole pour eviter
    // les conflits si plusieurs conversions tournent en parallele.
    const userProfile = `-env:UserInstallation=file://${workDir}/lo_profile`;

    await new Promise((resolve, reject) => {
      const proc = spawn(
        'libreoffice',
        [userProfile, '--headless', '--convert-to', 'pptx', '--outdir', workDir, inputPath],
        { timeout: 55000 }
      );

      let stderr = '';
      proc.stderr.on('data', (chunk) => (stderr += chunk.toString()));
      proc.on('error', (err) => reject(new Error(`LibreOffice non disponible: ${err.message}`)));
      proc.on('close', (code) => {
        if (code === 0) resolve(undefined);
        else reject(new Error(`LibreOffice exit ${code}: ${stderr.slice(0, 500)}`));
      });
    });

    // Trouver le .pptx genere (meme basename)
    const files = await readdir(workDir);
    const pptxFile = files.find((f) => f.toLowerCase().endsWith('.pptx'));
    if (!pptxFile) {
      throw new Error('Aucun .pptx genere par LibreOffice');
    }

    const outputPath = join(workDir, pptxFile);
    const result = await readFile(outputPath);
    return { buffer: result, name: pptxFile };
  } finally {
    // Nettoyage du dossier temporaire
    rm(workDir, { recursive: true, force: true }).catch(() => {});
  }
}

app.post('/convert', upload.single('file'), async (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: 'Champ "file" manquant (multipart/form-data)' });
  }

  const { originalname, buffer, mimetype } = req.file;
  const lowerName = (originalname || '').toLowerCase();

  if (!lowerName.endsWith('.ppt')) {
    return res.status(400).json({
      error: 'Seul le format .ppt est accepte (sinon le compositeur parse directement)',
      received: originalname,
    });
  }

  console.log(`[convert] ${originalname} (${buffer.length} bytes, ${mimetype})`);
  const t0 = Date.now();

  try {
    const { buffer: pptxBuffer, name: pptxName } = await convertPptToPptx(buffer, originalname);
    const elapsed = Date.now() - t0;
    console.log(`[convert] OK ${originalname} -> ${pptxName} en ${elapsed}ms`);

    res.set({
      'Content-Type': 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
      'Content-Disposition': `attachment; filename="${pptxName}"`,
      'X-Conversion-Ms': String(elapsed),
    });
    return res.send(pptxBuffer);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'erreur inconnue';
    console.error(`[convert] FAIL ${originalname}: ${message}`);
    return res.status(500).json({ error: 'Conversion echouee', detail: message });
  }
});

app.listen(PORT, () => {
  console.log(`PPT->PPTX service listening on :${PORT}`);
});
