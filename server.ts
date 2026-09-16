import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import { createClient } from "@supabase/supabase-js";
import dotenv from "dotenv";
import { analyzeDocumentImages } from "./server/analysisEngine";

dotenv.config();

const app = express();
const PORT = Number(process.env.PORT) || 3000;

// Set up bodies with a large limit to accept large images
app.use(express.json({ limit: "50mb" }));
app.use(express.urlencoded({ limit: "50mb", extended: true }));

// ----------------------------------------------------------------------------
// Cliente admin de Supabase (usa la Service Role Key, SOLO en el backend).
// Se usa exclusivamente para validar el token JWT que manda el frontend.
// ----------------------------------------------------------------------------
const supabaseUrl = process.env.SUPABASE_URL;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const supabaseAdmin =
  supabaseUrl && supabaseServiceKey ? createClient(supabaseUrl, supabaseServiceKey) : null;

/**
 * Middleware de autenticación: exige un JWT válido de Supabase en el header
 * Authorization: Bearer <token>. Así solo usuarios con sesión pueden usar el analizador.
 */
async function requireAuth(req: express.Request, res: express.Response, next: express.NextFunction) {
  if (!supabaseAdmin) {
    console.warn("⚠️  SUPABASE_URL/SUPABASE_SERVICE_ROLE_KEY no configurados: /api/analyze está SIN protección.");
    return next();
  }

  const authHeader = req.headers.authorization || "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : null;
  if (!token) {
    res.status(401).json({ error: "No autenticado. Inicia sesión para usar el analizador." });
    return;
  }

  const { data, error } = await supabaseAdmin.auth.getUser(token);
  if (error || !data.user) {
    res.status(401).json({ error: "Sesión inválida o expirada. Vuelve a iniciar sesión." });
    return;
  }

  (req as any).userId = data.user.id;
  next();
}

/**
 * Endpoint de análisis de documentos. Protegido por sesión de Supabase (requireAuth):
 * solo un usuario con sesión activa puede pedir un análisis.
 */
app.post("/api/analyze", requireAuth, async (req, res) => {
  try {
    const { images, customPrompt } = req.body;

    if (!images || !Array.isArray(images) || images.length === 0) {
      res.status(400).json({ error: "Debe proporcionar al menos una imagen." });
      return;
    }
    if (images.length > 12) {
      res.status(400).json({ error: "Máximo 12 imágenes por documento." });
      return;
    }

    const result = await analyzeDocumentImages(images, customPrompt);
    res.json(result);
  } catch (error: any) {
    console.error("Error en /api/analyze:", error);
    res.status(500).json({
      error: "Ocurrió un error al procesar las imágenes.",
      details: error.message,
    });
  }
});

// Configure Vite or serve static files
async function startServer() {
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
    console.log("Vite development middleware mounted.");
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
    console.log("Production static files server mounted.");
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
