// Reads the benchmark workbook's price rows with exceljs. Finds the sheet
// whose header row has "Project type" and "Firm" (the "Price Data" sheet),
// and returns each row from that column onward.
import ExcelJS from 'exceljs';

export async function readPriceRows(buffer) {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buffer);
  const sheets = [wb.getWorksheet('Price Data'), ...wb.worksheets].filter(Boolean);
  for (const ws of sheets) {
    let headerRow = null; let startCol = null;
    ws.eachRow((row, n) => {
      if (headerRow) return;
      const vals = row.values; // 1-based
      for (let c = 1; c < vals.length; c++) {
        if (String(vals[c] ?? '').trim() === 'Project type' && String(vals[c + 1] ?? '').trim() === 'Firm') { headerRow = n; startCol = c; return; }
      }
    });
    if (!headerRow) continue;
    const rows = [];
    ws.eachRow((row, n) => {
      if (n <= headerRow) return;
      const v = [];
      for (let c = startCol; c < startCol + 9; c++) v.push(row.getCell(c).value);
      rows.push(v);
    });
    return { sheet: ws.name, rows };
  }
  return { sheet: null, rows: [] };
}
