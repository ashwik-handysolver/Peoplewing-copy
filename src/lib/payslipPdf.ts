import { createRoot } from "react-dom/client";
import { createElement } from "react";
import html2canvas from "html2canvas";
import jsPDF from "jspdf";
import PayslipDocument, { PayslipData, PayslipCompany, PayslipProfile } from "@/components/PayslipDocument";

const MONTHS = ["January","February","March","April","May","June","July","August","September","October","November","December"];

export async function downloadPayslipPdf(payslip: PayslipData, company: PayslipCompany, profile: PayslipProfile) {
  // Off-screen container
  const host = document.createElement("div");
  host.style.position = "fixed";
  host.style.left = "-10000px";
  host.style.top = "0";
  host.style.width = "800px";
  host.style.background = "#ffffff";
  document.body.appendChild(host);

  const root = createRoot(host);
  const renderPromise = new Promise<HTMLDivElement>((resolve) => {
    root.render(
      createElement(PayslipDocument, {
        payslip,
        company,
        profile,
        ref: (el: HTMLDivElement | null) => { if (el) resolve(el); },
      } as any)
    );
  });
  const node = await renderPromise;

  if ((document as any).fonts?.ready) {
    try { await (document as any).fonts.ready; } catch {}
  }

  const styleEl = document.createElement("style");
  styleEl.setAttribute("data-pdf-fix", "1");
  styleEl.textContent = `
    [data-payslip-pdf], [data-payslip-pdf] * {
      letter-spacing: normal !important;
      word-spacing: normal !important;
      font-feature-settings: normal !important;
      font-kerning: none !important;
      font-family: Arial, Helvetica, sans-serif !important;
    }
  `;
  document.head.appendChild(styleEl);
  void node.offsetHeight;

  try {
    const canvas = await html2canvas(node, { scale: 2, backgroundColor: "#ffffff", useCORS: true, letterRendering: true } as any);
    const imgData = canvas.toDataURL("image/png");
    const pdf = new jsPDF("p", "mm", "a4");
    const w = pdf.internal.pageSize.getWidth();
    const h = (canvas.height * w) / canvas.width;
    pdf.addImage(imgData, "PNG", 0, 0, w, h);
    const safeName = (profile.full_name || "Employee").replace(/[^a-z0-9]+/gi, "_");
    pdf.save(`Payslip_${safeName}_${MONTHS[payslip.month - 1]}_${payslip.year}.pdf`);
  } finally {
    styleEl.remove();
    root.unmount();
    host.remove();
  }
}
