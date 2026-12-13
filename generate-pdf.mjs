import fs from 'node:fs'
import { marked } from 'marked'
import pdfMakeModule from 'pdfmake'

const pdfMake = pdfMakeModule.default || pdfMakeModule
const PdfPrinter = pdfMake.PdfPrinter || pdfMakeModule['module.exports']?.PdfPrinter

const markdown = fs.readFileSync('PROJECT_DOCUMENTATION.md', 'utf8')
const tokens = marked.lexer(markdown)

const textStyle = { fontSize: 9.5, lineHeight: 1.25, color: '#252936' }
const content = []

function inlineText(text) {
  return [{ text: String(text).replace(/`([^`]+)`/g, '$1'), font: 'Helvetica' }]
}

function blockTokens(items, level = 0) {
  for (const token of items) {
    if (token.type === 'heading') {
      content.push({ text: token.text, style: `h${Math.min(token.depth, 4)}`, margin: [0, level ? 5 : 10, 0, 5] })
    } else if (token.type === 'paragraph') {
      content.push({ text: inlineText(token.text), ...textStyle, margin: [0, 0, 0, 5] })
    } else if (token.type === 'list') {
      content.push({ ul: token.items.map(item => ({ text: inlineText(item.text), ...textStyle })), margin: [10, 0, 0, 6] })
    } else if (token.type === 'code') {
      content.push({ text: token.text, font: 'Courier', fontSize: 8, fillColor: '#f2f3f7', margin: [0, 2, 0, 7], preserveLeadingSpaces: true })
    } else if (token.type === 'table') {
      const widths = token.header.map(() => '*')
      const tableBody = [
        token.header.map(cell => ({ text: cell.text, bold: true, color: '#ffffff', fillColor: '#323846' })),
        ...token.rows.map(row => row.map(cell => ({ text: cell.text, ...textStyle }))),
      ]
      content.push({ table: { headerRows: 1, widths, body: tableBody }, layout: 'lightHorizontalLines', margin: [0, 3, 0, 8] })
    } else if (token.type === 'hr') {
      content.push({ canvas: [{ type: 'line', x1: 0, y1: 0, x2: 515, y2: 0, lineWidth: 1, lineColor: '#d7dae2' }], margin: [0, 8, 0, 8] })
    } else if (token.type === 'space') {
      // whitespace is represented by document margins
    }
  }
}

blockTokens(tokens)

const fonts = {
  Helvetica: {
    normal: 'Helvetica',
    bold: 'Helvetica-Bold',
    italics: 'Helvetica-Oblique',
    bolditalics: 'Helvetica-BoldOblique',
  },
  Courier: {
    normal: 'Courier',
    bold: 'Courier-Bold',
    italics: 'Courier-Oblique',
    bolditalics: 'Courier-BoldOblique',
  },
}

const printer = new PdfPrinter(fonts)
const docDefinition = {
  pageSize: 'A4',
  pageMargins: [42, 46, 42, 44],
  info: {
    title: 'OPS//MATE Project Documentation',
    author: 'OPS//MATE',
    subject: 'Architecture, implementation, verification, storage, and future roadmap',
  },
  defaultStyle: textStyle,
  styles: {
    h1: { fontSize: 20, bold: true, color: '#171a22', margin: [0, 10, 0, 8] },
    h2: { fontSize: 15, bold: true, color: '#6652d8', margin: [0, 8, 0, 5] },
    h3: { fontSize: 12, bold: true, color: '#343946', margin: [0, 7, 0, 4] },
    h4: { fontSize: 10.5, bold: true, color: '#343946', margin: [0, 5, 0, 3] },
  },
  header: () => ({ text: 'OPS//MATE  /  PROJECT DOCUMENTATION', alignment: 'right', margin: [42, 18, 42, 0], fontSize: 7.5, color: '#7c8291' }),
  footer: (page, count) => ({ text: `${page} / ${count}`, alignment: 'center', margin: [0, 0, 0, 18], fontSize: 8, color: '#858b99' }),
  content,
}

const pdfDoc = printer.createPdfKitDocument(docDefinition)
const out = fs.createWriteStream('OPS-MATE-Project-Documentation.pdf')
pdfDoc.pipe(out)
pdfDoc.end()

await new Promise((resolve, reject) => {
  out.on('finish', resolve)
  out.on('error', reject)
})
