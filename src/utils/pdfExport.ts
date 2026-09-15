import jsPDF from "jspdf";
import html2canvas from "html2canvas";
import { SocioeconomicStudy } from "../types";

export interface PDFExportOptions {
  fileName?: string;
  formatStyle?: "clasico" | "ejecutivo" | "minimalista";
}

/**
 * High-fidelity client-side PDF compiler for Socioeconomic Studies.
 * Converts the styled report into a multi-page printable PDF file.
 */
export async function exportToPdf(
  docData: SocioeconomicStudy,
  customName: string,
  formatStyle: "clasico" | "ejecutivo" | "minimalista" = "clasico"
): Promise<void> {
  const finalFileName = customName.toLowerCase().endsWith(".pdf")
    ? customName
    : `${customName.replace(/\.docx$/i, "")}.pdf`;

  // Check if we have an existing print-container in DOM
  const existingPrintEl = document.querySelector(".print-container") as HTMLElement;

  let targetEl: HTMLElement;
  let createdTemp = false;

  if (existingPrintEl) {
    // Clone or temporarily reveal for canvas capture
    targetEl = existingPrintEl.cloneNode(true) as HTMLElement;
    targetEl.style.display = "block";
    targetEl.style.position = "fixed";
    targetEl.style.left = "-9999px";
    targetEl.style.top = "0";
    targetEl.style.width = "800px";
    targetEl.style.background = "#ffffff";
    targetEl.style.zIndex = "-100";
    document.body.appendChild(targetEl);
    createdTemp = true;
  } else {
    // Fallback: create container
    targetEl = document.createElement("div");
    targetEl.className = "p-8 font-sans text-slate-800 bg-white leading-normal space-y-4";
    targetEl.style.position = "fixed";
    targetEl.style.left = "-9999px";
    targetEl.style.top = "0";
    targetEl.style.width = "800px";
    targetEl.innerHTML = `
      <div style="border-bottom: 2px solid #f59e0b; padding-bottom: 12px; margin-bottom: 16px;">
        <h1 style="font-size: 18px; font-weight: bold; color: #1e3a8a;">PSV ASESORES Y CONSULTORES S.C.</h1>
        <h2 style="font-size: 14px; font-weight: bold;">ESTUDIO SOCIOECONÓMICO LABORAL</h2>
        <p style="font-size: 12px; color: #4b5563;">Candidato: ${docData.nombre || "N/A"} | Puesto: ${docData.puesto || "N/A"}</p>
        <p style="font-size: 12px; color: #4b5563;">Empresa: ${docData.empresaSolicitada || "N/A"} | Resultado: ${docData.resultado || "RECOMENDABLE"}</p>
      </div>
      <div style="font-size: 11px; line-height: 1.6;">
        <p><strong>CURP:</strong> ${docData.curp || "N/A"} | <strong>RFC:</strong> ${docData.rfc || "N/A"} | <strong>NSS:</strong> ${docData.nss || "N/A"}</p>
        <p><strong>Total Ingresos:</strong> $${docData.totalIngresos || "0"} | <strong>Total Egresos:</strong> $${docData.totalEgresos || "0"}</p>
        <p><strong>Conclusiones:</strong> ${docData.observacionesGenerales || "Sin observaciones."}</p>
      </div>
    `;
    document.body.appendChild(targetEl);
    createdTemp = true;
  }

  try {
    const canvas = await html2canvas(targetEl, {
      scale: 2,
      useCORS: true,
      logging: false,
      backgroundColor: "#ffffff",
      windowWidth: 800
    });

    const imgData = canvas.toDataURL("image/png");
    const pdf = new jsPDF("p", "mm", "a4");

    const pdfWidth = pdf.internal.pageSize.getWidth();
    const pdfHeight = pdf.internal.pageSize.getHeight();
    const imgWidth = pdfWidth;
    const imgHeight = (canvas.height * pdfWidth) / canvas.width;

    let heightLeft = imgHeight;
    let position = 0;

    pdf.addImage(imgData, "PNG", 0, position, imgWidth, imgHeight);
    heightLeft -= pdfHeight;

    while (heightLeft > 0) {
      position = position - pdfHeight;
      pdf.addPage();
      pdf.addImage(imgData, "PNG", 0, position, imgWidth, imgHeight);
      heightLeft -= pdfHeight;
    }

    pdf.save(finalFileName);
  } finally {
    if (createdTemp && targetEl.parentNode) {
      targetEl.parentNode.removeChild(targetEl);
    }
  }
}
