import { supabase } from "../lib/supabaseClient";
import { User } from "../types";

export interface Profile {
  id: string;
  email: string;
  name: string;
  role: "admin" | "user";
}

/** Trae el perfil (nombre + rol) de la tabla public.profiles para el usuario dado. */
async function fetchProfile(userId: string): Promise<Profile | null> {
  const { data, error } = await supabase
    .from("profiles")
    .select("id, email, name, role")
    .eq("id", userId)
    .single();

  if (error || !data) return null;
  return data as Profile;
}

/** Convierte un Profile de Supabase al tipo User que usa el resto de la app. */
function toUser(profile: Profile): User {
  return { id: profile.id, name: profile.name, email: profile.email, role: profile.role };
}

/** Inicia sesión con correo y contraseña. */
export async function signIn(email: string, password: string): Promise<User> {
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) throw new Error(traducirErrorAuth(error.message));
  if (!data.user) throw new Error("No se pudo iniciar sesión.");

  const profile = await fetchProfile(data.user.id);
  if (!profile) throw new Error("Tu cuenta no tiene un perfil configurado. Contacta al administrador.");
  return toUser(profile);
}

/** Crea una cuenta nueva (queda como rol "user" por defecto; un admin puede promoverla luego). */
export async function signUp(email: string, password: string, name: string): Promise<User> {
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: { data: { name, role: "user" } },
  });
  if (error) throw new Error(traducirErrorAuth(error.message));
  if (!data.user) throw new Error("No se pudo crear la cuenta.");

  // Si la confirmación por correo está activada en Supabase, aquí no habrá sesión todavía.
  if (!data.session) {
    throw new Error(
      "Cuenta creada. Revisa tu correo para confirmar tu cuenta antes de iniciar sesión (o desactiva la confirmación en Supabase > Authentication > Providers)."
    );
  }

  const profile = await fetchProfile(data.user.id);
  if (!profile) throw new Error("Cuenta creada, pero el perfil aún no está listo. Intenta iniciar sesión de nuevo en unos segundos.");
  return toUser(profile);
}

export async function signOut(): Promise<void> {
  await supabase.auth.signOut();
}

/** Recupera la sesión activa (si existe) al cargar la app, para no pedir login de nuevo. */
export async function getActiveUser(): Promise<User | null> {
  const { data } = await supabase.auth.getSession();
  const sessionUser = data.session?.user;
  if (!sessionUser) return null;

  const profile = await fetchProfile(sessionUser.id);
  return profile ? toUser(profile) : null;
}

/** Token JWT actual, necesario para autenticar llamadas al backend (/api/analyze). */
export async function getAccessToken(): Promise<string | null> {
  const { data } = await supabase.auth.getSession();
  return data.session?.access_token ?? null;
}

function traducirErrorAuth(mensaje: string): string {
  const m = mensaje.toLowerCase();
  if (m.includes("invalid login credentials")) return "Correo o contraseña incorrectos.";
  if (m.includes("user already registered")) return "Ya existe una cuenta con ese correo.";
  if (m.includes("password should be at least")) return "La contraseña debe tener al menos 6 caracteres.";
  if (m.includes("email not confirmed")) return "Debes confirmar tu correo antes de iniciar sesión.";
  return mensaje;
}
