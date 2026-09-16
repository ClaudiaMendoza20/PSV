<<<<<<< HEAD
<div align="center">

# 📄 PSV FormOCR
### Extractor con IA del Estudio Socioeconómico Laboral → Word / PDF

</div>

Aplicación web que analiza fotos/escaneos del formulario "Estudio Socioeconómico Laboral" con
**Gemini (Google AI)**, estructura los datos automáticamente y permite editarlos y exportarlos
a **Word (.docx)** y **PDF**. Incluye autenticación real, base de datos en la nube y control de
acceso por roles (Administrador / Evaluador).

## 🧱 Stack

| Capa            | Tecnología                                              |
|-----------------|----------------------------------------------------------|
| Frontend        | React 19 + Vite + TailwindCSS 4 + Framer Motion           |
| Backend         | Node.js + Express (sirve la API y la app compilada)       |
| Análisis de documentos | Motor de análisis aislado en `server/analysisEngine.ts` (mismo proceso, mismo repo) |
| Base de datos   | Supabase (PostgreSQL + Auth + Row Level Security + Storage) |
| Exportación     | `docx`, `jspdf` + `html2canvas`                            |

## 📁 Estructura del proyecto

```
├── server.ts                  # Backend Express: sirve la app + endpoint /api/analyze (Gemini)
├── src/
│   ├── App.tsx                 # Orquestador principal de la app
│   ├── lib/supabaseClient.ts   # Cliente de Supabase (frontend)
│   ├── services/
│   │   ├── authService.ts      # Login / registro / sesión (Supabase Auth)
│   │   └── studiesService.ts   # CRUD de estudios + subida de imágenes + bitácora
│   ├── components/              # UI (login, editor, panel de archivos, configuración)
│   └── utils/                   # Exportación a Word/PDF, intérprete de reglas
└── supabase/
    └── schema.sql               # Tablas, políticas RLS y bucket de Storage
```

## 🚀 Puesta en marcha (paso a paso)

### 1. Requisitos
- [Node.js](https://nodejs.org) 18 o superior
- Una cuenta gratuita en [Supabase](https://supabase.com)
- Una API key de [Google AI Studio](https://aistudio.google.com/apikey) (Gemini)
- [Visual Studio Code](https://code.visualstudio.com) y [Git](https://git-scm.com)

### 2. Crear el proyecto en Supabase
1. Entra a [supabase.com](https://supabase.com) → **New project**.
2. Cuando esté listo, ve a **SQL Editor → New query**.
3. Copia y pega **todo** el contenido de [`supabase/schema.sql`](./supabase/schema.sql) y dale **Run**.
   Esto crea las tablas `profiles`, `studies`, `audit_logs`, sus políticas de seguridad (RLS)
   y el bucket privado `study-images`.
4. Ve a **Project Settings → API** y copia:
   - `Project URL`
   - `anon public` key
   - `service_role` key (⚠️ secreta, nunca la subas a GitHub)

### 3. Clonar y configurar el proyecto localmente

```bash
git clone <URL-DE-TU-REPO-EN-GITHUB>
cd psv-formocr
npm install
cp .env.example .env
```

Abre `.env` en VS Code y llena los valores:

```env
GEMINI_API_KEY="tu_clave_de_ia"
SUPABASE_URL="https://TU-PROYECTO.supabase.co"
SUPABASE_SERVICE_ROLE_KEY="tu_service_role_key"
VITE_SUPABASE_URL="https://TU-PROYECTO.supabase.co"
VITE_SUPABASE_ANON_KEY="tu_anon_public_key"
```

### 4. Ejecutar en desarrollo

```bash
npm run dev
```

Abre `http://localhost:3000`. Crea tu primera cuenta desde el botón **"Crear Cuenta"**
(queda con rol `user` / Evaluador).

### 5. Convertirte en Administrador
Por seguridad, ningún usuario puede darse el rol de admin desde la app. Hazlo una sola vez
desde Supabase → **SQL Editor**:

```sql
update public.profiles set role = 'admin' where email = 'tu-correo@dominio.com';
```

Cierra sesión y vuelve a entrar en la app para que tome el nuevo rol.

### 6. Confirmación de correo (opcional)
Por defecto Supabase pide confirmar el correo antes de poder iniciar sesión. Para pruebas
rápidas puedes desactivarlo en **Authentication → Providers → Email → "Confirm email"**.

## 📦 Subir el proyecto a GitHub

```bash
git init
git add .
git commit -m "PSV FormOCR: primera versión con Supabase"
git branch -M main
git remote add origin https://github.com/TU-USUARIO/psv-formocr.git
git push -u origin main
```

> El `.gitignore` ya excluye `node_modules/`, `dist/` y cualquier `.env*` (excepto `.env.example`),
> así que tus claves secretas nunca se suben al repositorio.

## ☁️ Desplegar en producción

El backend (`server.ts`) sirve tanto la API como el frontend ya compilado, así que **un solo
servicio** es suficiente (no necesitas hosting separado para frontend/backend).

Opciones recomendadas: [Railway](https://railway.app), [Render](https://render.com) o
[Fly.io](https://fly.io).

1. Conecta tu repositorio de GitHub al servicio elegido.
2. Comando de build: `npm run build`
3. Comando de inicio: `npm start`
4. Variables de entorno: copia las mismas de tu `.env` (`GEMINI_API_KEY`, `SUPABASE_URL`,
   `SUPABASE_SERVICE_ROLE_KEY`, `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`).
5. En Supabase → **Authentication → URL Configuration**, agrega la URL pública que te dé tu
   proveedor de hosting como "Redirect URL" permitida.

## 🔒 Seguridad implementada

- **Autenticación real** con Supabase Auth (correo + contraseña), no hay logins falsos.
- **Row Level Security**: un Evaluador solo puede ver/editar/borrar sus propios estudios;
  el Administrador ve todos. Esto se aplica a nivel de base de datos, no solo en la interfaz.
- El endpoint `/api/analyze` exige un token de sesión válido, así nadie externo puede
  usar tu servicio de análisis.
- La `service_role key` de Supabase y `GEMINI_API_KEY` viven **solo en el backend**; el
  navegador nunca las recibe.
- Las imágenes de los estudios se guardan en un bucket **privado** de Storage (URLs firmadas
  con expiración de 1 hora), no público.

## 💡 Ideas para seguir mejorando

- Exportar la bitácora de auditoría a Excel/CSV.
- Notificaciones por correo (Supabase + Resend) cuando se crea un estudio nuevo.
- Búsqueda y filtros por empresa/puesto/resultado en "Archivos Guardados".
- Historial de versiones de cada estudio (guardar cada edición, no solo la última).
- Panel de estadísticas: estudios por mes, resultados (Recomendable / No recomendable), etc.

## 🆘 Problemas comunes

| Problema | Solución |
|---|---|
| "Faltan VITE_SUPABASE_URL..." en consola | Revisa que tu archivo `.env` exista y tenga las 5 variables. Reinicia `npm run dev`. |
| "No autenticado" al analizar imágenes | Cierra sesión y vuelve a entrar; tu token pudo expirar. |
| No veo estudios de otros evaluadores | Es intencional: solo el rol Administrador ve todos los estudios (RLS). |
| Error subiendo imágenes | Verifica que corriste `supabase/schema.sql` completo (crea el bucket `study-images`). |
=======
# PSV
Estudios Socioeconómicos
>>>>>>> 5e30df595a1a79e1b4194423c56ae82afdffc45e
