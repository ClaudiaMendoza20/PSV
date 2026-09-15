import React, { useState } from "react";
import { motion, AnimatePresence } from "motion/react";
import { FileText, User as UserIcon, Mail, Lock, AlertCircle, LogIn, UserPlus, Loader2 } from "lucide-react";
import { User } from "../types";
import { signIn, signUp } from "../services/authService";

interface LoginPortalProps {
  setCurrentUser: (u: User) => void;
  triggerToast: (msg: string) => void;
}

export default function LoginPortal({ setCurrentUser, triggerToast }: LoginPortalProps) {
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const user =
        mode === "login" ? await signIn(email.trim(), password) : await signUp(email.trim(), password, name.trim() || email.split("@")[0]);
      setCurrentUser(user);
      triggerToast(`¡Bienvenido, ${user.name}!`);
    } catch (err: any) {
      setError(err.message || "Ocurrió un error inesperado.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="flex-1 flex items-center justify-center p-4 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-slate-800 via-slate-900 to-slate-950"
      id="login_portal"
    >
      <motion.div
        initial={{ opacity: 0, y: 30 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5 }}
        className="w-full max-w-md bg-slate-900/80 backdrop-blur-xl border border-slate-800 p-8 rounded-3xl shadow-2xl"
      >
        <div className="text-center mb-8">
          <div className="w-16 h-16 bg-gradient-to-tr from-amber-500 to-orange-400 rounded-2xl flex items-center justify-center mx-auto mb-4 shadow-lg shadow-amber-500/20">
            <FileText className="w-9 h-9 text-slate-950" />
          </div>
          <h1 className="text-3xl font-bold tracking-tight text-white mb-2">PSV FormOCR</h1>
          <p className="text-slate-400 text-sm">Extractor del Estudio Socioeconómico Laboral a Word (.docx)</p>
        </div>

        <div className="grid grid-cols-2 gap-2 mb-6 bg-slate-950/60 p-1 rounded-xl border border-slate-800">
          <button
            type="button"
            onClick={() => { setMode("login"); setError(""); }}
            className={`py-2.5 rounded-lg text-sm font-semibold transition cursor-pointer ${
              mode === "login" ? "bg-amber-500 text-slate-950" : "text-slate-400 hover:text-slate-200"
            }`}
          >
            Iniciar Sesión
          </button>
          <button
            type="button"
            onClick={() => { setMode("signup"); setError(""); }}
            className={`py-2.5 rounded-lg text-sm font-semibold transition cursor-pointer ${
              mode === "signup" ? "bg-amber-500 text-slate-950" : "text-slate-400 hover:text-slate-200"
            }`}
          >
            Crear Cuenta
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5">
          <AnimatePresence mode="popLayout">
            {mode === "signup" && (
              <motion.div
                key="name-field"
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
                exit={{ opacity: 0, height: 0 }}
              >
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2">
                  Nombre completo
                </label>
                <div className="relative">
                  <span className="absolute inset-y-0 left-0 flex items-center pl-3.5 text-slate-500">
                    <UserIcon className="w-4 h-4" />
                  </span>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Ej. Juan Pérez"
                    className="w-full pl-10 pr-4 py-3 bg-slate-950/50 border border-slate-800 rounded-xl focus:border-amber-500 focus:outline-none focus:ring-1 focus:ring-amber-500 text-slate-100 transition text-sm"
                  />
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2">
              Correo Electrónico
            </label>
            <div className="relative">
              <span className="absolute inset-y-0 left-0 flex items-center pl-3.5 text-slate-500">
                <Mail className="w-4 h-4" />
              </span>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="evaluador@psvasesores.com"
                required
                className="w-full pl-10 pr-4 py-3 bg-slate-950/50 border border-slate-800 rounded-xl focus:border-amber-500 focus:outline-none focus:ring-1 focus:ring-amber-500 text-slate-100 transition text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2">
              Contraseña
            </label>
            <div className="relative">
              <span className="absolute inset-y-0 left-0 flex items-center pl-3.5 text-slate-500">
                <Lock className="w-4 h-4" />
              </span>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                required
                minLength={6}
                className="w-full pl-10 pr-4 py-3 bg-slate-950/50 border border-slate-800 rounded-xl focus:border-amber-500 focus:outline-none focus:ring-1 focus:ring-amber-500 text-slate-100 transition text-sm"
              />
            </div>
          </div>

          {error && (
            <div className="flex items-center gap-2 text-red-400 bg-red-950/40 border border-red-900 p-3.5 rounded-xl text-xs">
              <AlertCircle className="w-4 h-4 flex-shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full bg-gradient-to-r from-amber-500 to-orange-400 hover:from-amber-400 hover:to-orange-300 text-slate-950 font-bold py-3.5 px-4 rounded-xl shadow-lg hover:shadow-amber-500/20 active:scale-[0.98] transition flex items-center justify-center gap-2 text-sm mt-2 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
          >
            {loading ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : mode === "login" ? (
              <LogIn className="w-4 h-4" />
            ) : (
              <UserPlus className="w-4 h-4" />
            )}
            {loading ? "Procesando..." : mode === "login" ? "Iniciar Sesión" : "Crear mi cuenta"}
          </button>
        </form>

        <p className="text-center text-[11px] text-slate-500 mt-6 leading-relaxed">
          Tu cuenta se crea con rol de <span className="text-slate-300 font-semibold">Evaluador</span>. Un administrador
          puede otorgarte permisos de <span className="text-slate-300 font-semibold">Administrador</span> desde Supabase.
        </p>
      </motion.div>
    </div>
  );
}
