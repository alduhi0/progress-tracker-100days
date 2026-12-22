async function exportStatsToPdf() {
  const btn = document.getElementById("exportPdfBtn");
  const originalText = btn.textContent;
  btn.disabled = true;
  btn.textContent = "...";

  try {
    const target = document.getElementById("statsCapture");
    const canvas = await html2canvas(target, {
      backgroundColor: cssVar("--bg"),
      scale: 2,
    });
    const imgData = canvas.toDataURL("image/png");

    const { jsPDF } = window.jspdf;
    const pdf = new jsPDF({ orientation: "portrait", unit: "pt", format: "a4", compress: true });

    const pageWidth = pdf.internal.pageSize.getWidth();
    const pageHeight = pdf.internal.pageSize.getHeight();
    const margin = 24;
    const usableWidth = pageWidth - margin * 2;
    const imgHeight = (canvas.height * usableWidth) / canvas.width;

    // the built-in PDF fonts have no Arabic letters, so the heading stays Latin
    pdf.setFontSize(14);
    pdf.text(currentLang === "ar" ? "100 Days" : t("app_title"), margin, margin);

    let renderY = margin + 16;
    let remainingHeight = imgHeight;
    let sourceY = 0;

    if (renderY + imgHeight <= pageHeight - margin) {
      pdf.addImage(imgData, "PNG", margin, renderY, usableWidth, imgHeight);
    } else {
      // paginate tall content across multiple pages
      const scaleFactor = canvas.width / usableWidth;
      while (remainingHeight > 0) {
        const sliceHeightPx = Math.min(
          (pageHeight - renderY - margin) * scaleFactor,
          canvas.height - sourceY
        );
        const sliceCanvas = document.createElement("canvas");
        sliceCanvas.width = canvas.width;
        sliceCanvas.height = sliceHeightPx;
        const sctx = sliceCanvas.getContext("2d");
        sctx.drawImage(canvas, 0, sourceY, canvas.width, sliceHeightPx, 0, 0, canvas.width, sliceHeightPx);
        const sliceImg = sliceCanvas.toDataURL("image/png");
        const sliceHeightPt = sliceHeightPx / scaleFactor;
        pdf.addImage(sliceImg, "PNG", margin, renderY, usableWidth, sliceHeightPt);

        sourceY += sliceHeightPx;
        remainingHeight -= sliceHeightPt;
        if (remainingHeight > 0) {
          pdf.addPage();
          renderY = margin;
        }
      }
    }

    const dateStr = new Date().toISOString().slice(0, 10);
    pdf.save(`progress-report-${dateStr}.pdf`);
  } finally {
    btn.disabled = false;
    btn.textContent = originalText;
  }
}
