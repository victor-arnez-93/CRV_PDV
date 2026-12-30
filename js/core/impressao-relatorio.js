// Modelo único de PDF do sistema: Relatórios e Histórico de ações usam este mesmo layout.
window.crvImprimirRelatorio = function ({ titulo, conteudo, tipo = titulo, filtros = "", empresa = "", janela, avisar }) {
  janela = janela || window.open("", "_blank");
  if (!janela) {
    avisar?.("O navegador bloqueou a janela de impressão.");
    return;
  }

  const escapar = valor => {
    const div = document.createElement("div");
    div.textContent = String(valor ?? "");
    return div.innerHTML;
  };

  janela.document.open();
  janela.document.write(`
    <html>
    <head>
      <meta charset="UTF-8">
      <title>${escapar(titulo)}_${escapar(empresa)}_crv_pdv</title>

      <style>
        @page {
          size: A4;
          margin: 14mm;
        }

        * {
          box-sizing: border-box;
        }

        body {
          font-family: Arial, Helvetica, sans-serif;
          color: #111;
          margin: 0;
          padding: 0;
          background: #fff;
          font-size: 12px;
          line-height: 1.45;
        }

        .logo {
          text-align: center;
          margin-bottom: 14px;
        }

        .logo img {
          height: 64px;
          max-width: 180px;
          object-fit: contain;
        }

        h1 {
          text-align: center;
          font-size: 20px;
          margin: 0;
          letter-spacing: 0.04em;
          text-transform: uppercase;
        }

        .subtitulo {
          text-align: center;
          font-size: 12px;
          color: #555;
          margin-top: 4px;
          margin-bottom: 22px;
        }

        .subtitulo span {
          display: block;
        }

        h2 {
          font-size: 14px;
          margin: 22px 0 8px;
          padding-bottom: 5px;
          border-bottom: 1px solid #999;
          text-transform: uppercase;
        }

        .resumo {
          display: grid;
          grid-template-columns: repeat(2, 1fr);
          gap: 8px;
          margin-bottom: 14px;
        }

        .box {
          border: 1px solid #cfcfcf;
          padding: 10px;
          border-radius: 6px;
        }

        .label,
        .box small {
          display: block;
          color: #555;
          font-size: 11px;
          text-transform: uppercase;
          margin-bottom: 3px;
        }

        .valor,
        .box strong {
          display: block;
          margin-top: 0;
          font-size: 17px;
          font-weight: bold;
        }

        p {
          text-align: justify;
          margin: 8px 0;
        }

        table {
          width: 100%;
          border-collapse: collapse;
          margin-top: 8px;
          page-break-inside: auto;
        }

        th {
          background: #f1f1f1;
          border: 1px solid #cfcfcf;
          padding: 7px;
          text-align: left;
          font-size: 11px;
          text-transform: uppercase;
        }

        td {
          border: 1px solid #d8d8d8;
          padding: 7px;
          font-size: 11px;
          vertical-align: top;
        }

        tr {
          page-break-inside: avoid;
        }

        .right {
          text-align: right;
        }

        .footer {
          margin-top: 28px;
          padding-top: 10px;
          border-top: 1px solid #ccc;
          text-align: center;
          font-size: 10px;
          color: #666;
        }

        /* A folha é uma tabela só para o espaço do rodapé se repetir em cada página. */
        .folha,
        .folha > tbody > tr > td,
        .folha > tfoot > tr > td {
          margin: 0;
          padding: 0;
          border: 0;
          font-size: inherit;
        }

        .folha > tbody > tr {
          page-break-inside: auto;
        }

        @media print {
          .folha > tfoot > tr > td {
            height: 12mm;
          }

          .footer {
            position: fixed;
            left: 0;
            right: 0;
            bottom: 0;
            margin: 0;
            padding-top: 2mm;
            background: #fff;
          }
        }
      </style>
    </head>

    <body>
      <table class="folha">
      <tfoot><tr><td></td></tr></tfoot>
      <tbody><tr><td>
      <div class="logo">
        <img src="assets/logo1.png">
      </div>

      <h1>${escapar(titulo)}</h1>

      <div class="subtitulo">
        <span><strong>Tipo de relatório:</strong> ${escapar(tipo)}</span>
        <span><strong>Filtros aplicados:</strong> ${escapar(filtros)} • Gerado em ${new Date().toLocaleString("pt-BR")}</span>
      </div>

      ${conteudo}
      </td></tr></tbody>
      </table>

      <div class="footer">
        CRV PDV • Relatório gerado automaticamente pelo sistema
      </div>
    </body>
    </html>
  `);
  janela.onload = () => {
    janela.focus();
    janela.print();
  };
  janela.document.close();
};
