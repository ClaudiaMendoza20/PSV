import { supabase } from "../lib/supabaseClient";
import { SavedFile, SocioeconomicStudy, AuditLog, User } from "../types";

interface StudyRow {
  id: string;
  owner_id: string;
  owner_name: string;
  name: string;
  document: SocioeconomicStudy;
  images: string[];
  created_at: string;
  updated_at: string;
}

function rowToSavedFile(row: StudyRow): SavedFile {
  return {
    id: row.id,
    name: row.name,
    document: row.document,
    images: row.images || [],
    createdAt: row.created_at,
    lastModified: row.updated_at,
    ownerId: row.owner_id,
    ownerName: row.owner_name,
  };
}

/** Lista los estudios visibles para el usuario actual (RLS filtra automáticamente: admin ve todos, evaluador ve los suyos). */
export async function listStudies(): Promise<SavedFile[]> {
  const { data, error } = await supabase
    .from("studies")
    .select("*")
    .order("updated_at", { ascending: false });

  if (error) throw new Error(`No se pudieron cargar los estudios guardados: ${error.message}`);
  return (data as StudyRow[]).map(rowToSavedFile);
}

/**
 * Sube imágenes base64 al bucket privado "study-images" y devuelve URLs firmadas temporales.
 * Reduce drásticamente el tamaño de la fila en la base de datos comparado con guardar el base64 directo.
 */
async function uploadImages(ownerId: string, studyId: string, images: string[]): Promise<string[]> {
  const paths: string[] = [];

  for (let i = 0; i < images.length; i++) {
    const dataUrl = images[i];
    const match = dataUrl.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
    if (!match) {
      // Ya es una URL (imagen existente reutilizada) o un formato inesperado: se conserva tal cual.
      paths.push(dataUrl);
      continue;
    }
    const [, mime, base64] = match;
    const ext = mime.split("/")[1] || "jpg";
    const path = `${ownerId}/${studyId}/${Date.now()}_${i}.${ext}`;
    const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));

    const { error } = await supabase.storage.from("study-images").upload(path, bytes, {
      contentType: mime,
      upsert: true,
    });
    if (error) throw new Error(`No se pudo subir la imagen ${i + 1}: ${error.message}`);
    paths.push(path);
  }
  return paths;
}

/** Genera URLs firmadas (temporales, 1 hora) para mostrar las imágenes guardadas en el bucket privado. */
export async function resolveImageUrls(paths: string[]): Promise<string[]> {
  const resolved = await Promise.all(
    paths.map(async (p) => {
      if (p.startsWith("data:") || p.startsWith("http")) return p; // ya es visualizable directamente
      const { data, error } = await supabase.storage.from("study-images").createSignedUrl(p, 3600);
      return error || !data ? "" : data.signedUrl;
    })
  );
  return resolved.filter(Boolean);
}

/** Crea o actualiza (upsert) un estudio. */
export async function saveStudy(
  currentUser: User,
  existing: SavedFile | null,
  name: string,
  document: SocioeconomicStudy,
  rawImages: string[]
): Promise<SavedFile> {
  const id = existing?.id ?? crypto.randomUUID();

  // Solo se suben imágenes nuevas (base64); las que ya son rutas del storage se conservan.
  const imagePaths = rawImages.length > 0 ? await uploadImages(currentUser.id, id, rawImages) : existing?.images ?? [];

  const payload = {
    id,
    owner_id: existing?.ownerId ?? currentUser.id,
    owner_name: existing?.ownerName ?? currentUser.name,
    name,
    document,
    images: imagePaths,
  };

  const { data, error } = await supabase.from("studies").upsert(payload).select().single();
  if (error) throw new Error(`No se pudo guardar el estudio: ${error.message}`);
  return rowToSavedFile(data as StudyRow);
}

export async function deleteStudy(id: string): Promise<void> {
  const { error } = await supabase.from("studies").delete().eq("id", id);
  if (error) throw new Error(`No se pudo eliminar el estudio: ${error.message}`);
}

/** Registra una acción en la bitácora de auditoría (tabla audit_logs). */
export async function logAction(user: User, action: string, fileName: string, details: string): Promise<void> {
  const { error } = await supabase.from("audit_logs").insert({
    user_id: user.id,
    user_email: user.email,
    user_role: user.role,
    action,
    file_name: fileName,
    details,
  });
  if (error) console.warn("No se pudo registrar la bitácora:", error.message);
}

/** Lista la bitácora completa. Solo devuelve resultados si el usuario es admin (lo filtra RLS). */
export async function listAuditLogs(): Promise<AuditLog[]> {
  const { data, error } = await supabase
    .from("audit_logs")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(200);

  if (error) return [];
  return (data as any[]).map((r) => ({
    id: r.id,
    timestamp: r.created_at,
    userEmail: r.user_email,
    userRole: r.user_role,
    action: r.action,
    fileName: r.file_name,
    details: r.details,
  }));
}
