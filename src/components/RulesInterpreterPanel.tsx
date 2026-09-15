import React, { useState, useMemo, useRef, useEffect } from "react";
import { 
  Terminal, Play, CheckCircle2, AlertTriangle, XCircle, Sparkles, 
  RefreshCw, Cpu, Zap, ArrowRight, ShieldCheck, DollarSign, 
  FileText, Briefcase, Users, HelpCircle, Check, Wrench
} from "lucide-react";
import { SocioeconomicStudy } from "../types";
import { 
  interpretStudy, 
  executeInterpreterCommand, 
  formatCurrency, 
  InterpretationReport, 
  RuleResult 
} from "../utils/rulesInterpreter";

interface RulesInterpreterPanelProps {
  document: SocioeconomicStudy;
  onUpdateDocument: (doc: SocioeconomicStudy) => void;
  onNavigateToTab?: (tabName: string) => void;
}

export default function RulesInterpreterPanel({
  document,
  onUpdateDocument,
  onNavigateToTab
}: RulesInterpreterPanelProps) {
  // Live interpretation report
  const report: InterpretationReport = useMemo(() => {
    return interpretStudy(document);
  }, [document]);

  // Terminal REPL states
  const [commandInput, setCommandInput] = useState("");
  const [commandHistory, setCommandHistory] = useState<Array<{ text: string; output: string; success: boolean; time: string }>>([
    {
      text: "INICIALIZAR_MOTOR_INTERPRETE",
      output: "Motor de reglas e inferencia PSV v2.4 inicializado. Estado: LISTO.\nEscribe 'AYUDA' para ver los comandos disponibles.",
      success: true,
      time: new Date().toLocaleTimeString()
    }
  ]);

  const [activeCategory, setActiveCategory] = useState<string>("todas");
  const terminalEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    terminalEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [commandHistory]);

  const handleRunCommand = (cmdToRun?: string) => {
    const text = (cmdToRun !== undefined ? cmdToRun : commandInput).trim();
    if (!text) return;

    const result = executeInterpreterCommand(text, document);
    const newEntry = {
      text,
      output: result.output,
      success: result.success,
      time: new Date().toLocaleTimeString()
    };

    setCommandHistory(prev => [...prev, newEntry]);
    if (cmdToRun === undefined) setCommandInput("");

    if (result.modifiedDocument) {
      onUpdateDocument(result.modifiedDocument);
    }
  };

  const filteredRules = useMemo(() => {
    if (activeCategory === "todas") return report.rules;
    return report.rules.filter(r => r.category === activeCategory);
  }, [report.rules, activeCategory]);

  const applySuggestedAction = (rule: RuleResult) => {
    if (rule.suggestedAction) {
      const updated = rule.suggestedAction.apply(document);
      onUpdateDocument(updated);
      setCommandHistory(prev => [
        ...prev,
        {
          text: `ACCION_REGLA [${rule.id}]: ${rule.suggestedAction?.label}`,
          output: `Regla ${rule.id} resuelta automáticamente y aplicada al documento.`,
          success: true,
          time: new Date().toLocaleTimeString()
        }
      ]);
    }
  };

  const applyVerdictDirectly = () => {
    onUpdateDocument({
      ...document,
      resultado: report.suggestedVerdict
    });
    setCommandHistory(prev => [
      ...prev,
      {
        text: `APLICAR_DICTAMEN -> ${report.suggestedVerdict}`,
        output: `El dictamen de auditoría "${report.suggestedVerdict}" fue asignado como resultado oficial del estudio.`,
        success: true,
        time: new Date().toLocaleTimeString()
      }
    ]);
  };

  const autoRecalculateBalance = () => {
    handleRunCommand("CALCULAR BALANZA");
  };

  return (
    <div className="space-y-6 text-slate-200">
      
      {/* HEADER HERO OF THE INTERPRETER */}
      <div className="bg-gradient-to-r from-slate-900 via-indigo-950/40 to-slate-900 border border-indigo-500/30 rounded-2xl p-5 shadow-xl relative overflow-hidden">
        <div className="absolute top-0 right-0 w-64 h-64 bg-indigo-500/5 rounded-full blur-3xl pointer-events-none"></div>
        
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 relative z-10">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span className="px-2.5 py-0.5 rounded-md bg-indigo-500/20 text-indigo-400 font-mono text-[10px] font-bold uppercase tracking-wider border border-indigo-500/30 flex items-center gap-1.5">
                <Cpu className="w-3 h-3 text-indigo-400" />
                Motor Intérprete en Vivo
              </span>
              <span className="text-slate-500 text-xs font-mono">• Evaluando en tiempo real</span>
            </div>
            <h3 className="text-lg font-extrabold text-white tracking-tight flex items-center gap-2">
              Intérprete de Reglas & Diagnóstico Socioeconómico
            </h3>
            <p className="text-xs text-slate-400 max-w-2xl mt-1 leading-relaxed">
              El intérprete evalúa las reglas de negocio, ratios financieros de solvencia, estándares de documentación y congruencia laboral sobre el candidato actual.
            </p>
          </div>

          {/* QUICK EXECUTION ACTIONS */}
          <div className="flex flex-wrap gap-2 w-full md:w-auto shrink-0">
            <button
              onClick={() => handleRunCommand("AUDITAR")}
              className="bg-indigo-600 hover:bg-indigo-500 text-white font-bold px-3 py-1.5 rounded-lg text-xs flex items-center gap-1.5 transition cursor-pointer shadow-lg shadow-indigo-950/40"
              title="Ejecutar auditoría de reglas completa"
            >
              <Zap className="w-3.5 h-3.5" />
              Re-Interpretar Estudio
            </button>
            <button
              onClick={autoRecalculateBalance}
              className="bg-slate-800 hover:bg-slate-700 text-emerald-400 border border-emerald-500/30 font-bold px-3 py-1.5 rounded-lg text-xs flex items-center gap-1.5 transition cursor-pointer"
              title="Suma matemática automática de ingresos y egresos"
            >
              <DollarSign className="w-3.5 h-3.5" />
              Calcular Balanza
            </button>
          </div>
        </div>

        {/* METRIC BADGES STRIP */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-5 pt-4 border-t border-slate-800/80">
          <div className="bg-slate-950/60 p-3 rounded-xl border border-slate-800/80">
            <div className="text-[10px] text-slate-400 uppercase font-mono tracking-wider font-bold">Nivel de Riesgo</div>
            <div className="flex items-center gap-2 mt-1">
              <div className={`text-base font-extrabold font-mono ${
                report.riskScore <= 25 ? "text-emerald-400" : report.riskScore <= 55 ? "text-amber-400" : "text-rose-400"
              }`}>
                {report.riskScore}%
              </div>
              <span className={`text-[10px] px-1.5 py-0.5 rounded font-bold uppercase ${
                report.riskScore <= 25 ? "bg-emerald-500/20 text-emerald-300" : report.riskScore <= 55 ? "bg-amber-500/20 text-amber-300" : "bg-rose-500/20 text-rose-300"
              }`}>
                {report.riskScore <= 25 ? "Bajo" : report.riskScore <= 55 ? "Medio" : "Alto"}
              </span>
            </div>
          </div>

          <div className="bg-slate-950/60 p-3 rounded-xl border border-slate-800/80">
            <div className="text-[10px] text-slate-400 uppercase font-mono tracking-wider font-bold">Margen Solvencia</div>
            <div className="flex items-center gap-2 mt-1">
              <div className={`text-base font-extrabold font-mono ${report.metrics.superavitNum >= 0 ? "text-emerald-400" : "text-rose-400"}`}>
                {report.metrics.indiceSolvencia}%
              </div>
              <span className="text-[10px] text-slate-400 font-mono">
                ({formatCurrency(report.metrics.superavitNum)})
              </span>
            </div>
          </div>

          <div className="bg-slate-950/60 p-3 rounded-xl border border-slate-800/80">
            <div className="text-[10px] text-slate-400 uppercase font-mono tracking-wider font-bold">Reglas Evaluadas</div>
            <div className="flex items-center gap-2 mt-1">
              <div className="text-base font-extrabold text-white font-mono">{report.totalRules}</div>
              <div className="flex gap-1 text-[10px] font-mono">
                <span className="text-emerald-400 font-bold">{report.passedCount}✓</span>
                <span className="text-amber-400 font-bold">{report.warnCount}⚠</span>
                {report.failedCount > 0 && <span className="text-rose-400 font-bold">{report.failedCount}✗</span>}
              </div>
            </div>
          </div>

          <div className="bg-slate-950/60 p-3 rounded-xl border border-slate-800/80">
            <div className="text-[10px] text-slate-400 uppercase font-mono tracking-wider font-bold">Dictamen Inferido</div>
            <div className="flex items-center justify-between gap-1 mt-1">
              <span className={`text-xs font-black uppercase truncate ${
                report.suggestedVerdict === "RECOMENDABLE" ? "text-emerald-400" : report.suggestedVerdict === "RECOMENDABLE CON RESERVAS" ? "text-amber-400" : "text-rose-400"
              }`}>
                {report.suggestedVerdict}
              </span>
              {document.resultado !== report.suggestedVerdict && (
                <button
                  onClick={applyVerdictDirectly}
                  className="px-1.5 py-0.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded text-[9px] font-bold transition cursor-pointer"
                  title="Actualizar el dictamen del estudio con la sugerencia del intérprete"
                >
                  Aplicar
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* TWO COLUMNS: RULES AUDIT ENGINE + LIVE INTERPRETER REPL TERMINAL */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        
        {/* LEFT COLUMN: DIAGNOSTIC RULES AUDIT */}
        <div className="lg:col-span-7 space-y-4">
          <div className="flex items-center justify-between">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-300 flex items-center gap-2 font-mono">
              <ShieldCheck className="w-4 h-4 text-indigo-400" />
              Reglas de Negocio & Auditoría
            </h4>
            
            {/* Category tabs */}
            <div className="flex gap-1 bg-slate-900 p-1 rounded-lg border border-slate-800 text-[10px] font-mono">
              {["todas", "financiero", "documentos", "laboral", "referencias", "familiar"].map((cat) => (
                <button
                  key={cat}
                  onClick={() => setActiveCategory(cat)}
                  className={`px-2 py-1 rounded capitalize transition cursor-pointer ${
                    activeCategory === cat ? "bg-indigo-600 text-white font-bold" : "text-slate-400 hover:text-slate-200"
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>

          {/* RULES LIST */}
          <div className="space-y-3">
            {filteredRules.map((rule) => (
              <div 
                key={rule.id}
                className={`p-4 rounded-xl border transition text-xs space-y-2 ${
                  rule.status === "pass" 
                    ? "bg-slate-900/60 border-slate-800" 
                    : rule.status === "warn" 
                    ? "bg-amber-950/20 border-amber-500/30" 
                    : "bg-rose-950/20 border-rose-500/40"
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-2.5">
                    {rule.status === "pass" ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                    ) : rule.status === "warn" ? (
                      <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                    ) : (
                      <XCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                    )}
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-[10px] text-slate-500 font-bold">{rule.id}</span>
                        <h5 className="font-bold text-slate-200">{rule.title}</h5>
                      </div>
                      <p className="text-slate-300 mt-1 leading-relaxed text-[11px]">{rule.message}</p>
                      {rule.detail && (
                        <p className="text-[10px] text-slate-400 mt-1 italic font-mono">{rule.detail}</p>
                      )}
                    </div>
                  </div>

                  <span className={`px-2 py-0.5 rounded text-[9px] font-bold uppercase shrink-0 font-mono ${
                    rule.status === "pass" ? "bg-emerald-500/20 text-emerald-300" : rule.status === "warn" ? "bg-amber-500/20 text-amber-300" : "bg-rose-500/20 text-rose-300"
                  }`}>
                    {rule.status === "pass" ? "Aprobado" : rule.status === "warn" ? "Alerta" : "Crítico"}
                  </span>
                </div>

                {/* Quick Auto-Fix Action if available */}
                {rule.suggestedAction && (
                  <div className="pt-2 border-t border-slate-800/60 flex justify-end">
                    <button
                      onClick={() => applySuggestedAction(rule)}
                      className="bg-indigo-600/80 hover:bg-indigo-600 text-white font-bold px-2.5 py-1 rounded text-[10px] flex items-center gap-1.5 transition cursor-pointer shadow"
                    >
                      <Wrench className="w-3 h-3" />
                      {rule.suggestedAction.label}
                    </button>
                  </div>
                )}
              </div>
            ))}

            {filteredRules.length === 0 && (
              <div className="p-8 text-center bg-slate-900/40 border border-slate-800 rounded-xl text-slate-500 text-xs">
                No hay reglas en la categoría seleccionada.
              </div>
            )}
          </div>
        </div>

        {/* RIGHT COLUMN: INTERACTIVE CONSOLE / REPL */}
        <div className="lg:col-span-5 space-y-4">
          <div className="flex items-center justify-between">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-300 flex items-center gap-2 font-mono">
              <Terminal className="w-4 h-4 text-emerald-400" />
              Consola Intérprete REPL
            </h4>
            <span className="text-[10px] text-slate-500 font-mono">Intérprete v2.4 Activo</span>
          </div>

          <div className="bg-slate-950 border border-slate-800 rounded-2xl p-4 shadow-xl flex flex-col h-[460px]">
            
            {/* TERMINAL OUTPUT SCREEN */}
            <div className="flex-1 overflow-y-auto space-y-3 font-mono text-[11px] pr-2 scrollbar-thin">
              {commandHistory.map((item, idx) => (
                <div key={idx} className="space-y-1">
                  <div className="flex items-center gap-2 text-slate-500 text-[10px]">
                    <span className="text-indigo-400 font-bold">&gt;</span>
                    <span className="text-amber-300 font-bold">{item.text}</span>
                    <span className="text-slate-600 ml-auto">{item.time}</span>
                  </div>
                  <div className={`p-2.5 rounded-lg whitespace-pre-wrap leading-relaxed ${
                    item.success ? "bg-slate-900/80 text-emerald-300/90 border border-slate-800/80" : "bg-rose-950/40 text-rose-300 border border-rose-900/40"
                  }`}>
                    {item.output}
                  </div>
                </div>
              ))}
              <div ref={terminalEndRef} />
            </div>

            {/* QUICK PRESET SCRIPT SHORTCUTS */}
            <div className="pt-3 border-t border-slate-800/80 mb-3 flex flex-wrap gap-1.5 text-[10px] font-mono">
              <span className="text-slate-500 text-[9px] uppercase font-bold self-center mr-1">Preajustes:</span>
              <button
                onClick={() => handleRunCommand("AUDITAR")}
                className="px-2 py-0.5 bg-slate-900 hover:bg-slate-800 text-slate-300 rounded border border-slate-800 transition cursor-pointer"
              >
                AUDITAR
              </button>
              <button
                onClick={() => handleRunCommand("CALCULAR BALANZA")}
                className="px-2 py-0.5 bg-slate-900 hover:bg-slate-800 text-slate-300 rounded border border-slate-800 transition cursor-pointer"
              >
                CALCULAR BALANZA
              </button>
              <button
                onClick={() => handleRunCommand("APLICAR DICTAMEN")}
                className="px-2 py-0.5 bg-slate-900 hover:bg-slate-800 text-slate-300 rounded border border-slate-800 transition cursor-pointer"
              >
                APLICAR DICTAMEN
              </button>
              <button
                onClick={() => handleRunCommand("LIMPIAR ESPACIOS")}
                className="px-2 py-0.5 bg-slate-900 hover:bg-slate-800 text-slate-300 rounded border border-slate-800 transition cursor-pointer"
              >
                LIMPIAR
              </button>
              <button
                onClick={() => handleRunCommand("AYUDA")}
                className="px-2 py-0.5 bg-slate-900 hover:bg-slate-800 text-slate-300 rounded border border-slate-800 transition cursor-pointer"
              >
                AYUDA
              </button>
            </div>

            {/* COMMAND INPUT */}
            <div className="flex gap-2 items-center">
              <div className="relative flex-1">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-indigo-400 font-mono font-bold text-xs">&gt;</span>
                <input
                  type="text"
                  value={commandInput}
                  onChange={(e) => setCommandInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") handleRunCommand();
                  }}
                  placeholder="Escribe comando (ej: AUDITAR, ASIGNAR puesto = Gerente)..."
                  className="w-full bg-slate-900 border border-slate-700/80 rounded-xl pl-7 pr-3 py-2 text-xs font-mono text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500 shadow-inner"
                />
              </div>
              <button
                onClick={() => handleRunCommand()}
                className="bg-indigo-600 hover:bg-indigo-500 text-white font-bold p-2 rounded-xl transition cursor-pointer shadow-lg shadow-indigo-950/40"
                title="Ejecutar comando en el intérprete"
              >
                <Play className="w-4 h-4 fill-white" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
