const axios = require('axios');
const { parse } = require('csv-parse/sync');

class GoogleSheetsService {
  /**
   * Helper to extract Sheet ID from full Google Sheet URL or ID string
   */
  static extractSheetId(input) {
    if (!input) return '';
    const match = input.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
    return match ? match[1] : input.trim();
  }

  /**
   * Fetch sheet contents as matrix of rows & key-value objects
   */
  static async fetchSheetData(sheetIdOrUrl, sheetName = '') {
    const sheetId = this.extractSheetId(sheetIdOrUrl);
    if (!sheetId) {
      throw new Error('Invalid Google Sheet ID or URL provided.');
    }

    let csvUrl = `https://docs.google.com/spreadsheets/d/${sheetId}/gviz/tq?tqx=out:csv`;
    if (sheetName) {
      csvUrl += `&sheet=${encodeURIComponent(sheetName)}`;
    }

    try {
      const response = await axios.get(csvUrl, {
        timeout: 12000,
        headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)' }
      });

      const csvContent = response.data;
      if (typeof csvContent !== 'string' || csvContent.includes('<!DOCTYPE html>')) {
        throw new Error('Google Sheet is not accessible. Make sure access is set to "Anyone with the link can view".');
      }

      // Parse CSV matrix
      const rawMatrix = parse(csvContent, {
        skip_empty_lines: false,
        relax_column_count: true
      });

      if (!rawMatrix || rawMatrix.length === 0) {
        return { headers: [], rows: [], matrix: [] };
      }

      const headers = rawMatrix[0].map((h, i) => (h ? String(h).trim() : `Column_${i + 1}`));
      const dataRows = [];

      for (let i = 1; i < rawMatrix.length; i++) {
        const rowValues = rawMatrix[i];
        // Skip completely empty trailing rows
        const isEmpty = rowValues.every(val => !val || String(val).trim() === '');
        if (isEmpty && i === rawMatrix.length - 1) continue;

        const rowObj = {};
        headers.forEach((header, colIdx) => {
          rowObj[header] = rowValues[colIdx] !== undefined ? String(rowValues[colIdx]).trim() : '';
        });

        dataRows.push({
          rowIndex: i + 1, // 1-indexed row number matching sheet
          data: rowObj,
          raw: rowValues
        });
      }

      return {
        sheetId,
        headers,
        rows: dataRows,
        rawMatrix
      };
    } catch (err) {
      if (err.response && err.response.status === 404) {
        throw new Error('Google Sheet not found. Please check your Sheet ID.');
      }
      throw new Error(`Failed to fetch Google Sheet: ${err.message}`);
    }
  }
}

module.exports = GoogleSheetsService;
