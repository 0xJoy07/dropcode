import { LANG_INFO } from './config.js';

const candidates = Object.keys(LANG_INFO).filter(id =>
  !['plaintext', 'html', 'jsx', 'tsx', 'shell'].includes(id)
);

export function detectLanguage(text) {
  const sample = text.trimStart().slice(0, 4096);
  if (!sample) return 'plaintext';
  if (/^<\?php\b/i.test(sample)) return 'php';
  if (/^<\?xml\b/i.test(sample)) return 'xml';
  if (/^<(?:!doctype\s+html|!--|[a-z][\w-]*[\s/>])/i.test(sample)) return 'html';
  if (sample.startsWith('{') || sample.startsWith('[')) {
    try {
      JSON.parse(text);
      return 'json';
    } catch { /* Other languages also start with braces. */ }
  }
  if (/^(?:@(?:media|import|supports|font-face)\b|[^{};]+\{\s*[\w-]+\s*:)/i.test(sample) &&
      !/^(?:interface|type|class|const|let|var)\b/.test(sample)) return 'css';
  if (/^(?:async\s+)?def\s+\w+\s*\(.*\)\s*:|^print\s*\(|^from\s+\S+\s+import\b/m.test(sample)) return 'python';
  if (/^#include\s*[<"]/m.test(sample)) return /iostream|std::|using namespace|<vector>/.test(sample) ? 'cpp' : 'c';
  if (/^package\s+\w+\s*$[\s\S]*^func\s/m.test(sample)) return 'go';
  if (/^(?:pub )?fn\s+\w+\s*\(/m.test(sample)) return 'rust';
  if (/\b(?:public static void main|System\.out\.print)/.test(sample)) return 'java';
  if (/\b(?:Console\.Write|using System;)/.test(sample)) return 'csharp';
  if (/^(?:SELECT\b[^;]*\bFROM|INSERT INTO|CREATE TABLE|DELETE FROM)\b/im.test(sample)) return 'sql';
  if (/^#!.*\b(?:ba|z)?sh\b/.test(sample)) return 'bash';
  if (/^fun\s+\w+\s*\(/m.test(sample)) return 'kotlin';
  if (/^func\s+\w+\s*\(/m.test(sample)) return 'swift';
  if (/^puts\s|^require\s+['"]/m.test(sample)) return 'ruby';
  const typed = /\b(?:interface\s+\w+|type\s+\w+\s*=|\w+\??:\s*(?:string|number|boolean|unknown|any)\b)/.test(sample);
  if (/(?:return\s*\(?|=>|=)\s*<[A-Za-z]/.test(sample)) return typed ? 'tsx' : 'jsx';
  if (typed) return 'typescript';
  if (/\b(?:const|let|var)\s+\w+\s*=|\bconsole\.log\(|^function\s+\w+\s*\(/m.test(sample)) return 'javascript';
  const result = window.hljs?.highlightAuto(sample, candidates);
  return result?.language || 'plaintext';
}

export function highlightCode(text, language) {
  if (language === 'plaintext' || text.length > 60000 || !window.hljs) return null;
  const syntax = { html: 'xml', jsx: 'javascript', tsx: 'typescript' }[language] || language;
  try {
    return window.hljs.highlight(text, { language: syntax, ignoreIllegals: true }).value;
  } catch {
    return null;
  }
}
