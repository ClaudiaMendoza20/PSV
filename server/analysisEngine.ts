import { GoogleGenAI, Type } from "@google/genai";
import sharp from "sharp";

// ----------------------------------------------------------------------------
// Módulo interno de análisis de documentos. Aislado del resto del backend a
// propósito: toda la configuración del motor de análisis vive únicamente aquí.
// ----------------------------------------------------------------------------

let aiInstance: GoogleGenAI | null = null;
function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("Falta configurar la clave del motor de análisis en tu archivo .env.");
  }
  if (!aiInstance) {
    aiInstance = new GoogleGenAI({ apiKey });
  }
  return aiInstance;
}

/**
 * Comprime/reescala cada imagen antes de analizarla.
 * Reduce el consumo (tokens/costo) de forma notable sin perder legibilidad del texto
 * manuscrito o impreso del formulario.
 */
async function compressImage(base64Input: string): Promise<{ mimeType: string; data: string }> {
  const match = base64Input.match(/^data:(image\/[a-zA-Z0-9.-]+);base64,(.+)$/);
  const raw = match ? match[2] : base64Input;
  const buffer = Buffer.from(raw, "base64");

  const compressed = await sharp(buffer)
    .rotate()
    .resize({ width: 1600, height: 1600, fit: "inside", withoutEnlargement: true })
    .jpeg({ quality: 82, mozjpeg: true })
    .toBuffer();

  return { mimeType: "image/jpeg", data: compressed.toString("base64") };
}

// Reintenta con backoff exponencial y cae a un segundo modelo si el primero está saturado
async function generateWithRetryAndFallback(ai: GoogleGenAI, params: any, maxRetries = 3, initialDelayMs = 1500) {
  const modelsToTry = ["gemini-3.5-flash", "gemini-3.1-flash-lite"];
  let lastError: any = null;

  for (const model of modelsToTry) {
    let delay = initialDelayMs;
    for (let attempt = 1; attempt <= maxRetries; attempt++) {
      try {
        return await ai.models.generateContent({ ...params, model });
      } catch (err: any) {
        lastError = err;
        const errStr = String(err.message || err);
        const errStatus = err.status || (err.error && err.error.code);
        const isUnavailable =
          errStatus === 503 || errStatus === 429 ||
          errStr.includes("503") || errStr.includes("UNAVAILABLE") ||
          errStr.includes("high demand") || errStr.includes("Resource exhausted") || errStr.includes("temporary");

        if (isUnavailable && attempt < maxRetries) {
          await new Promise((r) => setTimeout(r, delay));
          delay *= 2;
        } else {
          break;
        }
      }
    }
  }
  throw lastError || new Error("El servicio de análisis no pudo procesar la solicitud.");
}

const SYSTEM_PROMPT = `Eres un sistema experto decodificador de formularios, analizador sintáctico y herramienta OCR avanzada de extracción de datos.
Tu tarea es analizar detalladamente las imágenes del documento proporcionado, que corresponde al "ESTUDIO SOCIOECONÓMICO LABORAL".

*** RESILIENCIA ANTE IMÁGENES IMPERFECTAS (JPEG / FOTOS DE CELULAR) ***
Las imágenes proporcionadas son capturas en formato JPEG tomadas frecuentemente con cámaras de teléfonos móviles bajo condiciones del mundo real. Debes ser extremadamente tolerante y hábil con las siguientes imperfecciones:
1. ESCRITURA MANUSCRITA (LETRA A MANO): Muchos de los campos y tablas están llenados con bolígrafo/pluma. Realiza una decodificación de escritura cursiva o de molde con alta tolerancia.
2. TACHADURAS Y CORRECCIONES: Si un dato manuscrito fue tachado o corregido, extrae el dato final corregido (ignora la tachadura).
3. CONTRASTE Y SOMBRAS: Las fotos pueden tener sombras de manos o celulares, baja iluminación o distorsión de color. Ignora las sombras y extrae las palabras de forma clara.
4. INCLINACIÓN (SKEW) Y ARREGLO DE PERSPECTIVA: Los documentos pueden estar girados, rotados, doblados o arrugados. Reconstruye mentalmente la estructura de la cuadrícula o las tablas del formulario basándote en los títulos de columna.
5. CONTEXTUALIZACIÓN INTELIGENTE: Si una palabra está ligeramente borrosa u obstruida, dedúcela inteligentemente de su contexto. Por ejemplo, si ves "Tijua_a" en ciudad y "Baja Ca_ifornia" en estado, rellena "Tijuana" y "Baja California" de forma correcta.

Debes extraer con precisión toda la información manuscrita u impresa, rellenando el formato estructurado JSON de manera exhaustiva. Si alguna celda o campo está totalmente vacío o es imposible de leer en la imagen, devuélvelo como una cadena vacía (""). No inventes datos que no existan, pero reconstruye con criterio los existentes.

Instrucciones por Sección del Documento:
1. Encabezado general: Extrae la fecha, empresa solicitada, puesto y resultado.
2. DATOS DEL EMPLEADO: Nombre, Dirección, C.P., Ciudad y Estado, Teléfonos, Fecha y Lugar de Nacimiento, Edad, Tiempo de radicar, Motivo de Cambio, R.F.C., C.U.R.P., NSS, Estado Civil y Religión.
3. DOCUMENTACIÓN: Identificación, acta de nacimiento, acta de matrimonio, licencia, cartilla militar, crédito Infonavit, pasaporte/Visa, AFORE.
4. DATOS FAMILIARES: Integrantes que viven con el empleado, dependientes económicos, y familiares directos que NO viven con el candidato.
5. VIVIENDA: Propietario, tiempo de vivir ahí, tipo de inmueble, distribución, clase social, tipo de zona y observaciones.
6. ECONÓMICOS: Ingresos mensuales, egresos por rubro, créditos y patrimonio familiar.
7. MÉDICOS: Estatura, peso, señas particulares, cirugías, accidentes, enfermedades, medicamentos, consumo de tabaco/alcohol.
8. ESCOLAR: Último grado, institución, años cursados, carrera, si estudia actualmente, motivo de abandono y metas.
9. SOCIO-CULTURALES: Actividades cotidianas, asociaciones, lectura, esparcimiento, planes, deporte, experiencia y expectativas.
10. REFERENCIAS PERSONALES: Tabla completa (nombre, edad, ocupación, dirección, teléfono, opinión, etc.).
11. TRAYECTORIA LABORAL: Empleos anteriores (empresa, puesto, funciones, fechas, sueldos, motivo de salida).
12. ENTREVISTA: Si se encontró en casa, si intervino un familiar, periodos de inactividad, etc.
13. METADATOS: Estima el tiempo que tardaría un transcriptor humano vs. el tiempo real de análisis (campo tiempoEstimadoAnalisis, ej: '12 segundos (Humano: 25 min)').`;

const RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    fecha: { type: Type.STRING },
    empresaSolicitada: { type: Type.STRING },
    puesto: { type: Type.STRING },
    resultado: { type: Type.STRING },

    nombre: { type: Type.STRING },
    direccion: { type: Type.STRING },
    cp: { type: Type.STRING },
    ciudadEstado: { type: Type.STRING },
    telefonoCasa: { type: Type.STRING },
    telefonoCelular: { type: Type.STRING },
    telefonoRecados: { type: Type.STRING },
    fechaNac: { type: Type.STRING },
    lugarNacimiento: { type: Type.STRING },
    edad: { type: Type.STRING },
    tiempoRadicarCiudad: { type: Type.STRING },
    motivoCambio: { type: Type.STRING },
    rfc: { type: Type.STRING },
    curp: { type: Type.STRING },
    nss: { type: Type.STRING },
    estadoCivil: { type: Type.STRING },
    religion: { type: Type.STRING },

    identificacionTipo: { type: Type.STRING },
    identificacionNumero: { type: Type.STRING },
    actaNacimiento: { type: Type.STRING },
    actaMatrimonio: { type: Type.STRING },
    licenciaNumero: { type: Type.STRING },
    licenciaTipo: { type: Type.STRING },
    licenciaVencimiento: { type: Type.STRING },
    cartillaMilitar: { type: Type.STRING },
    creditoInfonavit: { type: Type.STRING },
    pasaporteVisa: { type: Type.STRING },
    afore: { type: Type.STRING },

    personasHabitan: { type: Type.STRING },
    integrantes: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          nombre: { type: Type.STRING },
          parentesco: { type: Type.STRING },
          edad: { type: Type.STRING },
          ocupacion: { type: Type.STRING }
        }
      }
    },
    dependientes: { type: Type.STRING },
    familiaresNoViven: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          nombre: { type: Type.STRING },
          parentesco: { type: Type.STRING },
          edad: { type: Type.STRING },
          ocupacion: { type: Type.STRING },
          telefono: { type: Type.STRING },
          lugarResidencia: { type: Type.STRING }
        }
      }
    },

    propietario: { type: Type.STRING },
    tiempoVivirDomicilio: { type: Type.STRING },
    tipoInmueble: { type: Type.STRING },
    adquisicion: { type: Type.STRING },
    distribucion: { type: Type.STRING },
    claseSocial: { type: Type.STRING },
    tipoZona: { type: Type.STRING },
    observacionesVivienda: { type: Type.STRING },

    ingresos: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          nombre: { type: Type.STRING },
          ocupacion: { type: Type.STRING },
          empresa: { type: Type.STRING },
          salario: { type: Type.STRING }
        }
      }
    },
    totalIngresos: { type: Type.STRING },
    egresos: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          concepto: { type: Type.STRING },
          importe: { type: Type.STRING }
        }
      }
    },
    totalEgresos: { type: Type.STRING },
    creditos: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          institucion: { type: Type.STRING },
          tipoCredito: { type: Type.STRING },
          saldoActual: { type: Type.STRING },
          pagoMensual: { type: Type.STRING },
          importeAtrasado: { type: Type.STRING }
        }
      }
    },
    patrimonio: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          tipo: { type: Type.STRING },
          descripcion: { type: Type.STRING },
          valor: { type: Type.STRING }
        }
      }
    },

    descripcionFisica: { type: Type.STRING },
    estaturaPeso: { type: Type.STRING },
    senasParticulares: { type: Type.STRING },
    cirugiasRecientes: { type: Type.STRING },
    accidentes: { type: Type.STRING },
    enfermedadesGraves: { type: Type.STRING },
    medicamentos: { type: Type.STRING },
    consumoTabaco: { type: Type.STRING },
    consumoAlcohol: { type: Type.STRING },
    serviciosMedicosFamilia: { type: Type.STRING },
    frecuenciaAsistenciaMedico: { type: Type.STRING },

    ultimoGrado: { type: Type.STRING },
    estudiaActualmente: { type: Type.STRING },
    horarioEscolar: { type: Type.STRING },
    institucion: { type: Type.STRING },
    anosCursados: { type: Type.STRING },
    carrera: { type: Type.STRING },
    ciudadEscuela: { type: Type.STRING },
    motivoAbandono: { type: Type.STRING },
    carreraDeseaEstudiar: { type: Type.STRING },

    actividadesCotidianas: { type: Type.STRING },
    asociacionesPertenece: { type: Type.STRING },
    programasTvMusica: { type: Type.STRING },
    lecturaAcostumbrada: { type: Type.STRING },
    lugaresEsparcimiento: { type: Type.STRING },
    planesFuturo: { type: Type.STRING },
    deporteActividad: { type: Type.STRING },
    comiteSindical: { type: Type.STRING },
    reunionesAmistades: { type: Type.STRING },
    experienciaLaboralResumen: { type: Type.STRING },
    expectativaContratado: { type: Type.STRING },

    referencias: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          nombre: { type: Type.STRING },
          edad: { type: Type.STRING },
          ocupacion: { type: Type.STRING },
          direccion: { type: Type.STRING },
          telefono: { type: Type.STRING },
          comoConocio: { type: Type.STRING },
          tiempoConocerlo: { type: Type.STRING },
          empleosPuestosSabe: { type: Type.STRING },
          opinionGeneral: { type: Type.STRING },
          viciosSabe: { type: Type.STRING },
          problemasLegales: { type: Type.STRING },
          loRecomiendaPorque: { type: Type.STRING }
        }
      }
    },

    trayectoria: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          empresa: { type: Type.STRING },
          direccion: { type: Type.STRING },
          giro: { type: Type.STRING },
          telefono: { type: Type.STRING },
          puesto: { type: Type.STRING },
          funciones: { type: Type.STRING },
          fechaIngreso: { type: Type.STRING },
          fechaBaja: { type: Type.STRING },
          sueldo: { type: Type.STRING },
          personalCargo: { type: Type.STRING },
          horario: { type: Type.STRING },
          prestaciones: { type: Type.STRING },
          tipoTrabajador: { type: Type.STRING },
          jefeInmediato: { type: Type.STRING },
          motivoSalida: { type: Type.STRING },
          calificacionDesempeno: { type: Type.STRING },
          contactoEmpresa: { type: Type.STRING },
          observaciones: { type: Type.STRING }
        }
      }
    },

    seEncontroCandidatoCasa: { type: Type.STRING },
    intervinoFamiliar: { type: Type.STRING },
    periodosInactividad: { type: Type.STRING },
    comoSolventoNecesidades: { type: Type.STRING },
    empresasDondeAplico: { type: Type.STRING },
    experienciaPuesto: { type: Type.STRING },
    interesPuesto: { type: Type.STRING },
    motivacion: { type: Type.STRING },
    honestidad: { type: Type.STRING },
    condicionesTrabajo: { type: Type.STRING },

    observacionesGenerales: { type: Type.STRING },
    confidenceScore: { type: Type.STRING },
    idiomaDetectado: { type: Type.STRING },
    tiempoEstimadoAnalisis: { type: Type.STRING }
  },
  required: ["nombre", "fecha", "empresaSolicitada", "puesto", "resultado"]
};

// Función interna: recibe imágenes + instrucciones y devuelve el JSON estructurado.
// La llama server.ts directamente (misma app, mismo proceso, sin red de por medio).
export async function analyzeDocumentImages(images: any[], customPrompt?: string) {
  if (!images || !Array.isArray(images) || images.length === 0) {
    throw new Error("Debe proporcionar al menos una imagen.");
  }

  const imageParts = await Promise.all(
    images.map(async (img: any) => {
      const dataUrl = typeof img === "string" ? img : (img?.data ?? "");
      const { mimeType, data } = await compressImage(dataUrl);
      return { inlineData: { mimeType, data } };
    })
  );

  const userPromptText = customPrompt
    ? `Realiza la extracción OCR del Estudio Socioeconómico Laboral aplicando además estas instrucciones del usuario: "${customPrompt}"`
    : "Analiza el Estudio Socioeconómico Laboral adjunto y rellena el JSON estructurado con precisión milimétrica.";

  const response = await generateWithRetryAndFallback(getAiClient(), {
    contents: { parts: [...imageParts, { text: userPromptText }] },
    config: {
      systemInstruction: SYSTEM_PROMPT,
      responseMimeType: "application/json",
      responseSchema: RESPONSE_SCHEMA,
    },
  });

  const rawText = response.text;
  if (!rawText) throw new Error("No se recibió respuesta del motor de análisis.");

  return JSON.parse(rawText);
}
