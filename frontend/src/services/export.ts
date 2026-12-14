import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import type { AnalyzeResponse } from "../types/analysis";

export function exportReportAsJson(report: AnalyzeResponse): void {
  const payload = JSON.stringify(report, null, 2);
  const blob = new Blob([payload], { type: "application/json;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `codesentry-${report.filename}-${report.analysis_id.slice(0, 8)}.json`;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}

export function exportReportAsPdf(report: AnalyzeResponse): void {
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const pageWidth = doc.internal.pageSize.getWidth();

  // Header band (deep navy)
  doc.setFillColor(16, 42, 67);
  doc.rect(0, 0, pageWidth, 28, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(16);
  doc.text("CodeSentry Analysis Report", 14, 13);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9.5);
  doc.text("Write Better. Build Safer. — Static Quality & Security Assessment", 14, 20);

  // Metadata summary
  doc.setTextColor(15, 23, 42);
  doc.setFontSize(10);
  const formattedDate = new Date(report.timestamp).toLocaleString();
  doc.text(`File: ${report.filename}`, 14, 38);
  doc.text(`Language: ${report.language.toUpperCase()}`, 14, 44);
  doc.text(`Analyzed: ${formattedDate}`, 14, 50);
  doc.text(`Status: ${report.status.toUpperCase()}`, 14, 56);

  // Score box
  doc.setDrawColor(203, 213, 225);
  doc.setFillColor(248, 250, 252);
  doc.roundedRect(pageWidth - 64, 33, 50, 26, 2, 2, "FD");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(18);
  doc.text(`${report.quality_score.score}/100`, pageWidth - 39, 45, { align: "center" });
  doc.setFontSize(9.5);
  doc.setTextColor(71, 85, 105);
  doc.text(`Grade ${report.quality_score.grade}`, pageWidth - 39, 53, { align: "center" });

  // Summary counts table
  doc.setTextColor(15, 23, 42);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.text("Findings Summary", 14, 68);

  autoTable(doc, {
    startY: 71,
    head: [["Total", "Critical", "High", "Medium", "Low", "Info"]],
    body: [
      [
        String(report.summary.total_findings),
        String(report.summary.critical),
        String(report.summary.high),
        String(report.summary.medium),
        String(report.summary.low),
        String(report.summary.info),
      ],
    ],
    theme: "grid",
    headStyles: { fillColor: [16, 42, 67], textColor: 255, fontSize: 9 },
    bodyStyles: { fontSize: 9, halign: "center" },
    margin: { left: 14, right: 14 },
  });

  // Findings table
  const afterSummaryY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 90;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.text("Detailed Findings", 14, afterSummaryY + 10);

  if (report.findings.length === 0) {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9.5);
    doc.text("No static analysis findings were reported by active analyzers.", 14, afterSummaryY + 17);
  } else {
    autoTable(doc, {
      startY: afterSummaryY + 13,
      head: [["Severity", "Rule ID", "Line", "Source", "Title & Recommendation"]],
      body: report.findings.map((f) => [
        f.severity,
        f.rule_id,
        String(f.line),
        f.is_heuristic ? `${f.analyzer_source} (heuristic)` : f.analyzer_source,
        `${f.title}\nFix: ${f.recommendation}`,
      ]),
      theme: "striped",
      headStyles: { fillColor: [16, 42, 67], textColor: 255, fontSize: 8.5 },
      bodyStyles: { fontSize: 8, cellPadding: 2.5 },
      columnStyles: {
        0: { cellWidth: 18 },
        1: { cellWidth: 28 },
        2: { cellWidth: 12, halign: "center" },
        3: { cellWidth: 28 },
        4: { cellWidth: "auto" },
      },
      margin: { left: 14, right: 14 },
    });
  }

  // Analyzer coverage & limitations
  const afterFindingsY =
    (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? afterSummaryY + 24;
  let cursorY = afterFindingsY + 10;
  if (cursorY > 250) {
    doc.addPage();
    cursorY = 20;
  }

  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.text("Analyzer Coverage & Limitations", 14, cursorY);

  autoTable(doc, {
    startY: cursorY + 3,
    head: [["Analyzer", "Status", "Findings", "Notes"]],
    body: report.analyzer_details.map((t) => [
      t.tool,
      t.status,
      String(t.findings_count),
      t.notes || (t.version ? `v${t.version}` : "Executed"),
    ]),
    theme: "grid",
    headStyles: { fillColor: [51, 78, 104], textColor: 255, fontSize: 8.5 },
    bodyStyles: { fontSize: 8 },
    margin: { left: 14, right: 14 },
  });

  const finalY =
    (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? cursorY + 30;
  if (finalY < 270) {
    doc.setFont("helvetica", "italic");
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    const wrappedDisclaimer = doc.splitTextToSize(report.disclaimer, pageWidth - 28);
    doc.text(wrappedDisclaimer, 14, finalY + 8);
  }

  doc.save(`codesentry-${report.filename}-${report.analysis_id.slice(0, 8)}.pdf`);
}
