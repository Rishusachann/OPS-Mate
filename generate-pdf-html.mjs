import fs from 'node:fs'
import puppeteer from 'puppeteer'
import { marked } from 'marked'

const markdown = fs.readFileSync('PROJECT_DOCUMENTATION.md', 'utf8')
const body = marked.parse(markdown)

const html = `<!doctype html>
<html><head><meta charset="utf-8"><title>OPS//MATE Project Documentation</title>
<style>
@page { size: A4; margin: 16mm 14mm 18mm 14mm }
body { font-family: Arial, sans-serif; color:#252936; font-size:11pt; line-height:1.45; }
h1 { font-size:24pt; color:#171a22; border-bottom:2px solid #6652d8; padding-bottom:8px; }
h2 { font-size:17pt; color:#6652d8; margin-top:22px; break-after:avoid; }
h3 { font-size:13pt; color:#343946; margin-top:16px; break-after:avoid; }
h4 { font-size:11pt; color:#343946; }
p, li { orphans:3; widows:3 }
ul, ol { padding-left:20px }
code { background:#f0f1f5; padding:1px 4px; border-radius:3px }
pre { background:#11141b; color:#edf0f6; padding:12px; border-radius:5px; white-space:pre-wrap; break-inside:avoid }
table { width:100%; border-collapse:collapse; margin:12px 0; break-inside:avoid }
th { background:#323846; color:white; text-align:left }
th, td { border:1px solid #d7dae2; padding:7px; vertical-align:top }
tr:nth-child(even) td { background:#f7f8fa }
hr { border:0; border-top:1px solid #d7dae2 }
</style></head><body>${body}</body></html>`

fs.writeFileSync('OPS-MATE-Project-Documentation.html', html)
const browser = await puppeteer.launch({ headless: true })
const page = await browser.newPage()
await page.setContent(html, { waitUntil: 'networkidle0' })
await page.pdf({
  path: 'OPS-MATE-Project-Documentation.pdf',
  format: 'A4',
  printBackground: true,
  margin: { top: '16mm', right: '14mm', bottom: '18mm', left: '14mm' },
  displayHeaderFooter: true,
  headerTemplate: '<div style="width:100%;font-size:8px;color:#858b99;text-align:right;margin-right:14mm">OPS//MATE / PROJECT DOCUMENTATION</div>',
  footerTemplate: '<div style="width:100%;font-size:8px;color:#858b99;text-align:center"><span class="pageNumber"></span> / <span class="totalPages"></span></div>',
})
await browser.close()
