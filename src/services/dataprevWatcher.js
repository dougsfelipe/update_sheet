const axios = require('axios');
const cheerio = require('cheerio');
const fs = require('fs');
const path = require('path');

class DataprevWatcher {
  constructor(telegramService, dataDir = path.join(__dirname, '../../data')) {
    this.telegramService = telegramService;
    this.dataDir = dataDir;
    this.statusFile = path.join(this.dataDir, 'dataprev_status.json');
    
    this.targetCandidate = 'JOSE FRANCISCO GOMES';
    this.targetUrl = 'https://www.dataprev.gov.br/conheca-dataprev-faca-parte-da-dataprev-concursos/situacao-concursados/2024?field_candidato_value=JOSE%20FRANCISCO%20GOMES&field_cargo_value=&field_perfil_value=DESENVOLVIMENTO%20DE%20SOFTWARE&field_lotacao_value=NATAL&field_cadastro_reserva_value=&field_inscricao_value=&field_cpf_value=&op-concurso=Pesquisar';
    this.page2Url = 'https://www.dataprev.gov.br/conheca-dataprev-faca-parte-da-dataprev-concursos/situacao-concursados/2024?field_candidato_value=&field_cargo_value=&field_perfil_value=DESENVOLVIMENTO%20DE%20SOFTWARE&field_lotacao_value=NATAL&field_cadastro_reserva_value=&field_inscricao_value=&field_cpf_value=&op-concurso=Pesquisar&page=2';

    this.lastCheckTime = null;
    this.lastStatus = 'Idle';
    this.lastCandidateStatus = this.loadSavedStatus();
  }

  loadSavedStatus() {
    if (fs.existsSync(this.statusFile)) {
      try {
        const raw = fs.readFileSync(this.statusFile, 'utf8');
        const parsed = JSON.parse(raw);
        return parsed.status || null;
      } catch (e) {
        return null;
      }
    }
    return null;
  }

  saveStatus(statusData) {
    fs.writeFileSync(this.statusFile, JSON.stringify(statusData, null, 2), 'utf8');
  }

  /**
   * Scrape Dataprev webpage and look for candidate row
   */
  async checkCandidateStatus(candidateName = this.targetCandidate) {
    this.lastCheckTime = new Date().toISOString();
    this.lastStatus = 'Checking Dataprev website...';

    // Try direct candidate query first, then page 2
    const urlsToTry = [
      `https://www.dataprev.gov.br/conheca-dataprev-faca-parte-da-dataprev-concursos/situacao-concursados/2024?field_candidato_value=${encodeURIComponent(candidateName)}&field_cargo_value=&field_perfil_value=DESENVOLVIMENTO%20DE%20SOFTWARE&field_lotacao_value=NATAL&field_cadastro_reserva_value=&field_inscricao_value=&field_cpf_value=&op-concurso=Pesquisar`,
      this.page2Url
    ];

    let foundRecord = null;
    let errorDetails = null;

    for (const url of urlsToTry) {
      try {
        const response = await axios.get(url, {
          timeout: 15000,
          headers: {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
            'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
            'Accept-Language': 'pt-BR,pt;q=0.9,en-US;q=0.8,en;q=0.7'
          }
        });

        const html = response.data;
        foundRecord = this.parseCandidateFromHtml(html, candidateName);

        if (foundRecord) break; // Found candidate!
      } catch (err) {
        errorDetails = err.message;
      }
    }

    if (!foundRecord) {
      this.lastStatus = `Candidate ${candidateName} not found or site error`;
      throw new Error(`Could not find candidate "${candidateName}" on Dataprev page. ${errorDetails || ''}`);
    }

    // Check status logic
    const currentSituacao = foundRecord.situacao.trim();
    const isNotConvocado = currentSituacao.toUpperCase().includes('NÃO CONVOCADO') || currentSituacao.toUpperCase().includes('NAO CONVOCADO');

    const previousStatus = this.lastCandidateStatus;
    this.lastCandidateStatus = currentSituacao;

    const statusRecord = {
      candidate: foundRecord.candidate,
      situacao: currentSituacao,
      cargo: foundRecord.cargo,
      lotacao: foundRecord.lotacao,
      lastChecked: this.lastCheckTime
    };

    this.saveStatus(statusRecord);

    // Alert Condition: If status is NOT "NÃO CONVOCADO" OR if status changed from previous check
    const isStatusChanged = previousStatus && (previousStatus.toUpperCase() !== currentSituacao.toUpperCase());
    const isAlertWorthy = !isNotConvocado || isStatusChanged;

    if (isAlertWorthy) {
      this.lastStatus = `ALERT: Status is "${currentSituacao}"`;

      if (this.telegramService && this.telegramService.isConfigured) {
        await this.sendDataprevAlert(foundRecord, isNotConvocado);
      }

      return {
        alertSent: true,
        candidate: foundRecord.candidate,
        situacao: currentSituacao,
        record: foundRecord
      };
    }

    this.lastStatus = `Checked: Status is "${currentSituacao}" (Normal)`;
    return {
      alertSent: false,
      candidate: foundRecord.candidate,
      situacao: currentSituacao,
      record: foundRecord
    };
  }

  /**
   * Parse HTML table to locate Candidate row and extract columns
   */
  parseCandidateFromHtml(html, candidateName) {
    const $ = cheerio.load(html);
    let result = null;

    // Search tables
    $('table tbody tr, table tr').each((_, row) => {
      const rowText = $(row).text().toUpperCase();
      const searchName = candidateName.toUpperCase();

      if (rowText.includes(searchName)) {
        const cells = $(row).find('td').map((_, td) => $(td).text().trim()).get();

        if (cells.length > 0) {
          // Table columns typically: [Inscrição/CPF, Candidato, Cargo, Perfil, Lotação, Classificação, Situação...]
          let candidateVal = '';
          let situacaoVal = '';
          let cargoVal = '';
          let lotacaoVal = '';

          cells.forEach((val, idx) => {
            if (val.toUpperCase().includes(searchName)) {
              candidateVal = val;
            }
            if (val.toUpperCase().includes('CONVOCADO') || val.toUpperCase().includes('ADMISSÃO') || val.toUpperCase().includes('NÃO') || val.toUpperCase().includes('NAO') || idx === cells.length - 1) {
              situacaoVal = val;
            }
          });

          // Fallback column indexing
          candidateVal = candidateVal || cells[1] || candidateName;
          cargoVal = cells[2] || '';
          lotacaoVal = cells[4] || '';
          situacaoVal = situacaoVal || cells[cells.length - 1] || 'NÃO CONVOCADO';

          result = {
            candidate: candidateVal,
            situacao: situacaoVal,
            cargo: cargoVal,
            lotacao: lotacaoVal,
            allCells: cells
          };
          return false; // Break loop
        }
      }
    });

    return result;
  }

  /**
   * Send formatted Telegram Alert for Dataprev status update
   */
  async sendDataprevAlert(record, isNotConvocado) {
    const alertEmoji = !isNotConvocado ? '🚨🎉' : '🔔';
    const statusHeader = !isNotConvocado 
      ? '<b>CONVOCAÇÃO / ALTERAÇÃO DE STATUS DETECTADA!</b>' 
      : '<b>Atualização na Situação do Concurso Dataprev</b>';

    const message = `
${alertEmoji} ${statusHeader}

👤 <b>Candidato:</b> <code>${escapeHtml(record.candidate)}</code>
📌 <b>Nova Situação:</b> <u><b>${escapeHtml(record.situacao)}</b></u>
💼 <b>Cargo/Perfil:</b> ${escapeHtml(record.cargo || 'Desenvolvimento de Software')}
📍 <b>Lotação:</b> ${escapeHtml(record.lotacao || 'NATAL')}

🕒 <i>Data do Alerta: ${new Date().toLocaleString('pt-BR')}</i>
🔗 <a href="${this.page2Url}">Acessar Página Dataprev</a>
    `.trim();

    return this.telegramService.sendMessage(message);
  }
}

function escapeHtml(text) {
  if (!text) return '';
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

module.exports = DataprevWatcher;
