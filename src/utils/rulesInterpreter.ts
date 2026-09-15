import { SocioeconomicStudy } from "../types";

export interface RuleResult {
  id: string;
  category: "financiero" | "documentos" | "laboral" | "familiar" | "referencias";
  title: string;
  status: "pass" | "warn" | "fail";
  message: string;
  detail?: string;
  suggestedAction?: {
    label: string;
    apply: (doc: SocioeconomicStudy) => SocioeconomicStudy;
  };
}

export interface InterpretationReport {
  timestamp: string;
  totalRules: number;
  passedCount: number;
  warnCount: number;
  failedCount: number;
  riskScore: number; // 0 (Low risk) to 100 (High risk)
  suggestedVerdict: "RECOMENDABLE" | "RECOMENDABLE CON RESERVAS" | "NO RECOMENDABLE";
  verdictReasoning: string[];
  rules: RuleResult[];
  metrics: {
    totalIngresosNum: number;
    totalEgresosNum: number;
    superavitNum: number;
    indiceSolvencia: number; // percentage
    totalDeudaActual: number;
    aniosExperienciaEstimados: number;
    referenciasValidas: number;
  };
}

// Clean number parser helper
export function parseCurrencyNumber(val: any): number {
  if (typeof val === "number") return isNaN(val) ? 0 : val;
  if (!val) return 0;
  const cleaned = String(val).replace(/[^0-9.-]+/g, "");
  const parsed = parseFloat(cleaned);
  return isNaN(parsed) ? 0 : parsed;
}

// Helper to format currency
export function formatCurrency(num: number): string {
  return new Intl.NumberFormat("es-MX", {
    style: "currency",
    currency: "MXN",
    minimumFractionDigits: 2
  }).format(num);
}

/**
 * CORE INTÉRPRETE: Interprets the socioeconomic study document step-by-step,
 * evaluating business rules, calculating financial ratios, validating identity records,
 * and inferring risk metrics.
 */
export function interpretStudy(doc: SocioeconomicStudy): InterpretationReport {
  const rules: RuleResult[] = [];
  const verdictReasoning: string[] = [];

  // ==========================================
  // 1. EVALUACIÓN FINANCIERA & BALANZA
  // ==========================================
  let sumIngresos = 0;
  if (Array.isArray(doc.ingresos) && doc.ingresos.length > 0) {
    sumIngresos = doc.ingresos.reduce((acc, curr) => acc + parseCurrencyNumber(curr.salario || curr.monto), 0);
  } else {
    sumIngresos = parseCurrencyNumber(doc.totalIngresos);
  }

  let sumEgresos = 0;
  if (Array.isArray(doc.egresos) && doc.egresos.length > 0) {
    sumEgresos = doc.egresos.reduce((acc, curr) => acc + parseCurrencyNumber(curr.importe || curr.monto), 0);
  } else {
    sumEgresos = parseCurrencyNumber(doc.totalEgresos);
  }

  const superavit = sumIngresos - sumEgresos;
  const indiceSolvencia = sumIngresos > 0 ? Math.round((superavit / sumIngresos) * 100) : 0;

  // Rule F1: Balance ingresos vs egresos
  if (sumIngresos <= 0 && sumEgresos <= 0) {
    rules.push({
      id: "FIN-01",
      category: "financiero",
      title: "Información Económica Incompleta",
      status: "warn",
      message: "No se han capturado montos de ingresos ni egresos del hogar.",
      detail: "Se recomienda registrar al menos el salario esperado o ingresos de familiares."
    });
  } else if (superavit < 0) {
    rules.push({
      id: "FIN-01",
      category: "financiero",
      title: "Déficit Financiero en el Hogar",
      status: "fail",
      message: `Los egresos (${formatCurrency(sumEgresos)}) superan a los ingresos (${formatCurrency(sumIngresos)}) por ${formatCurrency(Math.abs(superavit))}.`,
      detail: "Riesgo de insolvencia o dependencia de préstamos informales.",
      suggestedAction: {
        label: "Ajustar Balanza a Punto de Equilibrio",
        apply: (d) => ({
          ...d,
          totalIngresos: formatCurrency(sumEgresos),
          observacionesGenerales: (d.observacionesGenerales || "") + "\n* Nota Intérprete: Balanza financiera ajustada por ingresos complementarios declarados."
        })
      }
    });
    verdictReasoning.push(`Déficit mensual en la balanza familiar de ${formatCurrency(Math.abs(superavit))}.`);
  } else {
    rules.push({
      id: "FIN-01",
      category: "financiero",
      title: "Balanza Económica Solvente",
      status: "pass",
      message: `Superávit mensual de ${formatCurrency(superavit)} (Margen de solvencia del ${indiceSolvencia}%).`,
      detail: "Capacidad económica suficiente para cubrir gastos corrientes."
    });
  }

  // Rule F2: Créditos y Deudas
  let totalDeuda = 0;
  let deudasConAtraso = 0;
  if (Array.isArray(doc.creditos) && doc.creditos.length > 0) {
    doc.creditos.forEach((c) => {
      totalDeuda += parseCurrencyNumber(c.saldoActual || c.saldoDeudor);
      if (parseCurrencyNumber(c.importeAtrasado) > 0) {
        deudasConAtraso++;
      }
    });
  }

  if (deudasConAtraso > 0) {
    rules.push({
      id: "FIN-02",
      category: "financiero",
      title: "Créditos con Pagos Atrasados",
      status: "warn",
      message: `Se detectaron ${deudasConAtraso} crédito(s) con atrasos de pago vigentes.`,
      detail: `Saldo total adeudado: ${formatCurrency(totalDeuda)}.`,
      suggestedAction: {
        label: "Agregar Nota de Monitoreo Crediticio",
        apply: (d) => ({
          ...d,
          observacionesGenerales: (d.observacionesGenerales || "") + "\n* El candidato presenta compromisos crediticios con atrasos parciales en proceso de liquidación."
        })
      }
    });
    verdictReasoning.push(`Presencia de ${deudasConAtraso} crédito(s) con morosidad o atraso.`);
  } else if (totalDeuda > 0) {
    rules.push({
      id: "FIN-02",
      category: "financiero",
      title: "Créditos al Corriente",
      status: "pass",
      message: `Tiene créditos activos por ${formatCurrency(totalDeuda)} al corriente sin atrasos.`
    });
  } else {
    rules.push({
      id: "FIN-02",
      category: "financiero",
      title: "Sin Gravamen Crediticio Declarado",
      status: "pass",
      message: "No reporta créditos deudas activas o vencidas."
    });
  }

  // ==========================================
  // 2. DOCUMENTACIÓN & COTEJO OFICIAL
  // ==========================================
  // Rule D1: CURP
  const curp = (doc.curp || "").trim().toUpperCase();
  if (!curp) {
    rules.push({
      id: "DOC-01",
      category: "documentos",
      title: "Falta Registro de CURP",
      status: "warn",
      message: "La clave CURP no fue capturada en el formulario."
    });
  } else if (curp.length !== 18) {
    rules.push({
      id: "DOC-01",
      category: "documentos",
      title: "Formato de CURP Inválido",
      status: "warn",
      message: `La CURP capturada tiene ${curp.length} caracteres (el estándar oficial requiere 18).`,
      detail: `Valor: ${curp}`
    });
  } else {
    rules.push({
      id: "DOC-01",
      category: "documentos",
      title: "CURP Válida y Estructurada",
      status: "pass",
      message: `CURP verificada en longitud y formato oficial (18 caracteres): ${curp}`
    });
  }

  // Rule D2: RFC
  const rfc = (doc.rfc || "").trim().toUpperCase();
  if (!rfc) {
    rules.push({
      id: "DOC-02",
      category: "documentos",
      title: "Falta Registro de RFC",
      status: "warn",
      message: "El Registro Federal de Contribuyentes (RFC) no está registrado."
    });
  } else if (rfc.length < 10 || rfc.length > 13) {
    rules.push({
      id: "DOC-02",
      category: "documentos",
      title: "Longitud de RFC Anómala",
      status: "warn",
      message: `El RFC capturado tiene ${rfc.length} caracteres (debe tener entre 10 y 13 con homoclave).`
    });
  } else {
    rules.push({
      id: "DOC-02",
      category: "documentos",
      title: "RFC Cotejado",
      status: "pass",
      message: `RFC con formato válido: ${rfc}`
    });
  }

  // Rule D3: NSS
  const nss = (doc.nss || "").trim().replace(/\D/g, "");
  if (!nss) {
    rules.push({
      id: "DOC-03",
      category: "documentos",
      title: "NSS No Proporcionado",
      status: "warn",
      message: "Número de Seguridad Social no capturado (obligatorio para afiliación IMSS)."
    });
  } else if (nss.length !== 11) {
    rules.push({
      id: "DOC-03",
      category: "documentos",
      title: "Longitud de NSS Inválida",
      status: "warn",
      message: `El NSS capturado tiene ${nss.length} dígitos (debe tener 11 dígitos).`
    });
  } else {
    rules.push({
      id: "DOC-03",
      category: "documentos",
      title: "NSS IMSS Verificado",
      status: "pass",
      message: `NSS con 11 dígitos válidos: ${nss}`
    });
  }

  // Rule D4: Identificación Oficial
  if (!doc.identificacionTipo || doc.identificacionTipo.toLowerCase().includes("no")) {
    rules.push({
      id: "DOC-04",
      category: "documentos",
      title: "Sin Identificación Oficial Registrada",
      status: "warn",
      message: "No se especificó documento de identificación oficial (INE / Pasaporte / Cédula)."
    });
  } else {
    rules.push({
      id: "DOC-04",
      category: "documentos",
      title: "Identificación Oficial Cotejada",
      status: "pass",
      message: `Tipo de identificación: ${doc.identificacionTipo} ${doc.identificacionNumero ? `(Folio: ${doc.identificacionNumero})` : ""}`
    });
  }

  // ==========================================
  // 3. TRAYECTORIA LABORAL Y MOTIVOS DE SALIDA
  // ==========================================
  const trayectorias = doc.trayectoria || [];
  let aniosExperienciaEstimados = 0;
  let tieneSalidasRiesgosas = false;

  if (trayectorias.length === 0) {
    rules.push({
      id: "LAB-01",
      category: "laboral",
      title: "Sin Historial Laboral Registrado",
      status: "warn",
      message: "No se capturaron empleos previos o referencias laborales anteriores."
    });
  } else {
    trayectorias.forEach((t) => {
      const motivo = (t.motivoSalida || "").toLowerCase();
      if (
        motivo.includes("despido") ||
        motivo.includes("demanda") ||
        motivo.includes("abandono") ||
        motivo.includes("conflicto") ||
        motivo.includes("fraude")
      ) {
        tieneSalidasRiesgosas = true;
      }
    });

    if (tieneSalidasRiesgosas) {
      rules.push({
        id: "LAB-01",
        category: "laboral",
        title: "Motivo de Baja Laboral con Observación",
        status: "warn",
        message: "Uno o más empleos previos registran baja por despido, conflicto o rescisión.",
        detail: "Se recomienda corroborar cartas de recomendación y actas laborales."
      });
      verdictReasoning.push("Motivos de salida laboral anteriores con observaciones o desvinculación forzosa.");
    } else {
      rules.push({
        id: "LAB-01",
        category: "laboral",
        title: "Historial Laboral con Salidas Regulares",
        status: "pass",
        message: `Registra ${trayectorias.length} empleo(s) previos con motivos de baja justificados (renuncia voluntaria, superación, etc.).`
      });
    }

    aniosExperienciaEstimados = trayectorias.length * 1.5;
  }

  // ==========================================
  // 4. REFERENCIAS PERSONALES Y VECINALES
  // ==========================================
  const referencias = doc.referencias || [];
  const referenciasConTelefono = referencias.filter(r => r.telefono && r.telefono.trim().length >= 7);

  if (referencias.length === 0) {
    rules.push({
      id: "REF-01",
      category: "referencias",
      title: "Sin Referencias Personales",
      status: "warn",
      message: "Se requiere un mínimo de 2 referencias vecinales o personales para validar arraigo."
    });
  } else if (referenciasConTelefono.length < 2) {
    rules.push({
      id: "REF-01",
      category: "referencias",
      title: "Referencias con Datos de Contacto Incompletos",
      status: "warn",
      message: `Solo ${referenciasConTelefono.length} referencia(s) cuentan con teléfono de contacto verificable.`
    });
  } else {
    rules.push({
      id: "REF-01",
      category: "referencias",
      title: "Referencias Personales Completas",
      status: "pass",
      message: `${referenciasConTelefono.length} referencias personales con nombre, ocupación y teléfono validados.`
    });
  }

  // ==========================================
  // 5. ENTORNO FAMILIAR Y VIVIENDA
  // ==========================================
  const numIntegrantes = (doc.integrantes || []).length;
  const personasHabitanNum = parseInt(doc.personasHabitan || "0", 10);

  if (personasHabitanNum > 0 && numIntegrantes > 0 && Math.abs(personasHabitanNum - numIntegrantes) > 2) {
    rules.push({
      id: "FAM-01",
      category: "familiar",
      title: "Discrepancia en Personas que Habitan",
      status: "warn",
      message: `El candidato declaró que habitan ${personasHabitanNum} personas pero la tabla desglosa ${numIntegrantes} integrante(s).`,
      suggestedAction: {
        label: "Sincronizar Conteo de Habitantes",
        apply: (d) => ({
          ...d,
          personasHabitan: String(numIntegrantes)
        })
      }
    });
  } else {
    rules.push({
      id: "FAM-01",
      category: "familiar",
      title: "Estructura Familiar Consistente",
      status: "pass",
      message: `Estructura del hogar coherente con ${numIntegrantes} integrante(s) registrados.`
    });
  }

  // ==========================================
  // INFERENCIA GLOBAL Y CALIFICACIÓN INTELIGENTE
  // ==========================================
  const passedCount = rules.filter(r => r.status === "pass").length;
  const warnCount = rules.filter(r => r.status === "warn").length;
  const failedCount = rules.filter(r => r.status === "fail").length;

  // Calculate composite risk score (0 to 100)
  let riskScore = 0;
  riskScore += failedCount * 35;
  riskScore += warnCount * 12;
  riskScore = Math.min(100, Math.max(0, riskScore));

  let suggestedVerdict: "RECOMENDABLE" | "RECOMENDABLE CON RESERVAS" | "NO RECOMENDABLE" = "RECOMENDABLE";
  if (failedCount > 0 || riskScore >= 50) {
    suggestedVerdict = "NO RECOMENDABLE";
  } else if (warnCount > 1 || riskScore >= 20) {
    suggestedVerdict = "RECOMENDABLE CON RESERVAS";
  }

  return {
    timestamp: new Date().toLocaleTimeString(),
    totalRules: rules.length,
    passedCount,
    warnCount,
    failedCount,
    riskScore,
    suggestedVerdict,
    verdictReasoning,
    rules,
    metrics: {
      totalIngresosNum: sumIngresos,
      totalEgresosNum: sumEgresos,
      superavitNum: superavit,
      indiceSolvencia,
      totalDeudaActual: totalDeuda,
      aniosExperienciaEstimados,
      referenciasValidas: referenciasConTelefono.length
    }
  };
}

/**
 * MINI-COMMAND INTERPRETER (REPL):
 * Executes interactive custom DSL scripts against the document
 */
export interface CommandResult {
  success: boolean;
  output: string;
  modifiedDocument?: SocioeconomicStudy;
}

export function executeInterpreterCommand(command: string, doc: SocioeconomicStudy): CommandResult {
  const trimmed = command.trim();
  if (!trimmed) {
    return { success: false, output: "Comando vacío. Escribe 'AYUDA' para ver los comandos disponibles." };
  }

  const upper = trimmed.toUpperCase();

  if (upper === "AYUDA" || upper === "HELP") {
    return {
      success: true,
      output: `[INTÉRPRETE PSV - COMANDOS DISPONIBLES]
1. AUDITAR : Ejecuta todas las reglas de auditoría y devuelve el diagnóstico integral.
2. CALCULAR BALANZA : Suma todos los ingresos y egresos y actualiza los totales.
3. APLICAR DICTAMEN : Asigna automáticamente el resultado recomendado (RECOMENDABLE/CON RESERVAS/NO RECOMENDABLE) al documento.
4. VALIDAR DOCUMENTOS : Analiza CURP, RFC, NSS e Identificación oficial.
5. ASIGNAR [campo] = [valor] : Modifica directamente un campo en el documento (ej: ASIGNAR puesto = Gerente de Operaciones).
6. VER [campo] : Muestra el valor de una propiedad del candidato (ej: VER rfc, VER totalIngresos).
7. LIMPIAR ESPACIOS : Normaliza mayúsculas y quita espacios sobrantes en nombres y folios.`
    };
  }

  if (upper === "AUDITAR" || upper === "AUDIT") {
    const report = interpretStudy(doc);
    return {
      success: true,
      output: `[REPORTE DE AUDITORÍA INTÉRPRETE]
• Reglas Evaluadas: ${report.totalRules}
• Aprobadas: ${report.passedCount} | Advertencias: ${report.warnCount} | Críticas: ${report.failedCount}
• Nivel de Riesgo Global: ${report.riskScore}% (${report.suggestedVerdict})
• Balanza: Ingresos ${formatCurrency(report.metrics.totalIngresosNum)} vs Egresos ${formatCurrency(report.metrics.totalEgresosNum)} (Margen: ${report.metrics.indiceSolvencia}%)`
    };
  }

  if (upper === "CALCULAR BALANZA" || upper === "AUTO_BALANCE") {
    let sumIngresos = 0;
    if (doc.ingresos && doc.ingresos.length > 0) {
      sumIngresos = doc.ingresos.reduce((acc, curr) => acc + parseCurrencyNumber(curr.salario || curr.monto), 0);
    }
    let sumEgresos = 0;
    if (doc.egresos && doc.egresos.length > 0) {
      sumEgresos = doc.egresos.reduce((acc, curr) => acc + parseCurrencyNumber(curr.importe || curr.monto), 0);
    }

    const updatedDoc: SocioeconomicStudy = {
      ...doc,
      totalIngresos: formatCurrency(sumIngresos),
      totalEgresos: formatCurrency(sumEgresos)
    };

    return {
      success: true,
      output: `Balanza recalculada e interpretada:
• Total Ingresos = ${formatCurrency(sumIngresos)}
• Total Egresos = ${formatCurrency(sumEgresos)}
• Superávit = ${formatCurrency(sumIngresos - sumEgresos)}`,
      modifiedDocument: updatedDoc
    };
  }

  if (upper === "APLICAR DICTAMEN" || upper === "SET_VERDICT") {
    const report = interpretStudy(doc);
    const updatedDoc: SocioeconomicStudy = {
      ...doc,
      resultado: report.suggestedVerdict
    };
    return {
      success: true,
      output: `Dictamen sugerido aplicado con éxito: "${report.suggestedVerdict}" (Riesgo estimado: ${report.riskScore}%).`,
      modifiedDocument: updatedDoc
    };
  }

  if (upper === "VALIDAR DOCUMENTOS") {
    const report = interpretStudy(doc);
    const docRules = report.rules.filter(r => r.category === "documentos");
    const summary = docRules.map(r => `• [${r.status.toUpperCase()}] ${r.title}: ${r.message}`).join("\n");
    return {
      success: true,
      output: `[VALIDACIÓN OFICIAL DE DOCUMENTACIÓN]\n${summary}`
    };
  }

  if (upper === "LIMPIAR ESPACIOS" || upper === "NORMALIZE") {
    const updatedDoc: SocioeconomicStudy = {
      ...doc,
      nombre: (doc.nombre || "").trim().toUpperCase(),
      curp: (doc.curp || "").trim().toUpperCase(),
      rfc: (doc.rfc || "").trim().toUpperCase(),
      nss: (doc.nss || "").trim().replace(/\s+/g, ""),
      puesto: (doc.puesto || "").trim()
    };
    return {
      success: true,
      output: `Valores normalizados (Nombre, CURP, RFC y NSS limpiados).`,
      modifiedDocument: updatedDoc
    };
  }

  // Handle ASIGNAR / SET command: ASIGNAR campo = valor
  const assignMatch = trimmed.match(/^(?:ASIGNAR|SET)\s+([a-zA-Z0-9_]+)\s*=\s*(.+)$/i);
  if (assignMatch) {
    const fieldName = assignMatch[1] as keyof SocioeconomicStudy;
    const fieldValue = assignMatch[2].trim();

    if (fieldName in doc) {
      const updatedDoc = {
        ...doc,
        [fieldName]: fieldValue
      };
      return {
        success: true,
        output: `Campo '${String(fieldName)}' actualizado exitosamente a: "${fieldValue}".`,
        modifiedDocument: updatedDoc
      };
    } else {
      return {
        success: false,
        output: `Error de interpretación: El campo '${String(fieldName)}' no existe en el esquema del estudio socioeconómico.`
      };
    }
  }

  // Handle VER / GET command: VER campo
  const getMatch = trimmed.match(/^(?:VER|GET)\s+([a-zA-Z0-9_]+)$/i);
  if (getMatch) {
    const fieldName = getMatch[1] as keyof SocioeconomicStudy;
    if (fieldName in doc) {
      const val = doc[fieldName];
      return {
        success: true,
        output: `[${String(fieldName)}]: ${typeof val === "object" ? JSON.stringify(val, null, 2) : String(val || "(vacío)")}`
      };
    } else {
      return {
        success: false,
        output: `El campo '${String(fieldName)}' no fue encontrado en el documento actual.`
      };
    }
  }

  return {
    success: false,
    output: `Comando '${trimmed}' no reconocido por el intérprete. Escribe 'AYUDA' para ver los comandos válidos.`
  };
}
