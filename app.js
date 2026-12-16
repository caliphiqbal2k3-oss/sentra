/* SENTRA — personal documents app
 * Documents live in Google Drive (folder "SENTRA"). The phone keeps an
 * encrypted copy (AES-GCM, key derived from the PIN) for offline use.
 */
'use strict';

const VERSION = '2.7.2';
const CFG = {
  clientId: '184616960179-9219ts4fg644jjbklvsvsj5go8hemlvq.apps.googleusercontent.com',
  knownRoot: '10jELrc1v0qO_c5ljzE2NcBsrcHPWhVqO', // the app owner's existing SENTRA folder
  ownerHash: '16efc24d17057d03e6e11ee8f1a7be402f23ef5bceb8cfb7b5e21b11edd33b24', // fingerprint (SHA-256) of the app owner's email; the owner manages the Google allowed list
  allowListUrl: 'https://console.cloud.google.com/auth/audience?project=vault-app-516621',
  appUrl: 'https://caliphiqbal2k3-oss.github.io/sentra/',
  suggestedSections: ['ID Documents', 'Bank', 'Education', 'Health', 'Family', 'Travel', 'Car', 'House', 'Work', 'Others'],
  rootName: 'SENTRA',
  scope: 'https://www.googleapis.com/auth/drive',
  redirect: location.origin + location.pathname.replace(/index\.html$/, ''),
  pdfjs: 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js',
  pdfWorker: 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js',
};
const API = 'https://www.googleapis.com/drive/v3';
const UPLOAD = 'https://www.googleapis.com/upload/drive/v3';
const FOLDER = 'application/vnd.google-apps.folder';
const LS = {
  pin: 'sentra.pin', fails: 'sentra.fails', lockUntil: 'sentra.lockUntil', lockAfter: 'sentra.lockAfter', code: 'sentra.code', trusted: 'sentra.trusted', codeNone: 'sentra.codeNone', codeFails: 'sentra.codeFails', codeUntil: 'sentra.codeUntil',
  user: 'sentra.user', consented: 'sentra.consented', homeView: 'sentra.homeView', innerView: 'sentra.innerView', theme: 'sentra.theme', sort: 'sentra.sort', quota: 'sentra.quota', faceid: 'sentra.faceid', root: 'sentra.root', people: 'sentra.people', allowed: 'sentra.allowed',
};
const SS = { redirecting: 'sentra.redirecting', reopen: 'sentra.reopen', token: 'sentra.token', key: 'sentra.key', unlockedAt: 'sentra.unlockedAt', state: 'sentra.state', hiddenAt: 'sentra.hiddenAt', route: 'sentra.route', codeOk: 'sentra.codeOk' };

/* ------------------------------------------------------------------ helpers */
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const b64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf)));
const unb64 = (s) => Uint8Array.from(atob(s), c => c.charCodeAt(0));
const enc = new TextEncoder(), dec = new TextDecoder();
const sleep = (ms) => new Promise(r => setTimeout(r, ms));

function toast(msg, ms = 2400) {
  const t = $('#toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.remove('show'), ms);
}
function fmtSize(n) {
  n = Number(n || 0); if (!n) return '';
  if (n < 1024) return n + ' B'; if (n < 1048576) return (n / 1024).toFixed(0) + ' KB';
  return (n / 1048576).toFixed(1) + ' MB';
}
function fmtDate(s) {
  if (!s) return ''; const d = new Date(s); if (isNaN(d)) return '';
  return d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
}
/* ------------------------------------------------------------------ icons (simple line icons) */
const P = {
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
  refresh: '<path d="M21 12a9 9 0 1 1-2.64-6.36L21 8"/><path d="M21 3v5h-5"/>',
  back: '<path d="m15 18-6-6 6-6"/>',
  more: '<circle cx="5" cy="12" r="1.7" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.7" fill="currentColor" stroke="none"/><circle cx="19" cy="12" r="1.7" fill="currentColor" stroke="none"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  home: '<path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
  grid: '<rect x="3.5" y="3.5" width="7" height="7" rx="1.6"/><rect x="13.5" y="3.5" width="7" height="7" rx="1.6"/><rect x="3.5" y="13.5" width="7" height="7" rx="1.6"/><rect x="13.5" y="13.5" width="7" height="7" rx="1.6"/>',
  list: '<path d="M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01"/>',
  doc: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/>',
  text: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h6"/>',
  pdf: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M8.5 16.5h7M8.5 13h4"/>',
  cloud: '<path d="M17.5 19H8a5 5 0 1 1 1.1-9.9A6 6 0 0 1 20.5 11a4 4 0 0 1-3 8z"/>',
  check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  x: '<path d="M18 6 6 18M6 6l12 12"/>',
  down: '<path d="m6 9 6 6 6-6"/>',
  right: '<path d="m9 6 6 6-6 6"/>',
  image: '<rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="9" cy="9" r="2"/><path d="m21 15-5-5L5 21"/>',
  folder: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
  car: '<path d="M5 16l1.5-5.2A2 2 0 0 1 8.4 9.3h7.2a2 2 0 0 1 1.9 1.5L19 16"/><path d="M3.5 16h17v3h-17z"/><circle cx="7.5" cy="17.5" r="1"/><circle cx="16.5" cy="17.5" r="1"/>',
  house: '<path d="M3 11 12 4l9 7"/><path d="M5 10v10h5v-6h4v6h5V10"/>',
  receipt: '<path d="M6 3h12v18l-3-2-3 2-3-2-3 2z"/><path d="M9 8h6M9 12h6M9 16h3"/>',
  paw: '<circle cx="7" cy="9" r="1.8"/><circle cx="11" cy="6" r="1.8"/><circle cx="15" cy="7" r="1.8"/><circle cx="18" cy="11" r="1.8"/><path d="M8 17c0-3 2.2-5 4.5-5S17 14 17 17c0 2-2 2.5-4.5 2.5S8 19 8 17z"/>',
  baby: '<circle cx="12" cy="9" r="5"/><path d="M10 9h.01M14 9h.01M10.5 11.2c.8.6 2.2.6 3 0"/><path d="M7 21c.5-3 2.5-5 5-5s4.5 2 5 5"/>',
  gym: '<path d="M6 8v8M18 8v8M3 10v4M21 10v4M6 12h12"/>',
  briefcase: '<rect x="3" y="7" width="18" height="13" rx="2.5"/><path d="M9 7V5h6v2M3 12h18"/>',
  shield: '<path d="M12 3 5 6v5c0 4.5 3 8 7 10 4-2 7-5.5 7-10V6z"/><path d="m9 12 2 2 4-4"/>',
  flag: '<path d="M5 21V4M5 4h11l-2 4 2 4H5"/>',
  globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.5 2.5 3.8 5.5 3.8 9s-1.3 6.5-3.8 9c-2.5-2.5-3.8-5.5-3.8-9S9.5 5.5 12 3z"/>',
  gift: '<rect x="3" y="9" width="18" height="12" rx="2"/><path d="M3 13h18M12 9v12M12 9c-1.5-3-5-3.5-5-1s3 1 5 1c2 0 5 1.5 5-1s-3.5-2-5 1z"/>',
  heart: '<path d="M12 20s-7.5-4.5-7.5-10A4.2 4.2 0 0 1 12 7.6 4.2 4.2 0 0 1 19.5 10c0 5.5-7.5 10-7.5 10z"/>',
  star: '<path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"/>',
  book: '<path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2z"/><path d="M4 19V5M8 7h7"/>',
  building: '<rect x="5" y="3" width="14" height="18" rx="1.5"/><path d="M9 7h2M13 7h2M9 11h2M13 11h2M9 15h2M13 15h2M10 21v-3h4v3"/>',
  pill: '<rect x="3" y="9" width="18" height="6" rx="3" transform="rotate(-45 12 12)"/><path d="m8.5 8.5 7 7"/>',
  wallet: '<path d="M4 7a2 2 0 0 1 2-2h12v4"/><rect x="3" y="8" width="18" height="12" rx="2.5"/><path d="M16 14h2"/>',
  bolt: '<path d="M13 3 5 14h6l-1 7 8-11h-6z"/>',
  tool: '<path d="M14.5 6.5a4 4 0 0 0 5 5L12 19a2.1 2.1 0 0 1-3-3l7.5-7.5"/><path d="M14.5 6.5 17 4l3 3-2.5 2.5"/>',
  cart: '<circle cx="9" cy="20" r="1.3"/><circle cx="17" cy="20" r="1.3"/><path d="M3 4h2.5l2.2 11h10.6l2-8H6.3"/>',
  ring: '<circle cx="12" cy="14" r="6"/><path d="m9 4 3 3 3-3"/>',
  music: '<path d="M9 18V5l11-2v13"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="17.5" cy="16" r="2.5"/>',
  trophy: '<path d="M7 4h10v5a5 5 0 0 1-10 0z"/><path d="M7 6H4a3 3 0 0 0 3 4M17 6h3a3 3 0 0 1-3 4M12 14v4M8 21h8"/>',
  laptop: '<rect x="5" y="5" width="14" height="10" rx="1.5"/><path d="M3 19h18"/>',
  cards: '<rect x="2.5" y="7.5" width="15" height="11" rx="2"/><path d="M6.5 7.5V6a2 2 0 0 1 2-2h11a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2h-2M2.5 11h15"/>',
  contract: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17c1-1.5 2-1.5 3 0s2 1.5 3 0"/>',
  inbox: '<path d="M3 13h5l2 3h4l2-3h5"/><path d="M5.5 5h13L21 13v6a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1v-6z"/>',
  bank: '<path d="M3 21h18M4 10h16M12 3l8 5H4z"/><path d="M6 10v8M10 10v8M14 10v8M18 10v8"/>',
  cap: '<path d="M22 9 12 4 2 9l10 5z"/><path d="M6 11v5c3 2 9 2 12 0v-5M22 9v6"/>',
  users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><circle cx="17" cy="9" r="2.8"/><path d="M16.5 14.3A5 5 0 0 1 21.5 20"/>',
  health: '<path d="M5 3v6a5 5 0 0 0 10 0V3"/><path d="M10 14v2a5 5 0 0 0 10 0v-1"/><circle cx="20" cy="13" r="2"/>',
  key: '<circle cx="8" cy="15" r="4"/><path d="m11 12 9-9M17 6l3 3M14.5 8.5l2 2"/>',
  school: '<path d="M3 21h18M5 21V10l7-5 7 5v11"/><path d="M10 21v-5h4v5"/><circle cx="12" cy="11" r="1.5"/>',
  plane: '<path d="M17.8 19.2 16 11l3.5-3.5C21 6 21.5 4 21 3c-1-.5-3 0-4.5 1.5L13 8 4.8 6.2c-.5-.1-.9.1-1.1.5l-.3.5c-.2.5-.1 1 .3 1.3L9 12l-2 3H4l-1 1 3 2 2 3 1-1v-3l3-2 3.5 5.3c.3.4.8.5 1.3.3l.5-.2c.4-.3.6-.7.5-1.2z"/>',
  idcard: '<rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="9" cy="11" r="2"/><path d="M6 16a3 3 0 0 1 6 0M14 10h4M14 14h4"/>',
  award: '<circle cx="12" cy="9" r="6"/><path d="m8.5 14-1.5 8 5-3 5 3-1.5-8"/>',
  eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  send: '<path d="M22 2 11 13M22 2l-7 20-4-9-9-4z"/>',
  edit: '<path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>',
  move: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M9 13h7M13 10l3 3-3 3"/>',
  copy: '<rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1"/>',
  download: '<path d="M12 3v12M7 10l5 5 5-5M5 21h14"/>',
  trash: '<path d="M3 6h18M8 6V4h8v2M6 6l1 15h10l1-15"/>',
  camera: '<path d="M4 8h3l2-3h6l2 3h3a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z"/><circle cx="12" cy="13.5" r="3.5"/>',
  lock: '<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  hash: '<path d="M4 9h16M4 15h16M10 3 8 21M16 3l-2 18"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  moon: '<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>',
  phone: '<rect x="5" y="2" width="14" height="20" rx="3"/><path d="M11 18h2"/>',
  sparkle: '<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/><path d="M19 17v4M17 19h4"/>',
  logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/>',
  external: '<path d="M14 3h7v7M21 3l-9 9M19 14v5a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2h5"/>',
  faceid: '<path d="M4 8V6a2 2 0 0 1 2-2h2M16 4h2a2 2 0 0 1 2 2v2M20 16v2a2 2 0 0 1-2 2h-2M8 20H6a2 2 0 0 1-2-2v-2"/><path d="M9 9v1.5M15 9v1.5M12 9v4h-1M9.5 16a4 4 0 0 0 5 0"/>',
  small: '<rect x="3" y="3" width="4.5" height="4.5" rx="1"/><rect x="9.75" y="3" width="4.5" height="4.5" rx="1"/><rect x="16.5" y="3" width="4.5" height="4.5" rx="1"/><rect x="3" y="9.75" width="4.5" height="4.5" rx="1"/><rect x="9.75" y="9.75" width="4.5" height="4.5" rx="1"/><rect x="16.5" y="9.75" width="4.5" height="4.5" rx="1"/><rect x="3" y="16.5" width="4.5" height="4.5" rx="1"/><rect x="9.75" y="16.5" width="4.5" height="4.5" rx="1"/><rect x="16.5" y="16.5" width="4.5" height="4.5" rx="1"/>',
  carousel: '<rect x="7" y="4" width="10" height="16" rx="2"/><path d="M4 7v10M20 7v10"/>',
  scan: '<path d="M4 8V6a2 2 0 0 1 2-2h2M16 4h2a2 2 0 0 1 2 2v2M20 16v2a2 2 0 0 1-2 2h-2M8 20H6a2 2 0 0 1-2-2v-2"/><path d="M7.5 10h9M7.5 14h6"/>',
  checks: '<rect x="3" y="3" width="18" height="18" rx="4"/><path d="m8 12 3 3 5-6"/>',
  sort: '<path d="M3 6h13M3 12h9M3 18h5M18 9V20M15 17l3 3 3-3"/>',
  file: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/>',
};
const ico = (n, cls = '') => `<svg class="i ${cls}" viewBox="0 0 24 24" aria-hidden="true">${P[n] || P.doc}</svg>`;

// kind of a file: used for icons, filters and sorting
function kindOf(f) {
  const m = f.mimeType || '', n = (f.name || '').toLowerCase();
  if (m === 'application/pdf' || n.endsWith('.pdf')) return 'pdf';
  if (m.startsWith('image/')) return 'img';
  if (m.startsWith('text/') || m === 'application/vnd.google-apps.document' || /word|opendocument\.text|rtf/.test(m)) return m.startsWith('text/') ? 'txt' : 'doc';
  if (/sheet|excel|csv/.test(m)) return 'xls';
  if (/presentation|powerpoint/.test(m)) return 'ppt';
  return 'other';
}
const KIND_LABEL = { pdf: 'PDF', img: 'IMG', txt: 'TXT', doc: 'DOC', xls: 'XLS', ppt: 'PPT', other: 'FILE' };
function fileIcon(f) {
  const k = kindOf(f);
  const ext = k === 'other' ? ((f.name || '').split('.').pop() || 'FILE').slice(0, 4).toUpperCase() : KIND_LABEL[k];
  return `<span class="ftype ${k}">${esc(ext)}</span>`;
}

// category look: icon, colour and soft background (by section name)
const CATS = [
  [/pakistan|\bpak\b/i, '🇵🇰'], [/\buae\b|emirates|dubai|sharjah|abu dhabi/i, '🇦🇪'], [/countr|abroad|foreign|nationalit/i, 'globe'],
  [/^id\b|\bids\b|identity|id doc|personal|passport|cnic/i, 'idcard'], [/visa|residen|immigra/i, 'idcard'],
  [/school/i, 'school'], [/college|education|course|exam|result|degree|transcript/i, 'cap'], [/universit/i, 'award'],
  [/certif|award|achiev/i, 'trophy'], [/bank|account|finance|money|salary|payslip/i, 'bank'], [/tax|vat/i, 'receipt'],
  [/bill|utilit|electric|dewa|water/i, 'bolt'], [/receipt|invoice|purchase|shopping/i, 'receipt'], [/warrant|guarantee|repair/i, 'tool'],
  [/insur/i, 'shield'], [/health|medical|hospital|clinic|doctor|vaccin/i, 'health'], [/medicine|prescri|pharma/i, 'pill'],
  [/car|vehicle|driv|licen[cs]e|mulkiya|traffic/i, 'car'], [/house|home|rent|lease|tenan|ejari|apartment|propert|flat\b/i, 'house'],
  [/work|job|employ|career|offer|company|office|business/i, 'briefcase'], [/contract|agreement|legal|court|lawyer/i, 'contract'],
  [/travel|flight|ticket|trip|hotel|booking/i, 'plane'], [/family|parents|relative/i, 'users'], [/kid|child|baby|son\b|daughter/i, 'baby'],
  [/marri|wedding|nikah/i, 'ring'], [/pet|dog|cat\b/i, 'paw'], [/gym|fitness|sport/i, 'gym'], [/gift|voucher/i, 'gift'],
  [/password|login|secret/i, 'key'], [/photo|picture|scan/i, 'image'], [/book|library|notes/i, 'book'], [/music/i, 'music'],
  [/tech|device|laptop|phone|electronic/i, 'laptop'], [/card|wallet/i, 'wallet'], [/building|government|ministry|embassy|consulate/i, 'building'],
  [/favou?rite|important/i, 'star'], [/love|personal letter/i, 'heart'], [/^unsorted$/i, 'inbox'],
];
const ICON_CHOICES = ['idcard', 'flag', 'globe', 'cap', 'award', 'school', 'trophy', 'bank', 'wallet', 'receipt', 'bolt', 'shield', 'health', 'pill', 'car', 'house', 'briefcase', 'contract', 'building', 'plane', 'users', 'baby', 'ring', 'paw', 'gym', 'gift', 'key', 'image', 'book', 'laptop', 'tool', 'cart', 'music', 'star', 'heart', 'folder'];
function iconOfId(id) { const s = S.sections.find(x => x.id === id) || (typeof folderById === 'function' && folderById(id)); return s && s.icon; }
function catLook(name, id) {
  const own = id && iconOfId(id);
  if (own && P[own]) return { icon: own };
  const hit = CATS.find(([r]) => r.test(name || ''));
  if (hit) return { icon: hit[1] };
  return { icon: null, mono: ((name || '?').trim().match(/[A-Za-z0-9؀-ۿ]/) || ['?'])[0].toUpperCase() };
}
function catIcon(name, id) {
  const l = catLook(name, id);
  const inner = l.icon ? (P[l.icon] ? ico(l.icon) : `<span class="emo">${l.icon}</span>`) : `<span class="mono">${esc(l.mono)}</span>`;
  return { html: `<span class="cic">${inner}</span>`, style: '' };
}
function iconPicker(title, current) {
  return new Promise(res => {
    sheet(`<h3>${esc(title)}</h3><p class="sub">Pick an icon for this category.</p>
      <div class="icongrid">${ICON_CHOICES.map(k => `<button class="${k === current ? 'on' : ''}" data-a="i:${k}" aria-label="${k}">${ico(k)}</button>`).join('')}</div>
      <div class="row"><button data-a="auto">Automatic</button><button class="primary" data-a="close">Done</button></div>`,
      (a) => { if (a.startsWith('i:')) { closeSheet(); res(a.slice(2)); } else if (a === 'auto') { closeSheet(); res(''); } else res(null); });
  });
}
async function setCatIcon(id, key) {
  await driveJSON(`${API}/files/${id}?fields=id`, 'PATCH', { properties: { sentraIcon: key || null } });
  const s = S.sections.find(x => x.id === id) || folderById(id); if (s) s.icon = key || undefined;
  await saveListing(); render();
}
const sectionEmoji = (name) => catIcon(name).html; // kept for older calls

/* ------------------------------------------------------------------ appearance (System / Light / Dark) */
const darkMQ = matchMedia('(prefers-color-scheme: dark)');
function applyTheme() {
  const pref = localStorage.getItem(LS.theme) || 'system';
  const dark = pref === 'dark' || (pref === 'system' && darkMQ.matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  const m = document.querySelector('meta[name="theme-color"]'); if (m) m.content = dark ? '#05110C' : '#F3F5F2';
}
darkMQ.addEventListener ? darkMQ.addEventListener('change', applyTheme) : darkMQ.addListener(applyTheme);
applyTheme();

/* ------------------------------------------------------------------ crypto */
const PBKDF2_ITER = 210000;
async function deriveBits(pin, saltB64) {
  const base = await crypto.subtle.importKey('raw', enc.encode(pin), 'PBKDF2', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: unb64(saltB64), iterations: PBKDF2_ITER }, base, 512));
}
async function importAes(raw) { return crypto.subtle.importKey('raw', raw, 'AES-GCM', true, ['encrypt', 'decrypt']); }
let AES = null; // current encryption key (only while unlocked)
async function seal(data) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, AES, data);
  return { iv, ct };
}
async function open(rec) { return crypto.subtle.decrypt({ name: 'AES-GCM', iv: rec.iv }, AES, rec.ct); }

/* ------------------------------------------------------------------ local database (encrypted offline copies) */
let _db;
function db() {
  if (_db) return _db;
  _db = new Promise((res, rej) => {
    const r = indexedDB.open('sentra', 1);
    r.onupgradeneeded = () => { const d = r.result; d.createObjectStore('files'); d.createObjectStore('meta'); d.createObjectStore('queue'); };
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  });
  return _db;
}
async function idb(store, mode, fn) {
  const d = await db();
  return new Promise((res, rej) => {
    const tx = d.transaction(store, mode); const s = tx.objectStore(store);
    const req = fn(s); tx.oncomplete = () => res(req && req.result); tx.onerror = () => rej(tx.error);
  });
}
const idbGet = (st, k) => idb(st, 'readonly', s => s.get(k));
const idbPut = (st, k, v) => idb(st, 'readwrite', s => s.put(v, k));
const idbDel = (st, k) => idb(st, 'readwrite', s => s.delete(k));
const idbKeys = (st) => idb(st, 'readonly', s => s.getAllKeys());
const idbClear = (st) => idb(st, 'readwrite', s => s.clear());

async function cachePut(file, blob) {
  const { iv, ct } = await seal(await blob.arrayBuffer());
  await idbPut('files', file.id, { iv, ct, mime: blob.type || file.mimeType, name: file.name, modified: file.modifiedTime, size: blob.size });
}
async function cacheGet(file) {
  const rec = await idbGet('files', file.id);
  if (!rec) return null;
  if (file.modifiedTime && rec.modified && rec.modified !== file.modifiedTime && navigator.onLine) return null; // changed in Drive
  try { return new Blob([await open(rec)], { type: rec.mime }); } catch { return null; }
}
async function saveListing() {
  const data = enc.encode(JSON.stringify({ sections: S.sections, folders: S.folders, files: S.files, wallet: S.walletId || '', at: Date.now() }));
  await idbPut('meta', 'listing', await seal(data));
}
async function loadListing() {
  const rec = await idbGet('meta', 'listing'); if (!rec) return false;
  try { const j = JSON.parse(dec.decode(await open(rec))); S.sections = j.sections; S.folders = j.folders || []; S.walletId = j.wallet || ''; S.files = {}; for (const [k, l] of Object.entries(j.files || {})) S.files[k] = l.filter(f => f.mimeType !== FOLDER); S.listedAt = j.at; return true; } catch { return false; }
}

/* ------------------------------------------------------------------ state */
const S = {
  sections: [],          // [{id,name}]
  files: {},             // folderId -> [file]
  offlineIds: new Set(),
  listedAt: 0,
  route: { name: 'home' },
  query: '',
  loading: false,
  pending: 0,            // documents saved on the phone, waiting to upload
  ocr: new Map(),        // id -> text read from the document (this phone only)
  remoteHits: null,
  shared: [], sfiles: {}, sharedNames: {}, // shared with me (others' documents)
};
const view = (k, def) => localStorage.getItem(LS[k]) || def;

/* ------------------------------------------------------------------ Google sign-in (redirect flow: works inside the iPhone home-screen app) */
function token() {
  try { const t = JSON.parse(sessionStorage.getItem(SS.token) || localStorage.getItem(SS.token) || 'null'); if (t && t.exp > Date.now() + 60000) return t.v; } catch {}
  return null;
}
function signIn(forceConsent = false, silent = false) {
  const state = b64(crypto.getRandomValues(new Uint8Array(12))).replace(/[^a-z0-9]/gi, '');
  sessionStorage.setItem(SS.state, state);
  sessionStorage.setItem(SS.route, JSON.stringify(S.route));
  if (VIEWER_HOOK) sessionStorage.setItem(SS.reopen, VIEWER_HOOK.id);
  sessionStorage.setItem(SS.redirecting, Date.now());
  const user = JSON.parse(localStorage.getItem(LS.user) || 'null');
  const p = new URLSearchParams({
    client_id: CFG.clientId, redirect_uri: CFG.redirect, response_type: 'token', scope: CFG.scope,
    include_granted_scopes: 'true', state,
  });
  if (user && user.email) p.set('login_hint', user.email);
  if (silent) p.set('prompt', 'none');
  else if (forceConsent || !localStorage.getItem(LS.consented)) p.set('prompt', 'consent');
  location.href = 'https://accounts.google.com/o/oauth2/v2/auth?' + p.toString();
}
// iPhone can lose a picked file if the file box is not part of the page, so keep it attached until it is used
function openPicker(inp, onFiles) {
  S.picking = Date.now();
  inp.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0';
  document.body.appendChild(inp);
  inp.addEventListener('change', () => { const fl = [...(inp.files || [])]; setTimeout(() => inp.remove(), 0); onFiles(fl); }, { once: true });
  inp.click();
  setTimeout(() => { if (document.body.contains(inp)) inp.remove(); }, 15 * 60000);
}
const busyAdding = () => S.picking && Date.now() - S.picking < 3 * 60000;
function doneAdding() { S.picking = 0; }
function reconnectSoon() { if (token() || !navigator.onLine || !AES) return; localStorage.removeItem('sentra.silentAt'); setTimeout(() => { if (!token() && !busyAdding()) silentReconnect(); }, 1800); }
function silentReconnect() {
  if (token() || !navigator.onLine || !localStorage.getItem(LS.consented) || !AES) return false;
  if ($('#sheet-root').children.length || busyAdding() || $('.wcrop')) return false;
  const last = Number(localStorage.getItem('sentra.silentAt') || 0);
  if (Date.now() - last < 10 * 60000) return false;
  localStorage.setItem('sentra.silentAt', Date.now());
  signIn(false, true); return true;
}
function readRedirect() {
  if (!location.hash.includes('access_token') && !location.hash.includes('error=')) return null;
  const h = new URLSearchParams(location.hash.slice(1));
  history.replaceState(null, '', location.pathname + location.search);
  if (h.get('error')) return { error: h.get('error') };
  if (h.get('state') !== sessionStorage.getItem(SS.state)) return { error: 'state' };
  const t = { v: h.get('access_token'), exp: Date.now() + Number(h.get('expires_in') || 3600) * 1000 };
  sessionStorage.setItem(SS.token, JSON.stringify(t));
  localStorage.setItem(LS.consented, '1');
  return { ok: true };
}
function signOutGoogle() {
  const t = token();
  if (t) fetch('https://oauth2.googleapis.com/revoke?token=' + encodeURIComponent(t), { method: 'POST' }).catch(() => {});
  sessionStorage.removeItem(SS.token); localStorage.removeItem(LS.consented); localStorage.removeItem(LS.user);
}

class AuthError extends Error {}
async function gfetch(url, opts = {}) {
  const t = token(); if (!t) throw new AuthError('signin');
  const res = await fetch(url, { ...opts, headers: { ...(opts.headers || {}), Authorization: 'Bearer ' + t } });
  if (res.status === 401) { sessionStorage.removeItem(SS.token); throw new AuthError('signin'); }
  if (!res.ok) { let m = res.status + ''; try { m = (await res.json()).error.message; } catch {} throw new Error(m); }
  return res;
}
const FIELDS = 'id,name,mimeType,size,modifiedTime,createdTime,parents,webViewLink,thumbnailLink,appProperties,properties,shared,copyRequiresWriterPermission';
let ROOT_ID = (() => { try { return (JSON.parse(localStorage.getItem('sentra.root') || 'null') || {}).id || ''; } catch { return ''; } })();
async function listChildren(folderId) {
  let out = [], page = '';
  do {
    const q = encodeURIComponent(`'${folderId}' in parents and trashed = false`);
    const r = await gfetch(`${API}/files?q=${q}&fields=nextPageToken,files(${FIELDS})&pageSize=1000&orderBy=folder,name${page ? '&pageToken=' + page : ''}`);
    const j = await r.json(); out = out.concat(j.files || []); page = j.nextPageToken || '';
  } while (page);
  return out;
}
async function whoAmI() {
  const r = await gfetch(`${API}/about?fields=user(displayName,emailAddress),storageQuota(limit,usage)`);
  const j = await r.json();
  localStorage.setItem(LS.user, JSON.stringify({ name: j.user.displayName, email: j.user.emailAddress }));
  await checkOwner().catch(() => {});
  if (j.storageQuota) localStorage.setItem(LS.quota, JSON.stringify({ limit: Number(j.storageQuota.limit || 0), usage: Number(j.storageQuota.usage || 0) }));
}

/* ------------------------------------------------------------------ each person's own SENTRA folder */
const me = () => { try { return JSON.parse(localStorage.getItem(LS.user) || 'null') || {}; } catch { return {}; } };
// first setup: the person picks the categories they want (nothing is ticked), adds their own, or skips
function chooseCategories() {
  const names = [...CFG.suggestedSections]; const on = new Set();
  const chip = (n) => { const l = catLook(n); return `<button class="catchip${on.has(n) ? ' on' : ''}" data-a="t:${esc(n)}"><span class="cic">${l.icon ? ico(l.icon) : `<span class="mono">${esc(l.mono)}</span>`}</span><span>${esc(n)}</span><span class="tick">${ico('check')}</span></button>`; };
  const bd = sheet(`<h3>Choose your categories</h3><p class="sub">Tick the ones you want, or add your own. You can change them any time.</p>
    <div class="catchips"></div>
    <div class="field catadd"><input id="catnew" placeholder="Add your own, e.g. Business" autocomplete="off" maxlength="40"><button class="iconbtn" data-a="add" aria-label="Add">${ico('plus')}</button></div>
    <div class="pgacts"><button class="bigbtn" data-a="create" disabled>Choose at least one</button><button class="ghostbtn" data-a="skip">Skip for now</button></div>`,
  async (a) => {
    if (a.startsWith('t:')) { const n = a.slice(2); on.has(n) ? on.delete(n) : on.add(n); return paint(); }
    if (a === 'add') return addOwn();
    if (a === 'skip') { localStorage.removeItem('sentra.chooseCats'); closeSheet(); return; }
    if (a === 'create' && on.size) {
      const b = $('[data-a="create"]', bd); b.disabled = true; b.textContent = 'Creating…';
      try {
        for (const n of names.filter(x => on.has(x))) { const f = await createFolder(n); S.sections.push({ id: f.id, name: f.name }); S.files[f.id] = []; }
        S.sections.sort((x, y) => x.name.localeCompare(y.name)); await saveListing();
        localStorage.removeItem('sentra.chooseCats'); closeSheet(); toast(on.size === 1 ? 'Category created' : `${on.size} categories created`); render();
      } catch (e) { handleErr(e); b.disabled = false; paint(); }
    }
  });
  const addOwn = () => {
    const inp = $('#catnew', bd), n = inp.value.trim().replace(/\s+/g, ' ');
    if (!n) return inp.focus();
    if (!names.some(x => x.toLowerCase() === n.toLowerCase())) names.push(n);
    on.add(names.find(x => x.toLowerCase() === n.toLowerCase())); inp.value = ''; paint();
  };
  $('#catnew', bd).addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); addOwn(); } });
  const paint = () => {
    $('.catchips', bd).innerHTML = names.map(chip).join('');
    const b = $('[data-a="create"]', bd); b.disabled = !on.size;
    b.textContent = !on.size ? 'Choose at least one' : on.size === 1 ? 'Create 1 category' : `Create ${on.size} categories`;
  };
  paint();
}
async function ensureRoot() {
  await whoAmI();
  const email = (me().email || '').toLowerCase();
  const saved = JSON.parse(localStorage.getItem(LS.root) || 'null');
  if (saved && saved.id && saved.email === email) { ROOT_ID = saved.id; return; }
  const q = encodeURIComponent(`name = 'SENTRA' and mimeType = '${FOLDER}' and 'root' in parents and 'me' in owners and trashed = false`);
  const found = ((await (await gfetch(`${API}/files?q=${q}&fields=files(id,createdTime)&orderBy=createdTime`)).json()).files) || [];
  let id = (found.find(f => f.id === CFG.knownRoot) || found[0] || {}).id;
  if (!id) {
    id = (await driveJSON(`${API}/files?fields=id`, 'POST', { name: 'SENTRA', mimeType: FOLDER, parents: ['root'] })).id;
    // no categories are made for a new person; they choose their own after connecting
    localStorage.setItem('sentra.chooseCats', id);
  }
  if (id !== ROOT_ID) { S.sections = []; S.folders = []; S.files = {}; }
  ROOT_ID = id;
  localStorage.setItem(LS.root, JSON.stringify({ id, email }));
}

/* ------------------------------------------------------------------ Drive actions */
async function refreshAll(silent = false) {
  if (!navigator.onLine) { if (!silent) toast('You are offline — showing saved copy'); return; }
  S.loading = true; render();
  try {
    await ensureRoot();
    try {
      const rp = await (await gfetch(`${API}/files/${ROOT_ID}?fields=properties,appProperties`)).json();
      S.rootViewOnly = (rp.properties || {}).sentraViewOnly === '1';
      await syncCode(rp.appProperties || {});
    } catch (e) { if (e instanceof AuthError) throw e; S.codeCheckFailed = true; }
    if (gateState()) render();
    const children = await listChildren(ROOT_ID);
    const wf = children.find(c => c.mimeType === FOLDER && (c.properties || {}).sentraWallet === '1');
    S.walletId = wf ? wf.id : '';
    S.sections = children.filter(c => c.mimeType === FOLDER && c !== wf).map(c => ({ id: c.id, name: c.name, shared: !!c.shared, viewOnly: (c.properties || {}).sentraViewOnly === '1', icon: (c.properties || {}).sentraIcon || undefined }));
    const loose = children.filter(c => c.mimeType !== FOLDER);
    const files = {}, folders = [];
    // categories can hold folders, and folders can hold folders (up to 4 levels)
    const walk = async (id, depth) => {
      const kids = await listChildren(id);
      files[id] = kids.filter(k => k.mimeType !== FOLDER);
      if (depth >= 4) return;
      const subs = kids.filter(k => k.mimeType === FOLDER);
      subs.forEach(k => folders.push({ id: k.id, name: k.name, parent: id, shared: !!k.shared, viewOnly: (k.properties || {}).sentraViewOnly === '1', icon: (k.properties || {}).sentraIcon || undefined }));
      await Promise.all(subs.map(k => walk(k.id, depth + 1)));
    };
    await Promise.all(S.sections.map(s => walk(s.id, 1)));
    if (wf) files[wf.id] = (await listChildren(wf.id)).filter(k => /^image\//.test(k.mimeType || ''));
    S.folders = folders;
    if (loose.length) files[ROOT_ID] = loose;
    S.files = files; S.listedAt = Date.now();
    await saveListing();
    prefetchCards();
    if (localStorage.getItem('sentra.chooseCats') === ROOT_ID && !S.sections.length && !S.catAsked) { S.catAsked = true; setTimeout(chooseCategories, 400); }
    else if (S.sections.length) localStorage.removeItem('sentra.chooseCats');
    S.syncError = '';
    checkFriends();
  } catch (e) {
    if (e instanceof AuthError) { S.needSignIn = true; S.syncError = 'signin'; } else { S.syncError = e.message || 'error'; if (!silent) toast('Could not load: ' + e.message); }
  } finally { S.loading = false; render(); }
}
async function download(file) {
  const cached = await cacheGet(file); if (cached) return cached;
  if (!navigator.onLine) throw new Error('This document is not saved on this phone yet. Connect to the internet once to open it.');
  let res;
  if ((file.mimeType || '').startsWith('application/vnd.google-apps')) res = await gfetch(`${API}/files/${file.id}/export?mimeType=application/pdf`);
  else res = await gfetch(`${API}/files/${file.id}?alt=media`);
  const blob = await res.blob();
  const typed = blob.type ? blob : new Blob([blob], { type: file.mimeType });
  await cachePut(file, typed).catch(() => {});
  S.offlineIds.add(file.id);
  return typed;
}
async function uploadBlob(blob, name, parentId, onProgress) {
  const meta = { name, parents: [parentId] };
  if (blob.size <= 4.5 * 1048576) {
    const boundary = 'sentra' + Math.random().toString(16).slice(2);
    const body = new Blob([
      `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(meta)}\r\n`,
      `--${boundary}\r\nContent-Type: ${blob.type || 'application/octet-stream'}\r\n\r\n`, blob, `\r\n--${boundary}--`]);
    onProgress && onProgress(.3);
    const r = await gfetch(`${UPLOAD}/files?uploadType=multipart&fields=${FIELDS}`, { method: 'POST', headers: { 'Content-Type': `multipart/related; boundary=${boundary}` }, body });
    onProgress && onProgress(1);
    return r.json();
  }
  const start = await gfetch(`${UPLOAD}/files?uploadType=resumable&fields=${FIELDS}`, { method: 'POST', headers: { 'Content-Type': 'application/json; charset=UTF-8', 'X-Upload-Content-Type': blob.type || 'application/octet-stream' }, body: JSON.stringify(meta) });
  const loc = start.headers.get('Location');
  onProgress && onProgress(.2);
  const r = await fetch(loc, { method: 'PUT', body: blob });
  if (!r.ok) throw new Error('Upload failed (' + r.status + ')');
  onProgress && onProgress(1);
  return r.json();
}
async function driveJSON(url, method, body) {
  const r = await gfetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
  return r.status === 204 ? null : r.json();
}
const createFolder = (name, parent = ROOT_ID) => driveJSON(`${API}/files?fields=id,name`, 'POST', { name, mimeType: FOLDER, parents: [parent] });
const renameItem = (id, name) => driveJSON(`${API}/files/${id}?fields=${FIELDS}`, 'PATCH', { name });
const trashItem = (id) => driveJSON(`${API}/files/${id}?fields=id`, 'PATCH', { trashed: true });
const moveItem = (f, to) => driveJSON(`${API}/files/${f.id}?addParents=${to}&removeParents=${(f.parents || []).join(',')}&fields=${FIELDS}`, 'PATCH', {});
const copyItem = (f, to) => driveJSON(`${API}/files/${f.id}/copy?fields=${FIELDS}`, 'POST', { name: f.name, parents: [to] });

/* ------------------------------------------------------------------ thumbnails (small previews, kept on the phone encrypted) */
const THUMBS = new Map();      // id -> object URL (this session)
const thumbFailed = new Set();
let thumbQueue = [], thumbBusy = 0;
const canThumb = (f) => /^image\/|application\/pdf|vnd\.google-apps\.(document|spreadsheet|presentation)/.test(f.mimeType || '');
async function makeSmall(blob, max = 360) {
  const bmp = await createImageBitmap(blob);
  const sc = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas'); c.width = Math.round(bmp.width * sc); c.height = Math.round(bmp.height * sc);
  c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
  return new Promise(r => c.toBlob(r, 'image/jpeg', .78));
}
async function pdfFirstPage(blob) {
  if (!window.pdfjsLib) { await loadScript(CFG.pdfjs); window.pdfjsLib.GlobalWorkerOptions.workerSrc = CFG.pdfWorker; }
  const pdf = await window.pdfjsLib.getDocument({ data: await blob.arrayBuffer() }).promise;
  const page = await pdf.getPage(1); const vp0 = page.getViewport({ scale: 1 });
  const vp = page.getViewport({ scale: 360 / Math.max(vp0.width, vp0.height) });
  const c = document.createElement('canvas'); c.width = vp.width; c.height = vp.height;
  const ctx = c.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
  await page.render({ canvasContext: ctx, viewport: vp }).promise;
  return new Promise(r => c.toBlob(r, 'image/jpeg', .78));
}
async function fetchThumb(f) {
  // 1) Google's own preview
  if (f.thumbnailLink && token()) {
    try {
      const url = f.thumbnailLink.replace(/=s\d+$/, '=s400');
      const r = await fetch(url, { headers: { Authorization: 'Bearer ' + token() } });
      if (r.ok) { const b = await r.blob(); if (b.size && b.type.startsWith('image/')) return b; }
    } catch {}
  }
  // 2) Make one from the document itself (uses the saved copy when there is one)
  let blob = await cacheGet(f);
  if (!blob) {
    if (!navigator.onLine || !token() || Number(f.size || 0) > 12 * 1048576 || (f.mimeType || '').startsWith('application/vnd.google-apps')) return null;
    blob = await (await gfetch(`${API}/files/${f.id}?alt=media`)).blob();
  }
  const type = blob.type || f.mimeType || '';
  if (type.startsWith('image/')) return makeSmall(blob);
  if (type === 'application/pdf') return pdfFirstPage(blob);
  return null;
}
async function getThumb(f) {
  if (THUMBS.has(f.id)) return THUMBS.get(f.id);
  const key = 'thumb:' + f.id;
  const rec = await idbGet('meta', key);
  if (rec && (!rec.modified || rec.modified === f.modifiedTime || !navigator.onLine)) {
    try { const u = URL.createObjectURL(new Blob([await open(rec)], { type: 'image/jpeg' })); THUMBS.set(f.id, u); return u; } catch {}
  }
  const b = await fetchThumb(f); if (!b) return null;
  const { iv, ct } = await seal(await b.arrayBuffer());
  await idbPut('meta', key, { iv, ct, modified: f.modifiedTime });
  const u = URL.createObjectURL(b); THUMBS.set(f.id, u); return u;
}
function paintThumb(id, url) {
  document.querySelectorAll(`[data-thumb="${id}"]`).forEach(el => { if (!el.querySelector('img')) el.innerHTML = `<img src="${url}" alt="" loading="lazy">`; });
}
function loadThumbs() {
  const els = [...document.querySelectorAll('[data-thumb]')].filter(el => !el.querySelector('img'));
  const ids = new Set();
  for (const el of els) {
    const id = el.dataset.thumb; if (ids.has(id) || thumbFailed.has(id)) continue; ids.add(id);
    if (THUMBS.has(id)) { paintThumb(id, THUMBS.get(id)); continue; }
    const f = findFile(id); if (f && canThumb(f) && !thumbQueue.some(x => x.id === id)) thumbQueue.push(f);
  }
  pumpThumbs();
}
function pumpThumbs() {
  while (thumbBusy < 3 && thumbQueue.length && AES) {
    const f = thumbQueue.shift(); thumbBusy++;
    getThumb(f).then(u => { if (u) paintThumb(f.id, u); else thumbFailed.add(f.id); })
      .catch(() => thumbFailed.add(f.id))
      .finally(() => { thumbBusy--; pumpThumbs(); });
  }
}

/* ------------------------------------------------------------------ offline upload queue */
async function countPending() { S.pending = (await idbKeys('queue').catch(() => [])).length; }
async function queueUpload(blob, name, parentId, replaceId) {
  const { iv, ct } = await seal(await blob.arrayBuffer());
  await idbPut('queue', Date.now() + '-' + Math.random().toString(16).slice(2), { iv, ct, mime: blob.type, name, parentId, replaceId });
  await countPending();
}
async function flushQueue() {
  if (!navigator.onLine || !token() || !AES) return;
  const keys = await idbKeys('queue'); if (!keys.length) return;
  let n = 0;
  for (const k of keys) {
    const rec = await idbGet('queue', k);
    try {
      const blob = new Blob([await open(rec)], { type: rec.mime });
      if (rec.parentId === 'WALLET') rec.parentId = await ensureWallet();
      const f = rec.replaceId
        ? await (await gfetch(`${UPLOAD}/files/${rec.replaceId}?uploadType=media&fields=${FIELDS}`, { method: 'PATCH', headers: { 'Content-Type': rec.mime }, body: blob })).json()
        : await uploadBlob(blob, rec.name, rec.parentId);
      await cachePut(f, blob).catch(() => {});
      await idbDel('queue', k); n++;
    } catch (e) { if (e instanceof AuthError) break; }
  }
  await countPending();
  if (n) { toast(`${n} document${n > 1 ? 's' : ''} uploaded to Drive`); refreshAll(true); } else render();
}

/* ------------------------------------------------------------------ PIN & locking */
const pinState = () => JSON.parse(localStorage.getItem(LS.pin) || 'null');
async function createPin(pin) {
  const salt = b64(crypto.getRandomValues(new Uint8Array(16)));
  const bits = await deriveBits(pin, salt);
  localStorage.setItem(LS.pin, JSON.stringify({ salt, check: b64(bits.slice(0, 32)) }));
  await unlockWith(bits.slice(32));
}
async function verifyPin(pin) {
  const p = pinState(); const bits = await deriveBits(pin, p.salt);
  if (b64(bits.slice(0, 32)) !== p.check) return false;
  await unlockWith(bits.slice(32)); return true;
}
async function unlockWith(raw) {
  AES = await importAes(raw);
  sessionStorage.setItem(SS.key, b64(raw));
  sessionStorage.setItem(SS.unlockedAt, Date.now());
  localStorage.removeItem(LS.fails); localStorage.removeItem(LS.lockUntil);
}
/* ------------------------------------------------------------------ secret code (second lock for other devices and for Forgot PIN) */
const normCode = (c) => String(c || '').trim().toLowerCase().replace(/\s+/g, '');
async function codeHash(code, salt) {
  const k = await crypto.subtle.importKey('raw', enc.encode('sentra-code:' + normCode(code)), 'PBKDF2', false, ['deriveBits']);
  return b64(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: unb64(salt), iterations: 400000 }, k, 256));
}
const codeState = () => { try { return JSON.parse(localStorage.getItem(LS.code) || 'null'); } catch { return null; } };
const isTrusted = () => localStorage.getItem(LS.trusted) === '1';
async function codeMatches(code) { const c = codeState(); return !!c && await codeHash(code, c.salt) === c.hash; }
// keep this phone and Google Drive in step, so every device knows the code
async function syncCode(ap) {
  S.codeChecked = true;
  const local = codeState();
  if (ap.sentraCodeHash) {
    localStorage.removeItem(LS.codeNone);
    if (local && local.pending && local.at > Number(ap.sentraCodeAt || 0)) return pushCode(local).catch(() => {});
    if (!local || local.hash !== ap.sentraCodeHash) localStorage.setItem(LS.code, JSON.stringify({ salt: ap.sentraCodeSalt, hash: ap.sentraCodeHash, at: Number(ap.sentraCodeAt || 0) }));
  } else if (local && local.pending) { return pushCode(local).catch(() => {}); }
  else {
    if (local && !local.pending) localStorage.removeItem(LS.code); // turned off on another device
    localStorage.setItem(LS.codeNone, '1');
  }
}
async function pushCode(c) {
  const appProperties = c ? { sentraCodeSalt: c.salt, sentraCodeHash: c.hash, sentraCodeAt: String(c.at) } : { sentraCodeSalt: null, sentraCodeHash: null, sentraCodeAt: null };
  await driveJSON(`${API}/files/${ROOT_ID}?fields=id`, 'PATCH', { appProperties });
  if (c) localStorage.setItem(LS.code, JSON.stringify({ salt: c.salt, hash: c.hash, at: c.at }));
}
async function setCode(code) {
  const salt = b64(crypto.getRandomValues(new Uint8Array(16)));
  const c = { salt, hash: await codeHash(code, salt), at: Date.now(), pending: true };
  localStorage.setItem(LS.code, JSON.stringify(c)); localStorage.removeItem(LS.codeNone);
  localStorage.setItem(LS.trusted, '1');
  if (ROOT_ID && token() && navigator.onLine) await pushCode(c);
}
async function removeCode() {
  if (!ROOT_ID || !token() || !navigator.onLine) throw new Error('Connect to the internet and Google first, so your other devices stop asking too.');
  await pushCode(null);
  localStorage.removeItem(LS.code); localStorage.setItem(LS.codeNone, '1');
}
// does this device need the code before showing anything?
function gateState() {
  if (isTrusted() || sessionStorage.getItem(SS.codeOk)) return '';
  if (codeState()) return 'code';
  if (S.codeChecked || localStorage.getItem(LS.codeNone)) return '';
  const hasData = S.sections.length || S.offlineIds.size;
  if (!hasData) return '';
  if (!navigator.onLine || S.codeCheckFailed) return 'online';
  return token() ? 'checking' : 'connect';
}
function renderGate(state) {
  lastAppHtml = '';
  const app = $('#app');
  const until = Number(localStorage.getItem(LS.codeUntil) || 0), waiting = until > Date.now();
  const wrap = (inner) => `<div class="lockwrap">${LOCK_BG}<div class="lock gate">
      <div class="brand"><img class="emblem" src="icons/emblem.png?v=${VERSION}" alt="SENTRA"><div class="wm">SENTRA</div></div>
      <div class="auth">${inner}</div></div></div>`;
  if (state === 'checking') { app.innerHTML = wrap(`<h1 class="prompt">Checking this device…</h1><div class="spinner"></div>`); return; }
  if (state === 'connect') { app.innerHTML = wrap(`<h1 class="prompt">Sign in to Google</h1><p class="gsub">SENTRA needs to check this device once before it opens.</p><button class="gbtn primary" data-g="connect">Continue with Google</button><button class="gbtn ghost" data-g="lock">Lock</button>`); return; }
  if (state === 'online') { app.innerHTML = wrap(`<h1 class="prompt">Connect to the internet</h1><p class="gsub">SENTRA needs to check this device once before it opens.</p><button class="gbtn ghost" data-g="lock">Lock</button>`); return; }
  app.innerHTML = wrap(`<span class="lockbadge">${ico('key')}</span>
    <h1 class="prompt">Enter your secret code</h1>
    <p class="gsub">This device isn’t your trusted phone, so SENTRA needs your secret code too.</p>
    <form id="gform" autocomplete="off"><input id="gcode" type="password" placeholder="Secret code" autocapitalize="off" autocorrect="off" spellcheck="false" ${waiting ? 'disabled' : ''}>
    <div class="err" id="gerr">${waiting ? `Too many wrong tries. Wait ${Math.ceil((until - Date.now()) / 1000)}s` : ''}</div>
    <button class="gbtn primary" type="submit" ${waiting ? 'disabled' : ''}>Unlock</button></form>
    <button class="gbtn ghost" data-g="lock">Lock</button>`);
  if (waiting) setTimeout(() => { if (gateState() === 'code') renderGate('code'); }, Math.min(until - Date.now() + 50, 1000));
  const inp = $('#gcode'); if (inp && !waiting) setTimeout(() => inp.focus(), 100);
  $('#gform').onsubmit = async (e) => {
    e.preventDefault();
    const v = inp.value; if (!v) return;
    const btn = $('#gform button'); btn.disabled = true; btn.textContent = 'Checking…';
    if (await codeMatches(v)) { sessionStorage.setItem(SS.codeOk, '1'); localStorage.removeItem(LS.codeFails); localStorage.removeItem(LS.codeUntil); return render(); }
    const fails = Number(localStorage.getItem(LS.codeFails) || 0) + 1; localStorage.setItem(LS.codeFails, fails);
    if (fails >= 5) localStorage.setItem(LS.codeUntil, Date.now() + 30000 * Math.pow(2, fails - 5));
    renderGate('code'); const er = $('#gerr'); if (er && fails < 5) er.textContent = `Wrong code (${5 - fails} tries left before a wait)`;
  };
}
document.addEventListener('click', (e) => { if (e.target.closest('[data-g="lock"]')) lockNow(); if (e.target.closest('[data-g="connect"]')) signIn(); });
function askCodeSheet(title, sub, onOk, okLabel = 'Continue') {
  const bd = sheet(`<h3>${esc(title)}</h3><p class="sub">${sub}</p>
    <div class="field"><input id="cc" type="password" placeholder="Secret code" autocomplete="off" autocapitalize="off" spellcheck="false"></div>
    <div class="err" id="ccerr" style="margin:0 6px 8px"></div>
    <div class="row"><button data-a="close">Cancel</button><button class="primary" data-a="ok">${esc(okLabel)}</button></div>`, async (a, b) => {
    if (a !== 'ok' || b.disabled) return;
    const v = $('#cc', bd).value; if (!v) return;
    b.disabled = true; b.textContent = 'Checking…';
    if (await codeMatches(v)) return onOk(v);
    b.disabled = false; b.textContent = okLabel; $('#ccerr', bd).textContent = 'That code is not right';
  });
  setTimeout(() => { const i = $('#cc', bd); if (i) i.focus(); }, 250);
}
function codeSettings(forceNew = false) {
  const on = !!codeState() && !forceNew;
  if (!on) {
    const bd = sheet(`<h3>Secret code</h3>
      ${forceNew ? '<p class="note">Type your new secret code.</p>' : `<p class="note">A second lock. <b>This device</b> becomes your trusted device and only needs your PIN. Every other device (like a laptop) needs your PIN <b>and</b> this code, and <b>Forgot PIN</b> only works with it.</p>
      <p class="note">Pick something only you know, at least 6 characters. Capital letters and spaces don’t matter. If you forget it, it can’t be recovered.</p>`}
      <div class="field"><input id="c1" type="password" placeholder="Secret code" autocomplete="new-password" autocapitalize="off" spellcheck="false"></div>
      <div class="field"><input id="c2" type="password" placeholder="Type it again" autocomplete="new-password" autocapitalize="off" spellcheck="false"></div>
      <div class="err" id="cerr" style="margin:0 6px 8px"></div>
      <div class="row"><button data-a="close">Cancel</button><button class="primary" data-a="ok">${forceNew ? 'Save' : 'Turn on'}</button></div>`, async (a, b) => {
      if (a !== 'ok' || b.disabled) return;
      const c1 = $('#c1', bd).value, c2 = $('#c2', bd).value, er = $('#cerr', bd);
      if (normCode(c1).length < 6) return er.textContent = 'Use at least 6 characters';
      if (/^(.)\1+$/.test(normCode(c1)) || ['123456', '1234567', '12345678', 'abcdef', 'qwerty', 'password'].includes(normCode(c1))) return er.textContent = 'That is too easy to guess';
      if (normCode(c1) !== normCode(c2)) return er.textContent = 'The two codes are not the same';
      if (!token() || !ROOT_ID) return er.textContent = 'Connect to Google first, so your other devices learn the code';
      b.disabled = true; b.textContent = 'Saving…';
      try { await setCode(c1); closeSheet(); toast(forceNew ? 'Secret code changed ✓' : 'Secret code is on ✓'); render(); }
      catch (e) { b.disabled = false; b.textContent = forceNew ? 'Save' : 'Turn on'; handleErr(e); }
    });
    setTimeout(() => { const i = $('#c1', bd); if (i) i.focus(); }, 250);
    return;
  }
  sheet(`<h3>Secret code</h3><p class="sub">On. ${isTrusted() ? 'This is your trusted device, so you can change the code here without the old one.' : 'This device asks for the code.'}</p>
    <button class="opt" data-a="change"><span class="oi">${ico('edit')}</span>Change secret code</button>
    ${isTrusted() ? `<button class="opt" data-a="untrust"><span class="oi">${ico('phone')}</span>Stop trusting this device</button>` : `<button class="opt" data-a="trust"><span class="oi">${ico('phone')}</span>Make this my trusted device</button>`}
    <button class="opt danger" data-a="off"><span class="oi">${ico('trash')}</span>Turn off secret code</button>`, (a) => {
    if (a === 'change') return isTrusted() ? codeSettings(true) : askCodeSheet('Current secret code', 'Type your current code first.', () => codeSettings(true));
    if (a === 'trust') return askCodeSheet('Trust this device?', 'Type your secret code. After this, this device only needs your PIN.', () => { localStorage.setItem(LS.trusted, '1'); closeSheet(); toast('This is now your trusted device'); render(); });
    if (a === 'untrust') { localStorage.removeItem(LS.trusted); sessionStorage.setItem(SS.codeOk, '1'); closeSheet(); toast('This device will ask for the code next time'); return render(); }
    const turnOff = async () => { try { await removeCode(); closeSheet(); toast('Secret code is off'); render(); } catch (e) { closeSheet(); handleErr(e); } };
    if (a === 'off') return isTrusted()
      ? sheet(`<h3>Turn off secret code?</h3><p class="note">All your devices will then only need the PIN.</p><div class="row"><button data-a="close">Cancel</button><button class="danger" data-a="yes">Turn off</button></div>`, (x) => { if (x === 'yes') turnOff(); })
      : askCodeSheet('Turn off secret code?', 'Type your secret code. All your devices will then only need the PIN.', turnOff, 'Turn off');
  });
}
/* ------------------------------------------------------------------ Face ID (passkey + PRF: Face ID releases a secret that unlocks the PIN key) */
const faceState = () => { try { return JSON.parse(localStorage.getItem(LS.faceid) || 'null'); } catch { return null; } };
const faceSupported = () => !!(window.PublicKeyCredential && navigator.credentials && window.isSecureContext);
async function prfWrapKey(prfOut) {
  const base = await crypto.subtle.importKey('raw', prfOut, 'HKDF', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt: enc.encode('sentra-faceid'), info: enc.encode('wrap') }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
async function facePrf(credId, salt) {
  const cred = await navigator.credentials.get({ publicKey: {
    challenge: crypto.getRandomValues(new Uint8Array(32)), rpId: location.hostname, userVerification: 'required', timeout: 60000,
    allowCredentials: [{ type: 'public-key', id: unb64(credId) }],
    extensions: { prf: { eval: { first: unb64(salt) } } } } });
  const r = cred.getClientExtensionResults();
  const out = r && r.prf && r.prf.results && r.prf.results.first;
  if (!out) throw new Error('noprf');
  return out;
}
async function enableFaceId() {
  if (!faceSupported()) return toast('Face ID is not available in this browser', 3500);
  const rawB64 = sessionStorage.getItem(SS.key); if (!rawB64) return toast('Unlock with your PIN first');
  const salt = b64(crypto.getRandomValues(new Uint8Array(32)));
  let cred;
  try {
    cred = await navigator.credentials.create({ publicKey: {
      rp: { name: 'SENTRA', id: location.hostname },
      user: { id: crypto.getRandomValues(new Uint8Array(16)), name: 'SENTRA', displayName: 'SENTRA unlock' },
      challenge: crypto.getRandomValues(new Uint8Array(32)),
      pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
      authenticatorSelection: { authenticatorAttachment: 'platform', residentKey: 'preferred', userVerification: 'required' },
      timeout: 60000, extensions: { prf: { eval: { first: unb64(salt) } } } } });
  } catch (e) { if (e.name !== 'NotAllowedError') toast('Could not turn on Face ID: ' + e.message, 4000); return; }
  const credId = b64(cred.rawId);
  const ext = cred.getClientExtensionResults() || {};
  if (ext.prf && ext.prf.enabled === false) return faceUnsupportedNote();
  let out = ext.prf && ext.prf.results && ext.prf.results.first;
  try { if (!out) out = await facePrf(credId, salt); }
  catch (e) { if (e.message === 'noprf') return faceUnsupportedNote(); if (e.name !== 'NotAllowedError') toast('Could not turn on Face ID: ' + e.message, 4000); return; }
  const wk = await prfWrapKey(out);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, wk, unb64(rawB64));
  localStorage.setItem(LS.faceid, JSON.stringify({ credId, salt, iv: b64(iv), ct: b64(ct) }));
  toast('Face ID is on ✓'); render();
}
function faceUnsupportedNote() {
  sheet(`<h3>Face ID can't be used here</h3><p class="note">This iPhone or browser can't give SENTRA the secure Face ID unlock it needs. It works on <b>iOS 18 or newer</b>. Your PIN keeps working as normal.</p><div class="row"><button class="primary" data-a="close">OK</button></div>`);
}
function disableFaceId(quiet) { localStorage.removeItem(LS.faceid); if (!quiet) { toast('Face ID is off'); render(); } }
async function unlockWithFace() {
  const f = faceState(); if (!f) return false;
  const out = await facePrf(f.credId, f.salt);
  const wk = await prfWrapKey(out);
  const raw = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(f.iv) }, wk, unb64(f.ct)));
  await unlockWith(raw); return true;
}
function lockNow() {
  AES = null; THUMBS.forEach(u => URL.revokeObjectURL(u)); THUMBS.clear(); thumbQueue = []; sessionStorage.removeItem(SS.key); sessionStorage.removeItem(SS.unlockedAt); sessionStorage.removeItem(SS.codeOk);
  closeSheet(); closeViewer(); $$('.wcrop').forEach(x => x.remove()); if (typeof CARD_URL !== 'undefined') { CARD_URL.forEach(c => c.url && URL.revokeObjectURL(c.url)); CARD_URL.clear(); } S.route = { name: 'home' }; window.scrollTo(0, 0); renderLock();
}
async function resumeFromSession() {
  const k = sessionStorage.getItem(SS.key); const at = Number(sessionStorage.getItem(SS.unlockedAt) || 0);
  const hiddenAt = Number(sessionStorage.getItem(SS.hiddenAt) || 0);
  if (!k || !at) return false;
  const redirecting = Date.now() - Number(sessionStorage.getItem(SS.redirecting) || 0) < 120000;
  sessionStorage.removeItem(SS.redirecting);
  if (!redirecting && hiddenAt && Date.now() - hiddenAt > lockAfterMs()) return false;
  AES = await importAes(unb64(k)); return true;
}
const lockAfterMs = () => Number(localStorage.getItem(LS.lockAfter) ?? 60000);
document.addEventListener('visibilitychange', () => {
  const redirecting = Date.now() - Number(sessionStorage.getItem(SS.redirecting) || 0) < 120000;
  if (document.hidden) { if (redirecting) return; sessionStorage.setItem(SS.hiddenAt, Date.now()); if (lockAfterMs() === 0 && AES && !busyAdding()) lockNow(); }
  else {
    const h = Number(sessionStorage.getItem(SS.hiddenAt) || 0);
    sessionStorage.removeItem(SS.hiddenAt);
    // choosing a photo or using the camera gets a few minutes before the app locks
    if (AES && h && Date.now() - h > (busyAdding() ? Math.max(lockAfterMs(), 180000) : lockAfterMs())) lockNow();
    else if (AES) silentReconnect();
  }
});

let lockKeyHandler = null;
// static background decoration for the PIN screen (thin light curves + aurora waves)
const LOCK_BG = `<svg class="lockbg top" viewBox="0 0 400 260" preserveAspectRatio="none" aria-hidden="true">
  <path d="M-20 200 C 90 120, 180 150, 260 90 S 380 10, 430 -10" fill="none" stroke="#fff" stroke-opacity=".65" stroke-width="1.6"/>
  <path d="M-20 160 C 70 90, 170 120, 250 60 S 370 -20, 430 -30" fill="none" stroke="#fff" stroke-opacity=".45" stroke-width="1.2"/>
  <path d="M-20 235 C 60 175, 140 200, 230 140 S 360 60, 430 40" fill="none" stroke="#fff" stroke-opacity=".35" stroke-width="1"/>
</svg>
<svg class="lockbg bottom" viewBox="0 0 400 200" preserveAspectRatio="none" aria-hidden="true">
  <defs>
    <linearGradient id="lbg1" x1="0" x2="1"><stop offset="0" stop-color="#20C5D8" stop-opacity=".55"/><stop offset=".45" stop-color="#2878F0" stop-opacity=".35"/><stop offset="1" stop-color="#7657E8" stop-opacity=".25"/></linearGradient>
    <linearGradient id="lbg2" x1="0" x2="1"><stop offset="0" stop-color="#7657E8" stop-opacity=".18"/><stop offset=".6" stop-color="#C44DEB" stop-opacity=".3"/><stop offset="1" stop-color="#F16B91" stop-opacity=".5"/></linearGradient>
    <linearGradient id="lbg3" x1="0" x2="1"><stop offset="0" stop-color="#20C5D8" stop-opacity=".25"/><stop offset=".5" stop-color="#F16B91" stop-opacity=".25"/><stop offset="1" stop-color="#FF9B55" stop-opacity=".45"/></linearGradient>
  </defs>
  <path d="M0 120 C 90 70, 170 120, 260 110 S 360 60, 400 40 V200 H0z" fill="url(#lbg2)"/>
  <path d="M0 140 C 80 100, 160 150, 250 150 S 350 120, 400 110 V200 H0z" fill="url(#lbg1)"/>
  <path d="M0 175 C 100 150, 200 185, 300 170 S 380 150, 400 150 V200 H0z" fill="url(#lbg3)"/>
  <path d="M0 140 C 80 100, 160 150, 250 150 S 350 120, 400 110" fill="none" stroke="#fff" stroke-opacity=".7" stroke-width="1.2"/>
  <path d="M0 175 C 100 150, 200 185, 300 170 S 380 150, 400 150" fill="none" stroke="#fff" stroke-opacity=".6" stroke-width="1"/>
</svg>`;
function renderLock() {
  lastAppHtml = '';
  const p = pinState();
  const mode = p ? 'enter' : 'create';
  let entered = '', first = null, busy = false;
  const app = $('#app');
  const keyboard = matchMedia('(hover: hover) and (pointer: fine)').matches;
  const draw = (msg = '', title) => {
    const until = Number(localStorage.getItem(LS.lockUntil) || 0);
    const waiting = until > Date.now();
    app.innerHTML = `<div class="lockwrap">${LOCK_BG}
      <div class="lock">
        <div class="brand">
          <span class="ringed"><img class="emblem" src="icons/emblem.png?v=${VERSION}" alt="SENTRA"></span>
          <div class="wm">SENTRA</div>
          <p class="tag">Your private document vault</p>
        </div>
        <div class="auth">
          ${mode === 'enter' && faceState() ? `<button class="lockbadge face" data-k="face" aria-label="Unlock with Face ID">${ico('faceid')}</button>` : `<span class="lockbadge"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 10V7a5 5 0 0 1 10 0v3h.5A2.5 2.5 0 0 1 20 12.5v7a2.5 2.5 0 0 1-2.5 2.5h-11A2.5 2.5 0 0 1 4 19.5v-7A2.5 2.5 0 0 1 6.5 10zm2 0h6V7a3 3 0 0 0-6 0zm3 4a1.6 1.6 0 0 0-.8 3V19h1.6v-2a1.6 1.6 0 0 0-.8-3z" fill="currentColor"/></svg></span>`}
          <h1 class="prompt">${esc(title || (mode === 'create' ? (first ? 'Type the same PIN again' : 'Create a 6-digit PIN') : 'Enter your PIN'))}</h1>
          ${mode === 'enter' && faceState() && !title ? '<p class="facehint">or tap the face to use Face ID</p>' : ''}
          <div class="dots" id="dots">${Array.from({ length: 6 }, (_, i) => `<span class="${i < entered.length ? 'on' : ''}"></span>`).join('')}</div>
          <div class="err" id="err">${esc(waiting ? `Too many wrong tries. Wait ${Math.ceil((until - Date.now()) / 1000)}s` : msg)}</div>
          <div class="pad">
            ${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => `<button class="key" data-k="${n}" ${waiting ? 'disabled' : ''}>${n}</button>`).join('')}
            <button class="ghost forgot" data-k="forgot">${mode === 'enter' ? 'Forgot?' : ''}</button>
            <button class="key" data-k="0" ${waiting ? 'disabled' : ''}>0</button>
            <button class="ghost del" data-k="del" aria-label="Delete"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21 5H9l-6 7 6 7h12a1 1 0 0 0 1-1V6a1 1 0 0 0-1-1z" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"/><path d="m12.5 9.5 5 5m0-5-5 5" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/></svg></button>
          </div>
          ${keyboard ? '<p class="hint">You can also type your PIN on the keyboard</p>' : ''}
        </div>
      </div></div>`;
    if (waiting) setTimeout(() => { if (!AES && $('.lock')) draw(); }, 1000);
  };
  const press = async (k) => {
    if (busy) return;
    if (Number(localStorage.getItem(LS.lockUntil) || 0) > Date.now()) return;
    if (k === 'del') { entered = entered.slice(0, -1); return draw(); }
    if (k === 'forgot') { if (mode === 'enter') forgotPin(); return; }
    if (k === 'face') {
      busy = true;
      try { if (await unlockWithFace()) return done(); }
      catch (e) { if (e.name !== 'NotAllowedError') draw(e.message === 'noprf' ? 'Face ID could not unlock. Use your PIN.' : 'Face ID did not work. Use your PIN.'); }
      finally { busy = false; }
      return;
    }
    if (entered.length >= 6) return;
    entered += k; draw();
    if (entered.length < 6) return;
    busy = true; await sleep(80);
    try {
      if (mode === 'create') {
        if (!first) { first = entered; entered = ''; return draw(); }
        if (first !== entered) { first = null; entered = ''; shake(); return draw('PINs did not match — start again'); }
        draw('', 'Setting up…'); await createPin(entered); return done();
      }
      draw('', 'Checking…');
      if (await verifyPin(entered)) return done();
      const fails = Number(localStorage.getItem(LS.fails) || 0) + 1; localStorage.setItem(LS.fails, fails);
      if (fails >= 5) localStorage.setItem(LS.lockUntil, Date.now() + 30000 * Math.pow(2, fails - 5));
      entered = ''; shake(); draw(fails >= 5 ? '' : `Wrong PIN (${5 - fails} tries left before a wait)`);
    } finally { busy = false; }
  };
  const done = () => { app.onclick = null; document.removeEventListener('keydown', lockKeyHandler); lockKeyHandler = null; start(); };
  draw();
  if (mode === 'enter' && faceState() && !document.hidden) setTimeout(() => { if (!AES && !busy && !entered) press('face'); }, 350);
  app.onclick = (e) => { const b = e.target.closest('button[data-k]'); if (b && !b.disabled) press(b.dataset.k); };
  if (lockKeyHandler) document.removeEventListener('keydown', lockKeyHandler);
  lockKeyHandler = (e) => {
    if ($('#sheet-root').children.length || AES) return;
    if (/^[0-9]$/.test(e.key)) { e.preventDefault(); press(e.key); }
    else if (e.key === 'Backspace' || e.key === 'Delete') { e.preventDefault(); press('del'); }
  };
  document.addEventListener('keydown', lockKeyHandler);
  function shake() { setTimeout(() => { const d = $('#dots'); d && d.classList.add('shake'); }, 0); }
}
async function forgotPin() {
  if (codeState()) return askCodeSheet('Forgot your PIN?', 'Type your secret code to reset SENTRA on this device.', () => forgotPinSheet(true));
  forgotPinSheet(false);
}
async function forgotPinSheet(codeOk) {
  const waiting = (await idbKeys('queue').catch(() => [])).length;
  sheet(`
    <h3>Forgot your PIN?</h3>
    <p class="note">You can reset SENTRA on this phone. Your documents stay safe in Google Drive and come back after you connect again. Only the copies saved on this phone are removed.</p>
    ${waiting ? `<div class="banner pending"><span class="grow"><b>⚠️ ${waiting} document${waiting > 1 ? 's are' : ' is'} still waiting to upload</b><br><small>${waiting > 1 ? 'They are' : 'It is'} only on this phone and will be lost if you reset. If you can, remember your PIN and upload ${waiting > 1 ? 'them' : 'it'} first.</small></span></div>` : ''}
    <p class="note">After the reset you will create a new PIN and <b>sign in to Google again</b> to see your documents.</p>
    <div class="row"><button data-a="close">Cancel</button><button class="danger" data-a="reset">${waiting ? 'Reset anyway' : 'Reset this phone'}</button></div>`,
    async (a) => { if (a === 'reset') { await resetDevice(codeOk); location.reload(); } closeSheet(); });
}
async function resetDevice(keepCode = false) {
  for (const st of ['files', 'meta', 'queue']) await idbClear(st).catch(() => {});
  const keep = keepCode ? [LS.code, LS.trusted] : [];
  Object.values(LS).filter(k => !keep.includes(k)).forEach(k => localStorage.removeItem(k));
  Object.values(SS).forEach(k => sessionStorage.removeItem(k));
}

/* ------------------------------------------------------------------ sheets */
function sheet(html, onAction) {
  const root = $('#sheet-root');
  root.innerHTML = `<div class="backdrop"><div class="sheet"><div class="grab"></div>${html}</div></div>`;
  const bd = $('.backdrop', root);
  bd.addEventListener('click', (e) => {
    if (e.target === bd) { if (bd.dataset.busy) return; return closeSheet(); }
    const b = e.target.closest('[data-a]'); if (!b) return;
    if (b.dataset.a === 'close') return closeSheet();
    onAction && onAction(b.dataset.a, b);
  });
  return bd;
}
function closeSheet() { $('#sheet-root').innerHTML = ''; }
const sheetEl = () => $('#sheet-root .backdrop');
function ask(title, { value = '', placeholder = '', ok = 'Save', sub = '' } = {}) {
  return new Promise(res => {
    const bd = sheet(`<h3>${esc(title)}</h3>${sub ? `<p class="sub">${esc(sub)}</p>` : ''}
      <div class="field"><input id="askv" value="${esc(value)}" placeholder="${esc(placeholder)}" autocomplete="off"></div>
      <div class="row"><button data-a="close">Cancel</button><button class="primary" data-a="ok">${esc(ok)}</button></div>`,
      (a) => { if (a === 'ok') { const v = $('#askv').value.trim(); closeSheet(); res(v || null); } });
    const inp = $('#askv'); setTimeout(() => { inp.focus(); const dot = value.lastIndexOf('.'); inp.setSelectionRange(0, dot > 0 ? dot : value.length); }, 50);
    inp.addEventListener('keydown', e => { if (e.key === 'Enter') { const v = inp.value.trim(); closeSheet(); res(v || null); } });
    bd.addEventListener('click', e => { if (e.target === bd || e.target.closest('[data-a=close]')) res(null); });
  });
}
function confirmBox(title, text, okLabel = 'Delete', cls = 'danger') {
  return new Promise(res => {
    const bd = sheet(`<h3>${esc(title)}</h3><p class="note">${esc(text)}</p>
      <div class="row"><button data-a="close">Cancel</button><button class="${cls}" data-a="ok">${esc(okLabel)}</button></div>`,
      (a) => { if (a === 'ok') { closeSheet(); res(true); } });
    bd.addEventListener('click', e => { if (e.target === bd || e.target.closest('[data-a=close]')) res(false); });
  });
}
function pickSection(title, excludeId) {
  return new Promise(res => {
    const tree = (id, depth) => subFolders(id).map(f => (f.id === excludeId ? '' : `<button class="opt sub" data-a="s" data-id="${f.id}" style="padding-left:${14 + depth * 22}px"><span class="oi">${ico('folder')}</span>${esc(f.name)}</button>`) + tree(f.id, depth + 1)).join('');
    const opts = S.sections.map(s => (s.id === excludeId ? `<div class="opt here">${catIcon(s.name, s.id).html}${esc(s.name)}<span class="v">here now</span></div>` : `<button class="opt" data-a="s" data-id="${s.id}">${catIcon(s.name, s.id).html}${esc(s.name)}</button>`) + tree(s.id, 1)).join('');
    const bd = sheet(`<h3>${esc(title)}</h3>${opts}`, (a, b) => { if (a === 's') { closeSheet(); res(b.dataset.id); } });
    bd.addEventListener('click', e => { if (e.target === bd) res(null); });
  });
}

/* ------------------------------------------------------------------ rendering */
// Screens are only redrawn when something changed, and never while a finger is on the screen
// (a redraw under the finger swallows the tap, which made buttons feel unclickable).
let lastAppHtml = '', pointerDown = false, renderQueued = false;
Object.defineProperty(window, 'APP_SCREEN', { set(h) {
  const app = $('#app');
  if (h === lastAppHtml && app.firstElementChild && app.firstElementChild.classList.contains('screen')) return;
  lastAppHtml = h;
  // parts marked data-keep that did not change are kept as they are, so pictures in them never blink
  const keep = new Map(); $$('[data-keep]', app).forEach(el => keep.set(el.dataset.keep, el));
  app.innerHTML = h;
  $$('[data-keep]', app).forEach(el => { const old = keep.get(el.dataset.keep); if (old) el.replaceWith(old); });
} });
function hashStr(t) { let h = 0; for (let i = 0; i < t.length; i++) h = (h * 31 + t.charCodeAt(i)) | 0; return (h >>> 0).toString(36); }
document.addEventListener('pointerdown', () => { pointerDown = true; }, true);
const pointerUp = () => { pointerDown = false; if (renderQueued) { renderQueued = false; setTimeout(render, 350); } };
document.addEventListener('pointerup', pointerUp, true);
document.addEventListener('pointercancel', pointerUp, true);
function render() {
  if (!AES) return;
  const gate = gateState(); if (gate) { closeViewer(); closeSheet(); return renderGate(gate); }
  if (pointerDown) { renderQueued = true; return; }
  const r = S.route;
  const y = window.scrollY;
  if (r.name === 'home') renderHome();
  else if (r.name === 'section') renderSection(r.id);
  else if (r.name === 'settings') renderSettings();
  else if (r.name === 'search') renderSearch();
  else if (r.name === 'shared') renderShared();
  else if (r.name === 'friend') renderFriend();
  else if (r.name === 'wallet') renderWallet();
  if (S._keepScroll) window.scrollTo(0, y);
  S._keepScroll = true;
  const t = $('.topbar'); t && t.classList.toggle('scrolled', window.scrollY > 4);
  loadThumbs();
}
function go(route) { S.route = route; S._keepScroll = false; S.filter = 'all'; S.sel = null; window.scrollTo(0, 0); render(); }
function viewToggle(key, current) {
  if (key === 'homeView') return `<div class="seg" role="group" aria-label="Layout">${[['carousel', 'carousel', '3D carousel'], ['grid', 'grid', 'Cards'], ['small', 'small', 'Small squares'], ['list', 'list', 'List']].map(([v, ic, l]) =>
    `<button class="${current === v ? 'on' : ''}" data-view="${key}:${v}" aria-label="${l}">${ico(ic)}</button>`).join('')}</div>`;
  return `<div class="seg" role="group" aria-label="View">
    <button class="${current === 'list' ? 'on' : ''}" data-view="${key}:list" aria-label="List view">${ico('list')}</button>
    <button class="${current === 'grid' ? 'on' : ''}" data-view="${key}:grid" aria-label="Grid view">${ico('grid')}</button></div>`;
}
function pendingBanner() {
  if (!S.pending) return '';
  return `<div class="banner pending"><span class="grow"><b>Waiting to upload: ${S.pending}</b><br><small>Saved on this phone only. Keep SENTRA open with internet to send ${S.pending > 1 ? 'them' : 'it'} to Drive.</small></span>${navigator.onLine && token() ? '<button data-act="flush">Upload now</button>' : ''}</div>`;
}
function statusLine() {
  const when = S.listedAt ? new Date(S.listedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '';
  let cls, icon, text;
  if (!navigator.onLine) { cls = 'off'; icon = 'cloud'; text = 'Offline · showing documents saved on this phone'; }
  else if (S.loading) { cls = 'sync'; icon = 'refresh'; text = 'Syncing with Google Drive…'; }
  else if (!token()) { cls = 'off'; icon = 'cloud'; text = 'Not connected to Google Drive' + (when ? ` · last synced ${when}` : ''); }
  else if (S.syncError) { cls = 'fail'; icon = 'x'; text = 'Sync failed · tap ⟳ to try again'; }
  else if (S.listedAt) { cls = 'ok'; icon = 'check'; text = `Synced with Google Drive · ${when}`; }
  else return '';
  return `<div class="status"><span class="dot ${cls}">${ico(icon)}</span>${esc(text)}</div>`;
}
// small sync state on the refresh button: a coloured dot and a word or time under it
function syncBadge() {
  const when = S.listedAt ? new Date(S.listedAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : '';
  let cls = '', word = '';
  if (!navigator.onLine) { cls = 'off'; word = 'Offline'; }
  else if (S.loading) { cls = 'sync'; word = 'Syncing'; }
  else if (!token()) { cls = 'off'; word = 'Not connected'; }
  else if (S.syncError) { cls = 'fail'; word = 'Failed'; }
  else if (S.listedAt) { cls = 'ok'; word = when; }
  const label = { ok: 'Synced with Google Drive at ' + when, fail: 'Sync failed, tap to try again', off: word, sync: 'Syncing with Google Drive' }[cls] || 'Refresh';
  return `<button class="iconbtn${S.loading ? ' spinning' : ''}" data-act="refresh" aria-label="${esc(label)}">${ico('refresh')}${cls ? `<span class="sdot ${cls}"></span>` : ''}</button>${word ? `<small class="stime ${cls}">${esc(word)}</small>` : ''}`;
}
function signInBanner() {
  if (token() || !navigator.onLine) return '';
  const first = !localStorage.getItem(LS.consented);
  return `<div class="banner"><span class="grow"><b>${first ? 'Connect your Google Drive' : 'Reconnect to Google Drive'}</b><br><small>${first ? 'SENTRA keeps your documents in your own Drive.' : 'Google asks SENTRA to sign in again from time to time.'}</small></span><button data-act="signin">${first ? 'Connect' : 'Reconnect'}</button></div>`;
}
const folderById = (id) => (S.folders || []).find(x => x.id === id);
const subFolders = (id) => (S.folders || []).filter(x => x.parent === id).sort((a, b) => a.name.localeCompare(b.name));
function topSec(id) { let f = folderById(id), n = 0; while (f && n++ < 8) { id = f.parent; f = folderById(id); } return id; }
function folderPath(id) { const out = []; let f = folderById(id), n = 0; while (f && n++ < 8) { out.unshift(f.name); id = f.parent; f = folderById(id); } return [sectionName(id), ...out].filter(Boolean).join(' › '); }
function countDocs(id) { return (S.files[id] || []).length + subFolders(id).reduce((t, f) => t + countDocs(f.id), 0); }
function allFolderIds(id) { return [id, ...subFolders(id).flatMap(f => allFolderIds(f.id))]; }
function allFiles() { return Object.entries(S.files).flatMap(([fid, list]) => list.map(f => ({ ...f, _sec: fid }))); }
function sectionName(id) { if (S.sharedNames && S.sharedNames[id]) return S.sharedNames[id]; if (id && id === S.walletId) return 'Wallet'; return ROOT_ID && id === ROOT_ID ? 'Unsorted' : (S.sections.find(s => s.id === id) || folderById(id) || {}).name || ''; }

function thumbBox(f, cls) {
  return `<div class="${cls}" ${canThumb(f) ? `data-thumb="${f.id}"` : ''}>${THUMBS.has(f.id) ? `<img src="${THUMBS.get(f.id)}" alt="">` : fileIcon(f)}</div>`;
}
const selBox = (f) => S.sel ? `<span class="selbox ${S.sel.has(f.id) ? 'on' : ''}">${ico('check')}</span>` : '';
function fileRow(f, showSection = false) {
  const off = S.offlineIds.has(f.id);
  const bits = [showSection ? esc(folderPath(f._sec)) : '', esc(typeLabel(f)), fmtSize(f.size), fmtDate(f.modifiedTime)].filter(Boolean).join(' · ');
  return `<div class="file ${S.sel && S.sel.has(f.id) ? 'picked' : ''}" data-open="${f.id}">
    ${selBox(f)}${thumbBox(f, 'ic')}
    <div class="meta"><div class="t">${esc(f.name)}</div>
      <div class="s"><span>${bits}</span>${off ? '<span class="badge">Offline</span>' : ''}</div></div>
    ${S.sel ? '' : `<button class="more" data-more="${f.id}" aria-label="More options">${ico('more')}</button>`}</div>`;
}
function fileCard(f) {
  const off = S.offlineIds.has(f.id);
  return `<div class="fcard ${S.sel && S.sel.has(f.id) ? 'picked' : ''}" data-open="${f.id}">
    ${thumbBox(f, 'th')}${selBox(f)}
    <div class="cap"><div class="nm">${esc(f.name)}</div>${S.sel ? '' : `<button class="more" data-more="${f.id}" aria-label="More options">${ico('more')}</button>`}</div>
    ${off ? '<span class="offdot" title="Saved on this phone"></span>' : ''}</div>`;
}
function fmtGB(n) { const g = n / 1073741824; return g >= 10 ? g.toFixed(0) + ' GB' : g >= 1 ? g.toFixed(1) + ' GB' : (n / 1048576).toFixed(0) + ' MB'; }
function overview() {
  const total = allFiles().length;
  const q = JSON.parse(localStorage.getItem(LS.quota) || 'null');
  const right = q && q.limit
    ? `<div class="part"><span class="oic">${ico('cloud')}</span><div style="flex:1;min-width:0">
        <div class="big">${fmtGB(q.usage)}</div><div class="lbl">of ${fmtGB(q.limit)} used</div>
        <div class="bar"><i style="width:${Math.max(2, Math.min(100, q.usage / q.limit * 100)).toFixed(1)}%"></i></div></div></div>`
    : q ? `<div class="part"><span class="oic">${ico('cloud')}</span><div><div class="big">${fmtGB(q.usage)}</div><div class="lbl">Drive storage used</div></div></div>` : '';
  return `<div class="overview"><div class="part"><span class="oic">${ico('doc')}</span><div><div class="big">${total}</div><div class="lbl">Documents</div></div></div>${right ? '<span class="sep"></span>' + right : ''}</div>`;
}

function setupCarousel() {
  const el = $('#carousel'); if (!el) return;
  const cards = [...el.children], dots = [...($('#cdots') || { children: [] }).children];
  let raf = 0;
  const paint = () => {
    raf = 0;
    const mid = el.scrollLeft + el.clientWidth / 2; let best = 0, bd = 1e9;
    cards.forEach((c, i) => {
      const d = (c.offsetLeft + c.offsetWidth / 2 - mid) / c.offsetWidth;
      const a = Math.max(-1.4, Math.min(1.4, d));
      c.style.transform = `perspective(900px) rotateY(${-a * 28}deg) scale(${1 - Math.min(Math.abs(a), 1) * 0.14})`;
      c.style.opacity = String(1 - Math.min(Math.abs(a), 1.4) * 0.35);
      c.style.zIndex = String(100 - Math.round(Math.abs(a) * 10));
      if (Math.abs(d) < bd) { bd = Math.abs(d); best = i; }
    });
    dots.forEach((t, i) => t.classList.toggle('on', i === best));
    S.carX = el.scrollLeft;
  };
  el.addEventListener('scroll', () => { if (!raf) raf = requestAnimationFrame(paint); }, { passive: true });
  if (S.carX) el.scrollLeft = S.carX;
  paint();
}
function bottomNav(active, canAdd = true) {
  const b = (act, icon, label, on, extra = '') => `<button class="${on ? 'on' : ''}" data-act="${act}" aria-label="${label}">${ico(icon)}<span>${label}</span>${extra}</button>`;
  return `<nav class="dock" aria-label="Main">
    ${b('nav-home', 'home', 'Home', active === 'home')}
    ${b('nav-search', 'search', 'Search', active === 'search')}
    <button class="coin ${canAdd ? '' : 'off'}" data-act="add" aria-label="Add documents">${ico('plus')}</button>
    ${b('nav-shared', 'users', 'Shared', active === 'shared', friendRequests().length ? '<i class="ndot"></i>' : '')}
    ${b('settings', 'gear', 'Settings', active === 'settings')}</nav>`;
}
const me_ = () => JSON.parse(localStorage.getItem(LS.user) || 'null') || {};
const initial = () => esc(((me_().name || me_().email || 'S').trim()[0] || 'S').toUpperCase());
function greeting(exp) {
  const h = new Date().getHours();
  const part = h < 5 || h >= 21 ? 'Up late' : h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
  const first = (me_().name || '').split(' ')[0];
  const soon = exp.length;
  const line = !allFiles().length ? 'Your private<br>document vault.' : soon ? `${soon} document${soon === 1 ? ' is' : 's are'}<br>expiring soon.` : 'Everything is safe<br>and in order.';
  return `<div class="hello"><small>${part}${first ? ', ' + esc(first) : ''}</small><h1>${line}</h1></div>`;
}
/* ---- expiry dates read from document details ---- */
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
function parseDate(v) {
  v = normDigits(String(v || '')).trim().toLowerCase();
  let m = v.match(/^(\d{4})[\/\-.](\d{1,2})[\/\-.](\d{1,2})/);
  if (m) return new Date(+m[1], +m[2] - 1, +m[3]);
  m = v.match(/^(\d{1,2})[\/\-. ]+([a-z]{3,}|\d{1,2})[\/\-. ,]+(\d{2,4})/);
  if (!m) return null;
  const mon = /\d/.test(m[2]) ? +m[2] - 1 : MONTHS.indexOf(m[2].slice(0, 3));
  let y = +m[3]; if (y < 100) y += 2000;
  if (mon < 0 || mon > 11) return null;
  const d = new Date(y, mon, +m[1]); return isNaN(d) ? null : d;
}
function expiryOf(f) {
  const rows = detailRows(f);
  const r = rows.find(x => x.key === 'expiry') || rows.find(x => /expir|valid until|valid till|expiry|تاريخ الانتهاء/i.test(x.label || ''));
  const d = r && parseDate(r.value); return d;
}
function warnDays(f) { const t = readProps(f).type; return t === 'passport' ? 270 : ['emirates_id', 'visa', 'licence', 'cnic'].includes(t) ? 90 : 60; }
function expiring() {
  const today = new Date(); today.setHours(0, 0, 0, 0);
  return allFiles().map(f => { const d = expiryOf(f); return d ? { f, d, days: Math.round((d - today) / 864e5) } : null; })
    .filter(x => x && x.days <= warnDays(x.f)).sort((a, b) => a.days - b.days);
}
const leftText = (n) => n < 0 ? `Expired ${-n === 1 ? 'yesterday' : -n < 60 ? -n + ' days ago' : Math.round(-n / 30) + ' months ago'}` : n === 0 ? 'Expires today' : n < 60 ? `${n} day${n === 1 ? '' : 's'} left` : `${Math.round(n / 30)} months left`;
function expiryCard(exp) {
  if (!exp.length) return '';
  const top = exp.slice(0, 3);
  return `<div class="metal"><div class="sheen"></div>
    <div class="lab">${ico('clock')}Expiring soon</div>
    <div class="bigt"><span class="gold-txt" data-count="${exp.length}">${exp.length}</span> document${exp.length === 1 ? '' : 's'}</div>
    <div class="msub">Renew ${exp.length === 1 ? 'it' : 'them'} before the date${exp.length === 1 ? '' : 's'} below.</div>
    <div class="exp">${top.map(e => `<button data-open="${e.f.id}"><div class="r"><b>${esc(e.f.name.replace(/\.[a-z0-9]{2,4}$/i, ''))}</b><em class="${e.days < 0 || (readProps(e.f).type === 'passport' && e.days < 183) ? 'late' : e.days > 60 ? 'calm' : ''}">${leftText(e.days)}</em></div>
      <div class="rail"><i style="width:${Math.max(4, Math.min(100, (e.days / warnDays(e.f)) * 100)).toFixed(0)}%"></i></div>${readProps(e.f).type === 'passport' && e.days >= 0 && e.days < 183 ? '<div class="xnote">Most countries need 6 months left to travel</div>' : ''}</button>`).join('')}${exp.length > 3 ? `<div class="msub" style="font-size:13px">and ${exp.length - 3} more</div>` : ''}</div></div>`;
}
function countUp() {
  if (S.counted) return; S.counted = true;
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  $$('[data-count]').forEach(el => { const n = +el.dataset.count; if (!n) return; let t0 = null; const step = (t) => { t0 = t0 || t; const p = Math.min(1, (t - t0) / 900); el.textContent = Math.round(n * (1 - Math.pow(1 - p, 3))); if (p < 1) requestAnimationFrame(step); }; requestAnimationFrame(step); });
}
function homeHeader() {
  return `<div class="topbar homebar"><div class="brandmark"><img src="icons/emblem-128.png?v=${VERSION}" alt=""><span>SENTRA</span></div>
    <span class="rwrap">${syncBadge()}</span><button class="avbtn" data-act="settings" aria-label="Settings">${initial()}</button></div>`;
}
function renderHome() {
  let body;
  const exp = S.sections.length ? expiring() : [];
  if (!S.sections.length) {
    body = S.loading ? '<div class="spinner"></div>' : `<div class="empty">${token() ? `No categories yet.<br><br><button class="bigbtn" data-act="choosecats">Add your categories</button>` : 'Connect to Google Drive to load your documents.'}</div>`;
  } else {
    const loose = (S.files[ROOT_ID] || []).length;
    const hv = view('homeView', 'grid');
    const items = S.sections.map(s => ({ id: s.id, name: s.name, n: countDocs(s.id), shared: s.shared }));
    if (loose) items.push({ id: ROOT_ID, name: 'Unsorted', n: loose });
    const total = allFiles().filter(f => f._sec !== S.walletId).length;
    const head = `<div class="headrow"><h3>Categories</h3><span style="display:flex;align-items:center;gap:10px"><span class="cnt"><span data-count="${total}">${total}</span> document${total === 1 ? '' : 's'}</span>${viewToggle('homeView', hv)}</span></div>`;
    if (hv === 'list') {
      body = head + `<div class="list">${items.map(c => `<div class="file secrow" data-sec-open="${c.id}">${catIcon(c.name, c.id).html}
          <div class="meta"><div class="t">${esc(c.name)}</div><div class="s">${c.n ? c.n + ' document' + (c.n === 1 ? '' : 's') : 'Empty'}</div></div><span class="chev">${ico('right')}</span></div>`).join('')}
        <button class="file secrow addrow" data-act="newsec"><span class="cic">${ico('plus')}</span><div class="meta"><div class="t">New category</div></div></button></div>`;
    } else if (hv === 'small') {
      body = head + `<div class="smallgrid">${items.map(c => `<button class="ssec" data-sec-open="${c.id}">${catIcon(c.name, c.id).html}<span class="nm">${esc(c.name)}</span><span class="ct">${c.n}</span></button>`).join('')}
        <button class="ssec add" data-act="newsec"><span class="cic">${ico('plus')}</span><span class="nm">New</span></button></div>`;
    } else if (hv === 'carousel') {
      body = head + `<div class="carousel" id="carousel">${items.map(c => `
        <button class="csec" data-sec-open="${c.id}"><span class="cglow"></span>${catIcon(c.name, c.id).html}<span class="nm">${esc(c.name)}</span><span class="ct">${c.n} document${c.n === 1 ? '' : 's'}</span><span class="open">Open ${ico('right')}</span></button>`).join('')}
        <button class="csec add" data-act="newsec"><span class="cic">${ico('plus')}</span><span class="nm">New category</span></button></div>
        <div class="cdots" id="cdots">${items.concat([0]).map((_, i) => `<i data-i="${i}"></i>`).join('')}</div>`;
    } else {
      body = head + `<div class="grid">${items.map(c => `
        <button class="sec" data-sec-open="${c.id}">${catIcon(c.name, c.id).html}${c.shared ? `<span class="shb" title="Shared">${ico('users')}</span>` : ''}
          <span style="min-width:0"><div class="nm">${esc(c.name)}</div><div class="ct">${c.n ? c.n + ' document' + (c.n === 1 ? '' : 's') : 'Empty'}</div></span></button>`).join('')}
        <button class="sec add" data-act="newsec"><span class="cic">${ico('plus')}</span><span class="nm">New category</span></button></div>`;
    }
    const recent = allFiles().filter(f => f._sec !== S.walletId).sort((a, b) => new Date(b.modifiedTime || 0) - new Date(a.modifiedTime || 0)).slice(0, 3);
    if (recent.length) body += `<div class="headrow"><h3>Recent</h3><button class="lnkx" data-act="nav-search">Search</button></div><div class="list">${recent.map(f => fileRow(f, true)).join('')}</div>`;
  }
  APP_SCREEN = `<div class="screen">${homeHeader()}
    <div class="content">${updateBanner()}${pendingBanner()}${signInBanner()}
      ${greeting(exp)}${requestNotice()}${walletHome()}${expiryCard(exp)}
      <div style="height:6px"></div>
      ${body}</div>${bottomNav('home')}</div>`;
  setupCarousel(); countUp();
}
/* ---- wallet: cards kept as photos (front on top, back underneath) in a Wallet folder ---- */
const CARD_W = 1600, CARD_H = 1009; // sharp enough to zoom into small text
const WLAST = 'sentra.wlast';
const walletCards = () => (S.walletId && S.files[S.walletId] ? S.files[S.walletId] : []).map(f => ({ ...f, _sec: S.walletId }));
const cardName = (f) => (f.name || 'Card').replace(/\.(jpe?g|png|webp|heic)$/i, '');
// load the wallet pictures early (while the PIN is typed) so the wallet never appears half-built
let WIMG_OK = false;
const WIMG_LOAD = Promise.all(['wallet-front', 'wallet-back', 'wallet-holder'].map(n => { const i = new Image(); i.src = `img/${n}.webp?v=${VERSION}`; return (i.decode ? i.decode() : new Promise(r => { i.onload = r; })).catch(() => {}); }))
  .then(() => { WIMG_OK = true; $$('.wstack,.wholder,.wmini').forEach(el => el.classList.add('ready')); });
// if the pictures are very slow, show the wallet anyway a moment after it is first drawn
let WIMG_T = 0;
function wimgWait() { if (!WIMG_OK && !WIMG_T) WIMG_T = setTimeout(() => { WIMG_OK = true; $$('.wstack,.wholder,.wmini').forEach(el => el.classList.add('ready')); }, 2500); return WIMG_OK ? ' ready' : ''; }
const CARD_URL = new Map(); // id -> { url, two } (this session only)
function cardImg(f) {
  const c = CARD_URL.get(f.id);
  if (c && c.modified === f.modifiedTime) return c;
  if (!c || !c.loading) {
    CARD_URL.set(f.id, { loading: true, modified: f.modifiedTime });
    download(f).then(async (b) => {
      const bmp = await createImageBitmap(b).catch(() => null);
      const two = bmp ? bmp.height / bmp.width > 0.95 : false;
      CARD_URL.set(f.id, { url: URL.createObjectURL(b), two, modified: f.modifiedTime });
      paintCards(f.id);
    }).catch(() => CARD_URL.set(f.id, { failed: true, modified: f.modifiedTime }));
  }
  return null;
}
function cardFace(f, side = 'f', cls = 'cface') {
  const c = cardImg(f);
  if (!c || !c.url) return `<span class="${cls} loading" data-cimg="${f.id}" data-side="${side}"></span>`;
  const pos = c.two ? (side === 'b' ? '0 100%' : '0 0') : '0 0', size = c.two ? '100% 200%' : '100% 100%';
  return `<span class="${cls}" data-cimg="${f.id}" data-side="${side}" style="background-image:url(${c.url});background-size:${size};background-position:${pos}"></span>`;
}
function paintCards(id) {
  const c = CARD_URL.get(id); if (!c || !c.url) return;
  $$(`[data-cimg="${id}"]`).forEach(el => {
    el.classList.remove('loading'); el.style.backgroundImage = `url(${c.url})`;
    el.style.backgroundSize = c.two ? '100% 200%' : '100% 100%';
    el.style.backgroundPosition = c.two && el.dataset.side === 'b' ? '0 100%' : '0 0';
  });
  const fl = $('.wview .wflip'); if (fl && fl.dataset.id === id) fl.classList.toggle('one', !c.two);
}
async function prefetchCards() { for (const f of walletCards()) { try { if (!(await idbGet('files', f.id))) await download(f); } catch { /* try again next time */ } } }
function lastCard(cards) { const id = localStorage.getItem(WLAST); return cards.find(f => f.id === id) || cards[0]; }
function walletHome() {
  const cards = walletCards();
  if (!cards.length && !S.walletId && !token()) return '';
  const label = (n) => n ? n + ' card' + (n === 1 ? '' : 's') : 'Tap to add your first card';
  const text = `<span class="wtext"><span class="wi">${ico('cards')}</span><span class="wbar"></span><span><b>My Wallet</b><small>${label(cards.length)}</small></span></span>`;
  if (!cards.length) return `<div class="headrow"><h3>Wallet</h3></div>
    <button class="wmini${wimgWait()}" data-wallet aria-label="Add your first card"><img class="wbase" src="img/wallet-holder.webp?v=${VERSION}" alt="">${text}</button>`;
  // the card you opened last in front, up to 3 others peeking out just behind it
  const top = lastCard(cards), rest = cards.filter(f => f.id !== top.id).slice(0, 3);
  const stack = [...rest.reverse(), top], m = stack.length;
  const inner = `<button class="wstack${wimgWait()}" data-wallet aria-label="Open wallet" style="--m:${m}">
      <span class="wback"></span>
      ${stack.map((f, k) => `<span class="wpk${k === m - 1 ? ' front' : ''}" style="--k:${k}">${cardFace(f)}</span>`).join('')}
      <span class="wfront"><img class="wfimg" src="img/wallet-front.webp?v=${VERSION}" alt="" decoding="sync">${text}</span>
      <span class="whit" data-wcard="${top.id}" role="button" aria-label="Open ${esc(cardName(top))}"></span>
    </button>`;
  return `<div class="headrow"><h3>Wallet</h3></div><div class="wminiwrap" data-keep="w${hashStr(inner.replace(' ready', ''))}">${inner}</div>`;
}
function renderWallet() {
  const cards = walletCards(), n = cards.length;
  APP_SCREEN = `<div class="screen">
    <div class="topbar"><button class="iconbtn" data-act="back" aria-label="Back">${ico('back')}</button><h2>Wallet</h2><button class="iconbtn" data-addcard aria-label="Add card">${ico('plus')}</button></div>
    <div class="content">${n ? `<div class="wwrap"><div class="wholder${wimgWait()}" style="--n:${n}">
      <span class="wback"></span>
      ${cards.map((f, i) => `<button class="wcard" data-wcard="${f.id}" style="--i:${i}">${cardFace(f)}<span class="wnm">${esc(cardName(f))}</span></button>`).join('')}
      <span class="wfront"><img class="wfimg" src="img/wallet-front.webp?v=${VERSION}" alt="" decoding="sync"><span class="wtext"><span class="wi">${ico('cards')}</span><span class="wbar"></span><span><b>My Wallet</b><small>${n} card${n === 1 ? '' : 's'} · tap one to open</small></span></span>
        <span class="wadd" data-addcard role="button" aria-label="Add card">${ico('plus')}</span></span>
    </div></div><p class="whint">Tap a card to open it</p>`
    : `<div class="empty">No cards yet.<br><br><button class="bigbtn" data-addcard>Add a card</button></div>`}
    </div></div>`;
}

/* card view: big card that flips */
function openCard(f) {
  closeViewer();
  localStorage.setItem(WLAST, f.id);
  const v = document.createElement('div'); v.className = 'viewer wview';
  const paint = () => {
    const c = CARD_URL.get(f.id) || {};
    v.innerHTML = `<div class="vbar"><button class="iconbtn" data-v="close" aria-label="Back">${ico('back')}</button><div class="t">Wallet</div><button class="iconbtn" data-v="cmore" aria-label="More options">${ico('more')}</button></div>
    <div class="vbody"><h1 class="vtitle" data-v="rename">${esc(cardName(f))}</h1>
      <div class="wstage"><div class="wflip${c.url && !c.two ? ' one' : ''}" data-id="${f.id}"><div class="wside f">${cardFace(f, 'f')}</div><div class="wside b">${cardFace(f, 'b')}</div></div></div>
      <div class="wpill"><span class="on">Front</span><span>Back</span></div>
      <div class="vhint">Tap the card to flip it</div>
      <div class="vacts"><button data-v="share">${ico('send')}Send</button><button data-v="retake">${ico('camera')}Retake</button><button data-v="rename">${ico('edit')}Rename</button><button data-v="cmore">${ico('more')}More</button></div>
      ${detailsCard(f)}</div>`;
  };
  paint();
  document.body.appendChild(v);
  const saved = (u) => { f = { ...u, _sec: S.walletId }; replaceFile(S.walletId, u); saveListing(); const old = $('.dcard', v), html = detailsCard(f); if (old) { if (html) old.outerHTML = html; else old.remove(); } else if (html) $('.vacts', v).insertAdjacentHTML('afterend', html); };
  VIEWER_HOOK = { id: f.id, saved };
  const blob = () => download(f);
  v.addEventListener('click', async (e) => {
    const cp = e.target.closest('[data-copy]'); if (cp) return copyText(cp.dataset.copy, cp.classList.contains('drow') ? cp : null);
    const fl = e.target.closest('.wflip');
    if (fl) { if (fl.classList.contains('one')) return toast('This card has no back photo — use Retake to add one'); fl.classList.toggle('back'); $$('.wpill span', v).forEach((s, i) => s.classList.toggle('on', fl.classList.contains('back') ? i === 1 : i === 0)); return; }
    const b = e.target.closest('[data-v]'); if (!b) return;
    const a = b.dataset.v;
    try {
      if (a === 'close') { closeViewer(); render(); }
      if (a === 'share') shareBlob(await blob(), f.name);
      if (a === 'rename') { const n = await ask('Rename card', { value: cardName(f), ok: 'Save' }); if (!n || n === cardName(f)) return; const u = await renameItem(f.id, n + '.jpg'); f = { ...f, ...u }; replaceFile(S.walletId, u); await saveListing(); $('.vtitle', v).textContent = n; toast('Renamed'); render(); }
      if (a === 'retake') addCardFlow(f);
      if (a === 'cmore') cardMenu(f);
      if (a === 'read') readFlow(f, saved);
      if (a === 'details') editDetails(f, readProps(f).type || 'other', detailRows(f), [], saved);
      if (a === 'adddetail') addDetailSheet(f);
      if (a === 'alltext') allTextSheet(f, saved);
    } catch (er) { handleErr(er); }
  });
}
function cardMenu(f) {
  sheet(`<h3>${esc(cardName(f))}</h3>
    <button class="opt" data-a="rename"><span class="oi">${ico('edit')}</span>Rename</button>
    <button class="opt" data-a="retake"><span class="oi">${ico('camera')}</span>Retake photos</button>
    <button class="opt" data-a="share"><span class="oi">${ico('send')}</span>Send</button>
    <button class="opt danger" data-a="remove"><span class="oi">${ico('trash')}</span>Remove from wallet</button>`,
  async (a) => {
    closeSheet();
    const v = $('.wview');
    if (a === 'rename' && v) return $('[data-v="rename"]', v).click();
    if (a === 'retake') return addCardFlow(f);
    if (a === 'share') return shareBlob(await download(f), f.name).catch(handleErr);
    if (a === 'remove') {
      if (!(await confirmBox('Remove this card?', `“${cardName(f)}” will go to the bin in Google Drive. You can restore it from there for 30 days.`, 'Remove'))) return;
      try { await trashItem(f.id); removeFile(S.walletId, f.id); await idbDel('files', f.id).catch(() => {}); await saveListing(); closeViewer(); toast('Card removed'); render(); } catch (e) { handleErr(e); }
    }
  });
}

/* adding a card: photo of the front, then the back, straighten each, name it */
async function ensureWallet() {
  if (S.walletId) return S.walletId;
  const f = await driveJSON(`${API}/files?fields=id`, 'POST', { name: 'Wallet', mimeType: FOLDER, parents: [ROOT_ID], properties: { sentraWallet: '1' } });
  S.walletId = f.id; S.files[f.id] = []; await saveListing(); return f.id;
}
const walletDocs = () => allFiles().filter(f => f._sec !== S.walletId && ['img', 'pdf'].includes(kindOf(f)));
function pickDocument() {
  return new Promise(res => {
    const docs = walletDocs().sort((a, b) => a.name.localeCompare(b.name));
    const rows = (q) => { const l = q ? docs.filter(f => (f.name + ' ' + folderPath(f._sec)).toLowerCase().includes(q.toLowerCase())) : docs;
      return l.map(f => `<button class="opt docpick" data-a="pick:${f.id}">${thumbBox(f, 'ic')}<span class="dm"><b>${esc(f.name.replace(/\.[a-z0-9]{2,4}$/i, ''))}</b><small>${esc(folderPath(f._sec) || sectionName(f._sec))}</small></span></button>`).join('') || '<p class="note">Nothing found.</p>'; };
    const bd = sheet(`<h3>Choose a document</h3><p class="sub">A photo or PDF of the card. A 2-page PDF gives the front and the back.</p>
      <div class="field"><input id="dq" type="search" placeholder="Search your documents" autocomplete="off"></div><div class="docrows">${rows('')}</div>`,
    (a) => { if (a.startsWith('pick:')) { const f = findFile(a.slice(5)); closeSheet(); res(f); } });
    const q = $('#dq', bd); q.addEventListener('input', () => { $('.docrows', bd).innerHTML = rows(q.value.trim()); loadThumbs(); });
    loadThumbs();
  });
}
// one side of a card: a straight photo, or one page of a PDF (you choose the page)
async function pdfOpen(blob) {
  if (!window.pdfjsLib) { await loadScript(CFG.pdfjs); window.pdfjsLib.GlobalWorkerOptions.workerSrc = CFG.pdfWorker; }
  return window.pdfjsLib.getDocument({ data: await blob.arrayBuffer() }).promise;
}
async function pdfRender(pdf, i, long = 3000) {
  const page = await pdf.getPage(i); const vp0 = page.getViewport({ scale: 1 });
  const vp = page.getViewport({ scale: long / Math.max(vp0.width, vp0.height) });
  const c = document.createElement('canvas'); c.width = Math.round(vp.width); c.height = Math.round(vp.height);
  const ctx = c.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
  await page.render({ canvasContext: ctx, viewport: vp }).promise; return c;
}
function pickPage(pdf, title, hint) {
  return new Promise(res => {
    const n = Math.min(pdf.numPages, 12);
    const bd = sheet(`<h3>${esc(title)}</h3><p class="sub">Tap the page to use. This PDF has ${pdf.numPages} pages.</p>
      <div class="pgpick">${Array.from({ length: n }, (_, i) => `<button data-a="pg:${i + 1}"${i + 1 === hint ? ' class="hint"' : ''}><span class="pgth" id="pgth${i + 1}"></span><small>Page ${i + 1}</small></button>`).join('')}</div>`,
    (a) => { if (a.startsWith('pg:')) { closeSheet(); res(+a.slice(3)); } else res(null); });
    (async () => { for (let i = 1; i <= n; i++) { try { const c = await pdfRender(pdf, i, 360); const el = $('#pgth' + i, bd); if (!el) return; c.className = 'pgimg'; el.appendChild(c); } catch { /* skip */ } } })();
  });
}
// choose one page (front only) or two pages (front and back) of a PDF; tap order decides which is which
function pickPages(pdf, title) {
  return new Promise(res => {
    const n = Math.min(pdf.numPages, 12); let sel = [];
    const bd = sheet(`<h3>${esc(title)}</h3><p class="sub">Tap the front first, then the back if it is in this PDF too.</p>
      <div class="pgpick">${Array.from({ length: n }, (_, i) => `<button data-a="pg:${i + 1}"><span class="pgth" id="pgth${i + 1}"><em class="pgtag"></em></span><small>Page ${i + 1}</small></button>`).join('')}</div>
      <div class="pgacts"><button class="ghostbtn" data-a="swap" hidden>Swap front and back</button><button class="bigbtn" data-a="done" disabled>Choose the front</button></div>`,
    (a) => {
      if (a.startsWith('pg:')) {
        const p = +a.slice(3); sel = sel.includes(p) ? sel.filter(x => x !== p) : [...sel, p].slice(-2); paint(); return;
      }
      if (a === 'swap') { sel.reverse(); paint(); return; }
      if (a === 'done' && sel.length) { closeSheet(); return res({ front: sel[0], back: sel[1] || 0 }); }
      if (a === 'close') res(null);
    });
    const paint = () => {
      $$('.pgpick button', bd).forEach((b, i) => { const k = sel.indexOf(i + 1); b.classList.toggle('on', k >= 0); b.querySelector('.pgtag').textContent = k === 0 ? 'Front' : k === 1 ? 'Back' : ''; });
      const d = $('[data-a="done"]', bd); d.disabled = !sel.length;
      d.textContent = !sel.length ? 'Choose the front' : sel.length === 1 ? `Use page ${sel[0]} as the front` : `Front: page ${sel[0]} · Back: page ${sel[1]}`;
      $('[data-a="swap"]', bd).hidden = sel.length < 2;
    };
    (async () => { for (let i = 1; i <= n; i++) { try { const c = await pdfRender(pdf, i, 360); const el = $('#pgth' + i, bd); if (!el) return; c.className = 'pgimg'; el.prepend(c); } catch { /* skip */ } } })();
  });
}
async function getSide(choice, title, hint, both) {
  if (choice.kind === 'samepdf') { toast('Opening the page…'); return { cv: await pdfRender(choice.pdf, choice.page), pdf: choice.pdf, page: choice.page }; }
  let blob = choice.file, isPdf = choice.kind === 'pdf';
  if (choice.kind === 'doc') { toast('Opening the document…'); blob = await download(choice.doc); isPdf = (blob.type || '').includes('pdf') || kindOf(choice.doc) === 'pdf'; }
  if (isPdf) {
    const pdf = await pdfOpen(blob);
    if (both && pdf.numPages > 1) {
      const pick = await pickPages(pdf, 'Choose the pages'); if (!pick) return null;
      toast('Opening the page…');
      return { cv: await pdfRender(pdf, pick.front), pdf, page: pick.front, backPage: pick.back };
    }
    const page = pdf.numPages > 1 ? await pickPage(pdf, title, hint) : 1;
    if (!page) return null;
    toast('Opening the page…');
    return { cv: await pdfRender(pdf, page), pdf, page };
  }
  return { cv: await fileCanvas(blob) };
}
// where a side comes from; opts: { skip, same: { pdf, page } }
function sourceSheet(title, sub, opts = {}) {
  return new Promise(res => {
    const same = opts.same, n = same ? same.pdf.numPages : 0;
    const sameLabel = n === 2 ? `Use page ${same.page === 1 ? 2 : 1} of the same PDF` : 'Another page of the same PDF';
    sheet(`<h3>${esc(title)}</h3><p class="sub">${esc(sub)}</p>
      ${n > 1 ? `<button class="opt" data-a="same"><span class="oi">${ico('pdf')}</span>${sameLabel}</button>` : ''}
      ${walletDocs().length ? `<button class="opt" data-a="doc"><span class="oi">${ico('folder')}</span>From your documents</button>` : ''}
      <button class="opt" data-a="cam"><span class="oi">${ico('camera')}</span>Take a photo</button>
      <button class="opt" data-a="lib"><span class="oi">${ico('image')}</span>Choose a photo</button>
      <button class="opt" data-a="pdf"><span class="oi">${ico('doc')}</span>A PDF from your phone</button>
      ${opts.skip ? `<button class="opt" data-a="skip"><span class="oi">${ico('right')}</span>Skip — this card has no back</button>` : ''}`,
    (a) => {
      if (a === 'close' || !a) return res(null);
      closeSheet();
      if (a === 'skip') return res('skip');
      if (a === 'same') {
        if (n === 2) return res({ kind: 'samepdf', pdf: same.pdf, page: same.page === 1 ? 2 : 1 });
        return pickPage(same.pdf, 'Back — choose the page', same.page + 1).then(pg => res(pg ? { kind: 'samepdf', pdf: same.pdf, page: pg } : null));
      }
      if (a === 'doc') return pickDocument().then(f => res(f ? { kind: 'doc', doc: f } : null));
      const inp = document.createElement('input'); inp.type = 'file';
      inp.accept = a === 'pdf' ? 'application/pdf' : 'image/*';
      if (a === 'cam') inp.capture = 'environment';
      openPicker(inp, (fl) => res(fl[0] ? { kind: a, file: fl[0] } : null));
    });
  });
}
async function fileCanvas(file) {
  const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' }).catch(() => null);
  if (!bmp) throw new Error('This photo could not be read');
  const k = Math.min(1, 3000 / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas'); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
  const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(bmp, 0, 0, c.width, c.height); return c;
}
function rotate90(src) { const c = document.createElement('canvas'); c.width = src.height; c.height = src.width; const x = c.getContext('2d'); x.translate(c.width, 0); x.rotate(Math.PI / 2); x.drawImage(src, 0, 0); return c; }
function squareToQuad(p) {
  const [x0, y0, x1, y1, x2, y2, x3, y3] = p;
  const dx1 = x1 - x2, dx2 = x3 - x2, dx3 = x0 - x1 + x2 - x3, dy1 = y1 - y2, dy2 = y3 - y2, dy3 = y0 - y1 + y2 - y3;
  if (Math.abs(dx3) < 1e-9 && Math.abs(dy3) < 1e-9) return [x1 - x0, x2 - x1, x0, y1 - y0, y2 - y1, y0, 0, 0];
  const det = dx1 * dy2 - dx2 * dy1, g = (dx3 * dy2 - dx2 * dy3) / det, h = (dx1 * dy3 - dx3 * dy1) / det;
  return [x1 - x0 + g * x1, x3 - x0 + h * x3, x0, y1 - y0 + g * y1, y3 - y0 + h * y3, y0, g, h];
}
function warpCard(src, pts) {
  const [a, b, c, d, e, f, g, h] = squareToQuad(pts);
  const sw = src.width, sh = src.height, sd = src.getContext('2d').getImageData(0, 0, sw, sh).data;
  const out = document.createElement('canvas'); out.width = CARD_W; out.height = CARD_H;
  const octx = out.getContext('2d'), od = octx.createImageData(CARD_W, CARD_H), o = od.data;
  for (let y = 0; y < CARD_H; y++) {
    const v = (y + .5) / CARD_H;
    for (let x = 0; x < CARD_W; x++) {
      const u = (x + .5) / CARD_W, w = g * u + h * v + 1;
      let X = (a * u + b * v + c) / w - .5, Y = (d * u + e * v + f) / w - .5;
      X = Math.max(0, Math.min(sw - 1.001, X)); Y = Math.max(0, Math.min(sh - 1.001, Y));
      const xi = X | 0, yi = Y | 0, fx = X - xi, fy = Y - yi, i0 = (yi * sw + xi) * 4, i1 = i0 + sw * 4, k = (y * CARD_W + x) * 4;
      for (let ch = 0; ch < 3; ch++) o[k + ch] = (sd[i0 + ch] * (1 - fx) + sd[i0 + 4 + ch] * fx) * (1 - fy) + (sd[i1 + ch] * (1 - fx) + sd[i1 + 4 + ch] * fx) * fy;
      o[k + 3] = 255;
    }
  }
  octx.putImageData(od, 0, 0); return out;
}
const CARD_R = 0.0366; // standard ID-card corner, as a share of the width
function roundedCardPath(n = 6) {
  // points around a rounded card, in 0..1 card space
  const rx = CARD_R, ry = CARD_R * CARD_W / CARD_H, pts = [];
  const arc = (cx, cy, a0) => { for (let i = 0; i <= n; i++) { const t = a0 + (Math.PI / 2) * (i / n); pts.push([cx + Math.cos(t) * rx, cy + Math.sin(t) * ry]); } };
  arc(1 - rx, ry, -Math.PI / 2); arc(1 - rx, 1 - ry, 0); arc(rx, 1 - ry, Math.PI / 2); arc(rx, ry, Math.PI);
  return pts;
}
function roundCorners(cv) {
  const x = cv.getContext('2d'), w = cv.width, h = cv.height, r = CARD_R * w;
  x.save(); x.fillStyle = '#fff'; x.beginPath(); x.rect(0, 0, w, h);
  x.moveTo(r, 0); x.arcTo(w, 0, w, h, r); x.arcTo(w, h, 0, h, r); x.arcTo(0, h, 0, 0, r); x.arcTo(0, 0, w, 0, r); x.closePath();
  x.fill('evenodd'); x.restore(); return cv;
}
function cropCard(src, title) {
  return new Promise(res => {
    const o = document.createElement('div'); o.className = 'wcrop';
    o.innerHTML = `<div class="wcbar"><button class="wcbtn" data-c="cancel" aria-label="Cancel">${ico('x')}</button><b>${esc(title)}</b><button class="wcbtn" data-c="rot" aria-label="Rotate">${ico('refresh')}</button></div>
      <p class="wcsub">Drag the gold rings onto the corners of the card</p>
      <div class="wcarea"><canvas class="wcimg"></canvas><svg class="wcq"><path/></svg>${[0, 1, 2, 3].map(i => `<span class="wch" data-h="${i}"></span>`).join('')}<canvas class="wloupe" width="300" height="300"></canvas></div>
      <div class="wcacts"><button class="ghostbtn" data-c="all">Use whole photo</button><button class="bigbtn" data-c="ok">Use this</button></div>`;
    document.body.appendChild(o);
    const area = $('.wcarea', o), cv = $('.wcimg', o), path = $('.wcq path', o), lp = $('.wloupe', o), lx = lp.getContext('2d');
    const RP = roundedCardPath(10);
    let img = src, pts, scale = 1, ox = 0, oy = 0;
    const layout = () => {
      const W = area.clientWidth, H = area.clientHeight, PAD = 28; scale = Math.min((W - PAD * 2) / img.width, (H - PAD * 2) / img.height);
      const dw = img.width * scale, dh = img.height * scale; ox = (W - dw) / 2; oy = (H - dh) / 2;
      cv.width = Math.round(dw * (devicePixelRatio || 1)); cv.height = Math.round(dh * (devicePixelRatio || 1));
      Object.assign(cv.style, { left: ox + 'px', top: oy + 'px', width: dw + 'px', height: dh + 'px' });
      cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
      if (!pts) { const mx = img.width * .08, w = img.width, h = img.height, cw = w - 2 * mx, ch = Math.min(h * .84, cw / 1.586), my = (h - ch) / 2; pts = [mx, my, w - mx, my, w - mx, my + ch, mx, my + ch]; }
      draw();
    };
    const toScreen = (x, y) => [ox + x * scale, oy + y * scale];
    const draw = () => {
      for (let i = 0; i < 4; i++) { const [x, y] = toScreen(pts[i * 2], pts[i * 2 + 1]); const hd = $(`[data-h="${i}"]`, o); hd.style.left = x + 'px'; hd.style.top = y + 'px'; }
      shape = outline();
      path.setAttribute('d', shape.map(([x, y], i) => (i ? 'L' : 'M') + x.toFixed(1) + ' ' + y.toFixed(1)).join(' ') + 'Z');
    };
    let shape = [];
    const outline = () => { const [a, b, c, d, e, f, g, h] = squareToQuad(pts); return RP.map(([u, v]) => { const w = g * u + h * v + 1; return toScreen((a * u + b * v + c) / w, (d * u + e * v + f) / w); }); };
    const loupe = (i) => {
      if (i < 0) { lp.classList.remove('on'); return; }
      const px = pts[i * 2], py = pts[i * 2 + 1], [sx, sy] = toScreen(px, py);
      const Z = 3, K = 2; // 3x zoom; the loupe canvas has 2 pixels per screen point
      const half = 75 / (Z * scale); // image pixels from the centre to the loupe edge
      lx.clearRect(0, 0, 300, 300); lx.save(); lx.beginPath(); lx.arc(150, 150, 150, 0, Math.PI * 2); lx.clip();
      lx.fillStyle = '#3A403C'; lx.fillRect(0, 0, 300, 300);
      // iPhone draws nothing if the area asked for goes past the photo, so only ask for the part inside it
      const x0 = Math.max(0, px - half), y0 = Math.max(0, py - half), x1 = Math.min(img.width, px + half), y1 = Math.min(img.height, py + half);
      if (x1 > x0 && y1 > y0) { const k = 300 / (half * 2); lx.imageSmoothingQuality = 'high'; lx.drawImage(img, x0, y0, x1 - x0, y1 - y0, (x0 - (px - half)) * k, (y0 - (py - half)) * k, (x1 - x0) * k, (y1 - y0) * k); }
      // the gold line, so you can see it against the card's edge
      const map = ([x, y]) => [(x - sx) * Z * K + 150, (y - sy) * Z * K + 150];
      lx.beginPath(); shape.forEach((p, j) => { const [x, y] = map(p); j ? lx.lineTo(x, y) : lx.moveTo(x, y); }); lx.closePath();
      lx.lineJoin = 'round'; lx.strokeStyle = 'rgba(0,0,0,.65)'; lx.lineWidth = 7; lx.stroke(); lx.strokeStyle = '#F1D27E'; lx.lineWidth = 3; lx.stroke();
      lx.beginPath(); lx.arc(150, 150, 5, 0, Math.PI * 2); lx.fillStyle = '#F1D27E'; lx.fill(); lx.lineWidth = 2; lx.strokeStyle = 'rgba(0,0,0,.7)'; lx.stroke();
      lx.restore();
      const W = area.clientWidth, below = sy - 230 < 0;
      Object.assign(lp.style, { left: Math.max(4, Math.min(W - 154, sx - 75)) + 'px', top: (below ? sy + 70 : sy - 230) + 'px' });
      lp.classList.add('on');
    };
    let drag = -1, grab = [0, 0];
    o.addEventListener('contextmenu', (e) => e.preventDefault());
    o.addEventListener('selectstart', (e) => e.preventDefault());
    area.addEventListener('pointerdown', (e) => {
      const r = area.getBoundingClientRect(), px = e.clientX - r.left, py = e.clientY - r.top;
      let best = -1, bd = 56; for (let i = 0; i < 4; i++) { const [x, y] = toScreen(pts[i * 2], pts[i * 2 + 1]); const d = Math.hypot(x - px, y - py); if (d < bd) { bd = d; best = i; } }
      if (best < 0) return;
      const [x, y] = toScreen(pts[best * 2], pts[best * 2 + 1]); grab = [x - px, y - py];
      drag = best; area.setPointerCapture(e.pointerId); e.preventDefault(); $(`[data-h="${best}"]`, o).classList.add('on'); loupe(best);
    });
    area.addEventListener('pointermove', (e) => {
      if (drag < 0) return; const r = area.getBoundingClientRect();
      pts[drag * 2] = Math.max(0, Math.min(img.width, (e.clientX - r.left + grab[0] - ox) / scale));
      pts[drag * 2 + 1] = Math.max(0, Math.min(img.height, (e.clientY - r.top + grab[1] - oy) / scale)); draw(); loupe(drag);
    });
    const up = () => { if (drag >= 0) $(`[data-h="${drag}"]`, o).classList.remove('on'); drag = -1; loupe(-1); };
    area.addEventListener('pointerup', up); area.addEventListener('pointercancel', up);
    o.addEventListener('click', (e) => {
      const b = e.target.closest('[data-c]'); if (!b) return;
      if (b.dataset.c === 'cancel') { o.remove(); res(null); }
      if (b.dataset.c === 'rot') { img = rotate90(img); pts = null; layout(); }
      if (b.dataset.c === 'all') { o.remove(); res(roundCorners(warpCard(img, [0, 0, img.width, 0, img.width, img.height, 0, img.height]))); }
      if (b.dataset.c === 'ok') { b.textContent = 'Straightening…'; setTimeout(() => { const out = roundCorners(warpCard(img, pts)); o.remove(); res(out); }, 30); }
    });
    requestAnimationFrame(layout);
  });
}
async function addCardFlow(existing, fromDoc) {
  S.picking = Date.now();
  try {
    const first = fromDoc ? { kind: 'doc', doc: fromDoc } : await sourceSheet(existing ? 'Retake the front' : 'Add a card', 'Start with the front of the card.');
    if (!first) return;
    let back = null;
    const f1 = await getSide(first, 'Front — choose the page', 1, true); if (!f1) return;
    const front = await cropCard(f1.cv, 'Front'); if (!front) return;
    if (f1.backPage) {
      toast('Opening the back…');
      back = await cropCard(await pdfRender(f1.pdf, f1.backPage), 'Back'); if (!back) return;
    } else {
    // the back can come from anywhere: the same PDF, another document, a photo
    const second = await sourceSheet('Now the back', 'Choose where the back of the card comes from.', { skip: true, same: f1.pdf ? { pdf: f1.pdf, page: f1.page } : null });
    if (!second) return;
    if (second !== 'skip') { const b1 = await getSide(second, 'Back — choose the page', 2); if (!b1) return; back = await cropCard(b1.cv, 'Back'); if (!back) return; }
    }
    const srcDoc = first.kind === 'doc' ? first.doc : null;
    const guess = srcDoc ? srcDoc.name.replace(/\.[a-z0-9]{2,4}$/i, '').replace(/\s*\((front|back)\)\s*$/i, '') : '';
    const name = existing ? cardName(existing) : await ask('Name this card', { value: guess, placeholder: 'e.g. Emirates ID', ok: 'Save' });
    if (!name) return;
    const out = document.createElement('canvas'); out.width = CARD_W; out.height = back ? CARD_H * 2 : CARD_H;
    const x = out.getContext('2d'); x.drawImage(front, 0, 0); if (back) x.drawImage(back, 0, CARD_H);
    const blob = await new Promise(r => out.toBlob(r, 'image/jpeg', 0.92));
    toast('Saving the card…');
    let u;
    const queueIt = async () => {
      await queueUpload(blob, name + '.jpg', existing ? S.walletId : (S.walletId || 'WALLET'), existing ? existing.id : undefined);
      toast(navigator.onLine ? 'Saved on this phone — uploading to Drive…' : 'Saved on this phone — it will upload when you are online', 3500);
      closeViewer(); doneAdding(); reconnectSoon(); render();
    };
    if (!navigator.onLine || !token()) return queueIt();
    try {
    if (existing) {
      u = await (await gfetch(`${UPLOAD}/files/${existing.id}?uploadType=media&fields=${FIELDS}`, { method: 'PATCH', headers: { 'Content-Type': 'image/jpeg' }, body: blob })).json();
      replaceFile(S.walletId, u);
    } else {
      const wid = await ensureWallet();
      u = await uploadBlob(blob, name + '.jpg', wid);
      (S.files[wid] = S.files[wid] || []).push(u);
    }
    } catch (e) { if (e instanceof AuthError || !navigator.onLine) return queueIt(); throw e; }
    await cachePut(u, blob).catch(() => {});
    CARD_URL.delete(u.id);
    localStorage.setItem(WLAST, u.id);
    await saveListing();
    toast(existing ? 'Card updated' : 'Card added to your wallet');
    closeViewer();
    if (S.route.name !== 'wallet') { if (S.route.name === 'home') history.pushState({ r: 1 }, ''); go({ name: 'wallet' }); } else render();
  } catch (e) { handleErr(e); } finally { doneAdding(); }
}
/* ---- search ---- */
function searchHits(q) {
  const rh = S.remoteHits && S.remoteHits.q === q ? S.remoteHits.ids : null;
  return allFiles().filter(f => f.name.toLowerCase().includes(q) || typeLabel(f).toLowerCase().includes(q) || detailText(f).toLowerCase().includes(q) || (S.ocr.get(f.id) || '').toLowerCase().includes(q) || (rh && rh.has(f.id)));
}
const KINDS = [['img', 'image', 'Photos and scans'], ['pdf', 'pdf', 'PDFs'], ['txt', 'text', 'Text documents'], ['other', 'file', 'Other files']];
function renderSearch() {
  const q = S.query.trim().toLowerCase();
  const all = allFiles();
  let body;
  if (S.skind) {
    const k = KINDS.find(x => x[0] === S.skind) || KINDS[0];
    const list = sortList(all.filter(f => filterKind(f) === k[0]));
    body = `<div class="headrow"><h3>${k[2]}</h3><button class="lnkx" data-act="skindclear">Back</button></div>${list.length ? `<div class="list">${list.map(f => fileRow(f, true)).join('')}</div>` : '<div class="empty">Nothing here.</div>'}`;
  } else if (q) {
    const hits = searchHits(q);
    body = `<div class="headrow"><h3>${hits.length} result${hits.length === 1 ? '' : 's'}</h3></div>` +
      (hits.length ? `<div class="list">${hits.map(f => fileRow(f, true)).join('')}</div>` : `<div class="empty">No documents match “${esc(S.query)}”.<p>Search looks in names, types and the details read from your documents.</p></div>`);
  } else {
    const types = [...new Set(all.map(typeLabel).filter(Boolean))].slice(0, 10);
    const counts = Object.fromEntries(KINDS.map(([k]) => [k, all.filter(f => filterKind(f) === k).length]));
    body = (types.length ? `<div class="headrow" style="margin-top:6px"><h3>Quick finds</h3></div><div class="chips wrap">${types.map(t => `<button class="chip" data-qf="${esc(t)}">${esc(t)}</button>`).join('')}</div>` : '') +
      `<div class="headrow"><h3>By type</h3></div><div class="list">${KINDS.filter(([k]) => counts[k]).map(([k, ic, l]) => `<button class="file secrow" data-skind="${k}"><span class="cic">${ico(ic)}</span><div class="meta"><div class="t">${l}</div><div class="s">${counts[k]} document${counts[k] === 1 ? '' : 's'}</div></div><span class="chev">${ico('right')}</span></button>`).join('') || ''}</div>` +
      (all.length ? '' : '<div class="empty plain">Your documents will be searchable here.</div>');
  }
  APP_SCREEN = `<div class="screen"><div class="topbar"><h2>Search</h2></div>
    <div class="content">
      <div class="search">${ico('search')}<input id="q" type="search" placeholder="Names, numbers, dates…" value="${esc(S.query)}" autocomplete="off" enterkeyhint="search">${q ? `<button class="clear" data-act="clearsearch" aria-label="Clear">${ico('x')}</button>` : ''}</div>
      ${body}</div>${bottomNav('search')}</div>`;
  const qi = $('#q');
  qi.addEventListener('input', () => { S.query = qi.value; S.skind = null; driveSearch(S.query.trim().toLowerCase()); const pos = qi.selectionStart; lastAppHtml = ''; renderSearch(); loadThumbs(); const n = $('#q'); n.focus(); n.setSelectionRange(pos, pos); });
}

const FILTERS = [['all', 'All', null], ['pdf', 'PDF', 'pdf'], ['img', 'Images', 'image'], ['txt', 'Text', 'text'], ['other', 'Other', 'file']];
const SORTS = [['modified', 'Date Modified'], ['name', 'Name'], ['created', 'Date Created'], ['size', 'File Size'], ['type', 'File Type']];
const filterKind = (f) => { const k = kindOf(f); return k === 'pdf' ? 'pdf' : k === 'img' ? 'img' : (k === 'txt' || k === 'doc') ? 'txt' : 'other'; };
function sortList(list) {
  const by = localStorage.getItem(LS.sort) || 'modified';
  const t = (d) => new Date(d || 0).getTime();
  const cmp = {
    name: (a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }),
    modified: (a, b) => t(b.modifiedTime) - t(a.modifiedTime),
    created: (a, b) => t(b.createdTime) - t(a.createdTime),
    size: (a, b) => Number(b.size || 0) - Number(a.size || 0),
    type: (a, b) => kindOf(a).localeCompare(kindOf(b)) || a.name.localeCompare(b.name),
  }[by];
  return list.slice().sort(cmp);
}
function renderSection(id) {
  const shr = !!S.route.shared;
  const folder = shr ? (S.sharedCatMap || {})[id] || (S.shared || []).find(x => x.id === id) || {} : null;
  const isRoot = id === ROOT_ID || shr;
  const name = shr ? folder.name || 'Shared' : sectionName(id) || 'Category';
  const loadingShared = shr && !S.sfiles[id];
  const all = ((shr ? S.sfiles[id] : S.files[id]) || []).map(f => ({ ...f, _sec: id }));
  const present = new Set(all.map(filterKind));
  const filt = S.filter && S.filter !== 'all' && present.has(S.filter) ? S.filter : 'all';
  const files = sortList(filt === 'all' ? all : all.filter(f => filterKind(f) === filt));
  const iv = view('innerView', 'list');
  const sortLabel = (SORTS.find(([k]) => k === (localStorage.getItem(LS.sort) || 'modified')) || SORTS[0])[1];
  const chips = all.length ? `<div class="chips">${FILTERS.filter(([k]) => k === 'all' || present.has(k)).map(([k, l, ic]) =>
    `<button class="chip ${filt === k ? 'on' : ''}" data-filter="${k}">${ic ? ico(ic) : ''}${l}</button>`).join('')}</div>
    <div class="tools"><button class="sortbtn" data-act="sort">Sort by: <b>${sortLabel}</b>${ico('down')}</button>${viewToggle('innerView', iv)}</div>` : '';
  const subs = shr || S.sel ? [] : subFolders(id);
  const inFolder = !shr && !!folderById(id);
  const foldersHtml = subs.length ? `<div class="list folders">${subs.map(fd => { const n = countDocs(fd.id), k = subFolders(fd.id).length; return `<div class="file folderrow" data-sec-open="${fd.id}"><span class="ic fold">${ico('folder')}</span>
      <div class="meta"><div class="t">${esc(fd.name)}</div><div class="s"><span>${n} document${n === 1 ? '' : 's'}${k ? ` · ${k} folder${k === 1 ? '' : 's'}` : ''}</span>${fd.shared ? `<span class="badge">${ico('users')}Shared</span>` : ''}</div></div>
      <button class="more" data-fmore="${fd.id}" aria-label="Folder options">${ico('more')}</button></div>`; }).join('')}</div>` : '';
  const listHtml = loadingShared ? '<div class="spinner"></div>' : !all.length ? (subs.length ? '' : `<div class="empty"><div class="tilei">${ico('folder')}</div><h4>Nothing here yet</h4><p>${shr ? 'Nothing has been shared in here yet.' : 'Tap the gold <b>+</b> to add a document or a folder.<br>It goes to your Drive and stays on this phone.'}</p>${shr ? '' : '<button class="bigbtn" data-act="add">Add a document</button>'}</div>`)
    : iv === 'grid' ? `<div class="fgrid">${files.map(fileCard).join('')}</div>` : `<div class="list">${files.map(f => fileRow(f)).join('')}</div>`;
  APP_SCREEN = `<div class="screen">
    ${S.sel ? `<div class="topbar selbar"><button class="txtbtn" data-act="selcancel">Cancel</button><h2>${S.sel.size ? S.sel.size + ' selected' : 'Select documents'}</h2>
      <button class="txtbtn" data-act="selall" data-ids="${files.map(f => f.id).join(',')}">${files.length && files.every(f => S.sel.has(f.id)) ? 'Select none' : 'Select all'}</button></div>`
    : `<div class="topbar"><button class="iconbtn" data-act="back" aria-label="Back">${ico('back')}</button><h2>${esc(name)}</h2>
      ${all.length && !shr ? `<button class="iconbtn" data-act="selstart" aria-label="Select documents">${ico('checks')}</button>` : ''}
      ${isRoot ? '' : `<button class="iconbtn" data-act="secmenu" aria-label="${inFolder ? 'Folder' : 'Category'} options">${ico('more')}</button>`}</div>`}
    <div class="content">${updateBanner()}${pendingBanner()}${signInBanner()}${shr ? `<div class="status"><span class="dot ok">${ico('users')}</span>Shared by ${esc(((folder.owners || [])[0] || {}).displayName || 'someone')} · <span class="acc ${catAccess(folder)}">${accLabel(catAccess(folder))}</span></div>` : statusLine()}
      ${inFolder ? `<div class="crumb">${ico('folder')}${esc(folderPath(id))}</div>` : ''}${foldersHtml}${chips}${listHtml}
    </div>
    ${S.sel ? `<nav class="selactions">${[['read', 'scan', 'Read'], ['share', 'users', 'Share'], ['send', 'send', 'Send'], ['move', 'move', 'Move'], ['copy', 'copy', 'Copy'], ['offline', 'download', 'Save'], ['delete', 'trash', 'Delete']].filter(([a]) => !shr || a !== 'read').map(([a, ic, l]) =>
      `<button class="${a === 'delete' ? 'danger' : ''}" data-bulk="${a}" ${S.sel.size ? '' : 'disabled'}>${ico(ic)}<span>${l}</span></button>`).join('')}</nav>`
    : (!shr || (!folder.virtual && caps(folder).canAddChildren)) ? `<button class="fabcoin" data-act="add" aria-label="Add documents">${ico('plus')}</button>` : ''}</div>`;
}

function renderSettings() {
  const user = JSON.parse(localStorage.getItem(LS.user) || 'null');
  const la = lockAfterMs();
  const laLabel = la === 0 ? 'Immediately' : la / 60000 + ' min';
  const theme = localStorage.getItem(LS.theme) || 'system';
  const opt = (act, icon, label, v = '', cls = '') => `<button class="opt ${cls}" data-act="${act}"><span class="oi">${ico(icon)}</span>${label}${v ? `<span class="v">${v}</span>` : ''}</button>`;
  APP_SCREEN = `<div class="screen">
    <div class="topbar"><h2>Settings</h2></div>
    <div class="content settings">${updateBanner()}
      ${user ? (() => { const tot = allFiles().length, off = allFiles().filter(f => S.offlineIds.has(f.id)).length; return `<div class="metal"><div class="sheen"></div>
        <div class="profile"><span class="avbtn">${initial()}</span><span style="min-width:0"><b>${esc(user.name || 'You')}</b><small>${esc(user.email || '')}</small>${token() ? '<small class="conn">Google Drive connected</small>' : ''}</span></div>
        <div class="mstat"><div class="r"><span>Saved on this phone</span><b>${off} of ${tot}</b></div><div class="rail"><i style="width:${tot ? Math.max(3, off / tot * 100).toFixed(0) : 0}%"></i></div></div></div>`; })() : ''}
      <div class="label">Appearance</div>
      <div class="themeseg">${[['system', 'phone', 'System'], ['dark', 'moon', 'Dark'], ['light', 'sun', 'Light']].map(([k, ic, l]) =>
        `<button class="${theme === k ? 'on' : ''}" data-settheme="${k}">${ico(ic)}${l}</button>`).join('')}</div>
      <div class="label">Security</div>
      <div class="group">${faceSupported() ? opt('faceid', 'faceid', 'Face ID unlock', faceState() ? 'On' : 'Off') : ''}${opt('changepin', 'hash', 'Change PIN')}${opt('secretcode', 'key', 'Secret code', codeState() ? (isTrusted() ? 'On · trusted device' : 'On') : 'Off')}${opt('lockafter', 'clock', 'Lock when I leave', laLabel)}${opt('locknow', 'lock', 'Lock now')}</div>
      <div class="label">Offline</div>
      <div class="group">${opt('alloffline', 'download', 'Save all on this phone', S.offlineIds.size + ' saved')}${opt('clearoffline', 'trash', 'Remove offline copies')}</div>
      <div class="label">Sharing</div>
      <div class="group">${opt('nav-shared', 'users', 'People & sharing', people().length ? people().length + ' people' : '')}${opt('addfriend', 'plus', 'Add a friend')}</div>
      <div class="label">Google Drive</div>
      <div class="group"><a class="opt" href="https://drive.google.com/drive/folders/${ROOT_ID}" target="_blank" rel="noopener"><span class="oi">${ico('external')}</span>Open SENTRA folder in Drive</a>${token() ? opt('signout', 'logout', 'Disconnect Google', '', 'danger') : opt('signin', 'cloud', 'Connect Google Drive')}</div>
      <div class="label">App</div>
      <div class="group">${opt('update', 'sparkle', UPDATE ? 'Update to v' + esc(UPDATE.version) : 'Check for updates', 'v' + VERSION)}</div>
      <p class="note">Your documents are stored in your Google Drive, in the “SENTRA” folder. Copies saved on this phone are encrypted with a key made from your PIN.</p>
    </div>${bottomNav('settings')}</div>`;
}

/* ------------------------------------------------------------------ viewer */
function openFullView(prev, name) {
  const srcs = $$('img, canvas', prev).map(el => el.tagName === 'IMG' ? el.src : el.toDataURL('image/jpeg', 0.92));
  if (!srcs.length) return;
  const o = document.createElement('div'); o.className = 'fullview' + (srcs.length > 1 ? ' multi' : '');
  o.innerHTML = `<button class="fvx" aria-label="Close">${ico('x')}</button>${srcs.map((u, i) => `<img src="${u}" alt="${esc(name)}${srcs.length > 1 ? ' page ' + (i + 1) : ''}">`).join('')}`;
  o.addEventListener('click', (e) => { if (e.target.closest('.fvx') || srcs.length === 1) o.remove(); });
  document.body.appendChild(o);
}
let viewerUrl = null, VIEWER_HOOK = null;
function closeViewer() { VIEWER_HOOK = null; const v = $('.viewer'); if (v) v.remove(); if (viewerUrl) { URL.revokeObjectURL(viewerUrl); viewerUrl = null; } }
async function openFile(f) {
  if (f._sec && f._sec === S.walletId) return openCard(f);
  closeViewer();
  const v = document.createElement('div'); v.className = 'viewer';
  const own = !isShared(f), canSend = !isShared(f) || caps(f).canDownload;
  v.innerHTML = `<div class="vbar"><button class="iconbtn" data-v="close" aria-label="Back">${ico('back')}</button><div class="t">${esc(folderPath(f._sec) || sectionName(f._sec) || '')}</div><button class="iconbtn" data-v="more" aria-label="More options">${ico('more')}</button></div>
    <div class="vbody"><h1 class="vtitle">${esc(f.name.replace(/\.[a-z0-9]{2,4}$/i, ''))}</h1><div class="vprev"><div class="spinner"></div></div><div class="vhint">Tap the document to see it full screen</div>
    <div class="vacts">${own ? `<button data-v="sharef">${ico('users')}Share</button>` : ''}<button data-v="share" ${canSend ? '' : 'disabled'}>${ico('send')}Send</button>${own ? `<button data-v="move">${ico('move')}Move</button>` : `<button data-v="save" ${canSend ? '' : 'disabled'}>${ico('download')}Save</button>`}<button data-v="more">${ico('more')}More</button></div></div>`;
  if (!own) $('.vacts', v).style.gridTemplateColumns = 'repeat(3,1fr)';
  document.body.appendChild(v);
  let blob = null;
  v.addEventListener('click', (e) => {
    const b = e.target.closest('[data-v]'); if (b) {
      if (b.dataset.v === 'close') closeViewer();
      if (b.dataset.v === 'share') blob ? shareBlob(blob, f.name) : toast('Still loading…');
      if (b.dataset.v === 'more') fileMenu(f);
      if (b.dataset.v === 'sharef') shareSheet({ item: f });
      if (b.dataset.v === 'save') blob ? shareBlob(blob, f.name) : toast('Still loading…');
      if (b.dataset.v === 'move') (async () => { try { const to = await pickSection('Move to…', f._sec); if (!to) return; toast('Moving…'); const u = await moveItem(f, to); removeFile(f._sec, f.id); (S.files[to] = S.files[to] || []).push(u); sortFiles(to); await saveListing(); toast(`Moved to ${folderPath(to)}`); closeViewer(); render(); } catch (er) { handleErr(er); } })();
      if (b.dataset.v === 'read') readFlow(f, saved);
      if (b.dataset.v === 'details') editDetails(f, readProps(f).type || 'other', detailRows(f), [], saved);
      if (b.dataset.v === 'adddetail') addDetailSheet(f);
      if (b.dataset.v === 'alltext') allTextSheet(f, saved);
    }
    const cp = e.target.closest('[data-copy]'); if (cp) return copyText(cp.dataset.copy, cp.classList.contains('drow') ? cp : null);
    if (e.target.closest('.vprev') && /^(IMG|CANVAS)$/.test(e.target.tagName)) openFullView($('.vprev', v), f.name);
  });
  const body = $('.vprev', v);
  const paintCard = () => { const old = $('.dcard', v); const html = detailsCard(f); if (old) { if (html) old.outerHTML = html; else old.remove(); } else if (html) $('.vacts', v).insertAdjacentHTML('afterend', html); };
  const saved = (u) => { f = u; paintCard(); };
  VIEWER_HOOK = { id: f.id, saved };
  if (isShared(f) && !caps(f).canDownload) {
    $$('[data-v="share"],[data-v="save"]', v).forEach(x => x.disabled = true);
    await viewOnlyPreview(f, body); paintCard(); return;
  }
  try {
    blob = await download(f);
    if (!document.body.contains(v)) return;
    const type = blob.type || f.mimeType || '';
    if (type.startsWith('image/')) {
      viewerUrl = URL.createObjectURL(blob); body.innerHTML = `<img src="${viewerUrl}" alt="">`;
    } else if (type === 'application/pdf') {
      await renderPdf(blob, body);
    } else if (type.startsWith('text/')) {
      body.innerHTML = `<pre>${esc(await blob.text())}</pre>`;
    } else {
      body.innerHTML = `<div class="empty">This type of file can't be shown inside SENTRA.<br><br>
        <button class="bigbtn" data-v="share">Send / open in another app</button><br><br>
        ${f.webViewLink ? `<a class="linkbtn" href="${esc(f.webViewLink)}" target="_blank" rel="noopener">Open in Google Drive</a>` : ''}</div>`;
    }
    paintCard();
    render();
  } catch (e) {
    if (isShared(f) && !(e instanceof AuthError)) return viewOnlyPreview(f, body);
    if (e instanceof AuthError) { body.innerHTML = `<div class="empty">Google sign-in has expired.<br><br><button class="bigbtn" id="reauth">Reconnect</button></div>`; $('#reauth').onclick = () => signIn(); }
    else body.innerHTML = `<div class="empty">${esc(e.message)}</div>`;
  }
}
function loadScript(src) { return new Promise((res, rej) => { const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = rej; document.head.appendChild(s); }); }
async function renderPdf(blob, body) {
  if (!window.pdfjsLib) { await loadScript(CFG.pdfjs); window.pdfjsLib.GlobalWorkerOptions.workerSrc = CFG.pdfWorker; }
  const pdf = await window.pdfjsLib.getDocument({ data: await blob.arrayBuffer() }).promise;
  body.innerHTML = '';
  const width = Math.min(body.clientWidth - 20, 900); const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i);
    const vp0 = page.getViewport({ scale: 1 }); const scale = (width / vp0.width) * dpr;
    const vp = page.getViewport({ scale });
    const c = document.createElement('canvas'); c.width = vp.width; c.height = vp.height;
    body.appendChild(c);
    await page.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise;
  }
}
async function shareBlob(blob, name) {
  const file = new File([blob], name, { type: blob.type || 'application/octet-stream' });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file], title: name }); } catch (e) { if (e.name !== 'AbortError') toast('Could not share: ' + e.message); }
  } else {
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }
}

/* ------------------------------------------------------------------ menus & actions */
function findFile(id) {
  for (const [sec, list] of Object.entries(S.files)) { const f = list.find(x => x.id === id); if (f) return { ...f, _sec: sec }; }
  for (const [sec, list] of Object.entries(S.sfiles || {})) { const f = list.find(x => x.id === id); if (f) return { ...f, _sec: sec }; }
  const f = (S.shared || []).find(x => x.id === id && x.mimeType !== FOLDER); if (f) return { ...f, _sec: 'shared' };
  return null;
}
function fileMenu(f) {
  const sh = isShared(f), c = caps(f);
  const o = (a, icon, label, cls = '') => `<button class="opt ${cls}" data-a="${a}"><span class="oi">${ico(icon)}</span>${label}</button>`;
  sheet(`<h3>${esc(f.name)}</h3><p class="sub">${sh ? `Shared by ${esc(((f.owners || [])[0] || {}).displayName || 'someone')} · ${LEVELS[accessOf(f)].label}` : esc(sectionName(f._sec))} · ${fmtSize(f.size)}</p>
    ${o('open', 'eye', 'Open')}
    ${(!sh || c.canEdit) ? (readProps(f).type ? o('details', 'scan', 'View details') : (['img', 'pdf'].includes(kindOf(f)) ? o('details', 'scan', 'Read details') : '')) : (readProps(f).type ? o('details', 'scan', 'View details') : '')}
    ${sh ? '' : o('share', 'users', 'Share with someone…')}
    ${c.canDownload ? o('send', 'send', 'Send to someone') : ''}
    ${(!sh || c.canRename) ? o('rename', 'edit', 'Rename') : ''}
    ${!sh && f._sec !== S.walletId && ['img', 'pdf'].includes(kindOf(f)) ? o('towallet', 'cards', 'Add to wallet') : ''}
    ${sh ? '' : o('move', 'move', 'Move to another category')}
    ${c.canDownload ? o('copy', 'copy', sh ? 'Copy to my categories' : 'Copy to another category') : ''}
    ${c.canDownload ? o('offline', 'download', S.offlineIds.has(f.id) ? 'Saved on this phone ✓' : 'Save on this phone') : ''}
    ${(!sh || c.canTrash) ? o('delete', 'trash', 'Delete', 'danger') : ''}
    ${sh && !c.canDownload ? '<p class="note">View only: the owner turned off downloading and sending.</p>' : ''}`,
    async (a) => {
      closeSheet();
      try {
        if (a === 'open') return openFile(f);
        if (a === 'towallet') { closeViewer(); return addCardFlow(null, f); }
        if (a === 'details') { if (!readProps(f).type) return readFlow(f); return $('.viewer') ? null : openFile(f); }
        if (a === 'send') return sendFlow(f);
        if (a === 'share') return shareSheet({ item: f });
        if (a === 'offline') { toast('Saving…'); await download(f); toast('Saved on this phone'); return render(); }
        if (a === 'rename') {
          const n = await ask('Rename document', { value: f.name }); if (!n || n === f.name) return;
          const u = await renameItem(f.id, n); replaceFile(f._sec, u); toast('Renamed'); return render();
        }
        if (a === 'move' || a === 'copy') {
          const to = await pickSection(a === 'move' ? 'Move to…' : 'Copy to…', f._sec); if (!to) return;
          toast(a === 'move' ? 'Moving…' : 'Copying…');
          const u = a === 'move' ? await moveItem(f, to) : await copyItem(f, to);
          if (a === 'move') removeFile(f._sec, f.id);
          (S.files[to] = S.files[to] || []).push(u); sortFiles(to); await saveListing();
          toast(a === 'move' ? `Moved to ${folderPath(to)}` : `Copied to ${folderPath(to)}`); closeViewer(); return render();
        }
        if (a === 'delete') {
          if (!await confirmBox('Delete this document?', `“${f.name}” will go to your Google Drive Bin. You can restore it from there for 30 days.`)) return;
          await trashItem(f.id); removeFile(f._sec, f.id); await idbDel('files', f.id); S.offlineIds.delete(f.id);
          await saveListing(); closeViewer(); toast('Moved to Drive Bin'); return render();
        }
      } catch (e) { handleErr(e); }
    });
}
async function sendFlow(f) {
  const bd = sheet(`<h3>Send “${esc(f.name)}”</h3><p class="note">Sends a copy of the file. Your Google Drive stays private.</p><div id="sendbox"><div class="spinner"></div></div>`);
  try {
    const blob = await download(f);
    const box = $('#sendbox', bd); if (!box) return;
    box.innerHTML = `<div class="row"><button data-a="close">Cancel</button><button class="primary" id="sendnow">Send now</button></div>`;
    $('#sendnow').onclick = () => { closeSheet(); shareBlob(blob, f.name); };
    render();
  } catch (e) { closeSheet(); handleErr(e); }
}
function replaceFile(sec, u) { const l = S.files[sec] || []; const i = l.findIndex(x => x.id === u.id); if (i >= 0) l[i] = u; sortFiles(sec); saveListing(); }
function removeFile(sec, id) { S.files[sec] = (S.files[sec] || []).filter(x => x.id !== id); }
function sortFiles(sec) { (S.files[sec] || []).sort((a, b) => a.name.localeCompare(b.name)); }
function reconnectSheet() {
  if (!navigator.onLine) return toast('You are offline. Connect to the internet and try again.', 3500);
  sheet(`<h3>Reconnect to Google Drive</h3><p class="note">Google asks SENTRA to sign in again from time to time. You will come straight back here afterwards.</p>
    <div class="row"><button data-a="close">Not now</button><button class="primary" data-a="go">Reconnect</button></div>`, (a) => { if (a === 'go') signIn(); });
}
function handleErr(e) {
  if (e instanceof AuthError) { S.needSignIn = true; render(); reconnectSheet(); }
  else toast(e.message || String(e), 3500);
}

function sectionMenu(id) {
  const name = sectionName(id);
  const fd = folderById(id), word = fd ? 'folder' : 'category';
  sheet(`<h3>${esc(name)}</h3>${fd ? `<p class="sub">${esc(folderPath(id))}</p>` : ''}
    <button class="opt" data-a="share"><span class="oi">${ico('users')}</span>Share ${word}…</button>
    <button class="opt" data-a="readall"><span class="oi">${ico('scan')}</span>Read documents…</button>
    <button class="opt" data-a="rename"><span class="oi">${ico('edit')}</span>Rename ${word}</button>
    <button class="opt" data-a="icon"><span class="oi">${ico('image')}</span>Change icon</button>
    ${fd ? `<button class="opt" data-a="moveto"><span class="oi">${ico('move')}</span>Move folder…</button>` : ''}
    <button class="opt danger" data-a="delete"><span class="oi">${ico('trash')}</span>Delete ${word}</button>`,
    async (a) => {
      closeSheet();
      try {
        if (a === 'readall') return readPicker(id);
        if (a === 'icon') { const k = await iconPicker(`Icon for “${name}”`, catLook(name, id).icon); if (k !== null) { await setCatIcon(id, k); toast('Icon changed'); } return; }
        if (a === 'share') { const sec = S.sections.find(x => x.id === id) || fd || {}; return shareSheet({ item: { id, name, mimeType: FOLDER, properties: sec.viewOnly ? { sentraViewOnly: '1' } : {} } }); }
        if (a === 'rename') {
          const n = await ask(`Rename ${word}`, { value: name }); if (!n || n === name) return;
          await renameItem(id, n);
          if (fd) fd.name = n; else { S.sections.find(s => s.id === id).name = n; S.sections.sort((x, y) => x.name.localeCompare(y.name)); }
          await saveListing(); toast('Renamed'); render();
        }
        if (a === 'moveto') {
          const inside = new Set(allFolderIds(id));
          const to = await pickSection('Move folder to…', fd.parent); if (!to) return;
          if (inside.has(to)) return toast("A folder can't go inside itself");
          await driveJSON(`${API}/files/${id}?addParents=${to}&removeParents=${fd.parent}&fields=id`, 'PATCH', {});
          fd.parent = to; await saveListing(); toast(`Moved to ${folderPath(to)}`); render();
        }
        if (a === 'delete') {
          const count = countDocs(id), subs = allFolderIds(id).length - 1;
          const what = [count ? `${count} document${count === 1 ? '' : 's'}` : '', subs ? `${subs} folder${subs === 1 ? '' : 's'}` : ''].filter(Boolean).join(' and ');
          if (!await confirmBox(`Delete “${name}”?`, what ? `This ${word} has ${what}. Everything in it will go to your Google Drive Bin (restorable for 30 days).` : `The empty ${word} will go to your Google Drive Bin.`)) return;
          await trashItem(id);
          const gone = new Set(allFolderIds(id));
          gone.forEach(x => delete S.files[x]);
          S.folders = (S.folders || []).filter(x => !gone.has(x.id));
          if (fd) { await saveListing(); toast('Folder deleted'); if (S.route.id === id || gone.has(S.route.id)) return go({ name: 'section', id: fd.parent }); return render(); }
          S.sections = S.sections.filter(s => s.id !== id); await saveListing();
          S.route = { name: 'home' }; toast('Category deleted'); render();
        }
      } catch (e) { handleErr(e); }
    });
}

function validDest(id) { return id && (id === ROOT_ID || S.sections.some(s => s.id === id) || folderById(id) || (S.route.shared && id === S.route.id)); }
function addFlow(sectionId) {
  const dest = validDest(sectionId) ? sectionId : validDest(S.lastDest) ? S.lastDest : (S.sections[0] || {}).id || ROOT_ID;
  if (!dest) return toast('Connect to Google Drive first');
  const own = !S.route.shared || dest !== S.route.id;
  const canFolder = own && dest !== ROOT_ID && (S.sections.some(s => s.id === dest) || folderById(dest));
  const where = (S.route.shared && dest === S.route.id) ? (sectionName(dest) || 'Shared folder') : folderPath(dest) || 'Unsorted';
  const tile = (a, ic, b, s) => `<button data-a="${a}"><span class="tilei">${ico(ic)}</span><span><b>${b}</b><small>${s}</small></span></button>`;
  sheet(`<h3>Add to SENTRA</h3><p class="sub">Saved to your Google Drive and kept on this phone.</p>
    <div class="addgrid">${tile('cam', 'scan', 'Scan', 'Use the camera')}${tile('gal', 'image', 'Photo', 'From your photos')}${tile('file', 'file', 'File or PDF', 'From Files')}${canFolder ? tile('newfolder', 'folder', 'New folder', 'Inside ' + esc(sectionName(dest))) : ''}</div>
    ${own ? `<button class="saveto" data-a="dest">${ico('folder')}Save to<em>${esc(where)}</em><span class="chev">${ico('right')}</span></button>` : ''}`,
    async (a) => {
      if (a === 'dest') { closeSheet(); const to = await pickSection('Save to…'); if (to) S.lastDest = to; return addFlow(to || dest); }
      if (a === 'newfolder') {
        closeSheet();
        const n = await ask('New folder', { placeholder: 'e.g. Semester 1', ok: 'Create', sub: `Inside ${folderPath(dest)}` }); if (!n) return;
        try {
          const f = await createFolder(n, dest);
          (S.folders = S.folders || []).push({ id: f.id, name: f.name, parent: dest }); S.files[f.id] = [];
          await saveListing(); toast('Folder created'); return render();
        } catch (e) { return handleErr(e); }
      }
      if (a === 'cam') return scanFlow(dest);
      const inp = document.createElement('input'); inp.type = 'file'; inp.multiple = true;
      inp.accept = a === 'gal' ? 'image/*' : 'application/pdf,image/*,.doc,.docx,.xls,.xlsx,.txt';
      openPicker(inp, (fl) => { closeSheet(); if (fl.length) uploadFlow(fl, dest); else doneAdding(); });
    });
}
/* ---- scan several pages into one PDF ---- */
function pickPhoto(onFile) {
  const inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'image/*'; inp.capture = 'environment';
  openPicker(inp, (fl) => { if (fl[0]) onFile(fl[0]); });
}
async function toJpeg(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('This photo could not be read')); i.src = url; });
    const k = Math.min(1, 2000 / Math.max(img.naturalWidth, img.naturalHeight));
    const w = Math.round(img.naturalWidth * k), h = Math.round(img.naturalHeight * k);
    const c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d').drawImage(img, 0, 0, w, h);
    const blob = await new Promise(r => c.toBlob(r, 'image/jpeg', 0.85));
    return { bytes: new Uint8Array(await blob.arrayBuffer()), w, h, url: URL.createObjectURL(blob) };
  } finally { URL.revokeObjectURL(url); }
}
function makePdf(pages) {
  const enc = new TextEncoder(), parts = [], offs = []; let len = 0;
  const push = (x) => { const b = typeof x === 'string' ? enc.encode(x) : x; parts.push(b); len += b.length; };
  const obj = (n, body) => { offs[n] = len; push(`${n} 0 obj\n`); body(); push('\nendobj\n'); };
  push('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');
  const n = pages.length, kids = pages.map((_, i) => `${3 + i * 3} 0 R`).join(' ');
  obj(1, () => push('<< /Type /Catalog /Pages 2 0 R >>'));
  obj(2, () => push(`<< /Type /Pages /Kids [${kids}] /Count ${n} >>`));
  pages.forEach((p, i) => {
    const pw = 595.28, ph = +(595.28 * p.h / p.w).toFixed(2), base = 3 + i * 3;
    const cs = `q ${pw} 0 0 ${ph} 0 0 cm /Im${i} Do Q`;
    obj(base, () => push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pw} ${ph}] /Resources << /XObject << /Im${i} ${base + 2} 0 R >> >> /Contents ${base + 1} 0 R >>`));
    obj(base + 1, () => push(`<< /Length ${cs.length} >>\nstream\n${cs}\nendstream`));
    obj(base + 2, () => { push(`<< /Type /XObject /Subtype /Image /Width ${p.w} /Height ${p.h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${p.bytes.length} >>\nstream\n`); push(p.bytes); push('\nendstream'); });
  });
  const total = 3 + n * 3, xref = len;
  push(`xref\n0 ${total}\n0000000000 65535 f \n${offs.slice(1).map(o => String(o).padStart(10, '0') + ' 00000 n \n').join('')}trailer\n<< /Size ${total} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`);
  return new Blob(parts, { type: 'application/pdf' });
}
function scanFlow(dest) {
  const pages = []; let name = `Scan ${new Date().toLocaleDateString('en-GB').replace(/\//g, '-')}`, busy = false;
  const add = async (file) => {
    busy = true; draw();
    try { pages.push(await toJpeg(file)); } catch (e) { toast(e.message); }
    busy = false; draw();
  };
  const draw = () => {
    if (!pages.length && !busy) return closeSheet();
    const bd = sheet(`<h3>Scanned pages</h3><p class="sub">${pages.length > 1 ? 'All pages are saved together as one PDF.' : 'Scan more pages to keep them together in one PDF.'}</p>
      <div class="pages">${pages.map((p, i) => `<div class="pg"><img src="${p.url}" alt="Page ${i + 1}"><b>${i + 1}</b><button class="x" data-a="del:${i}" aria-label="Remove page ${i + 1}">${ico('x')}</button></div>`).join('')}
        ${busy ? '<div class="pg add"><div class="spinner" style="margin:0;width:26px;height:26px"></div></div>' : `<button class="pg add" data-a="more">${ico('scan')}<small>Scan another page</small></button>`}</div>
      <div class="field" style="margin-top:16px"><label for="scn">Name</label><input id="scn" value="${esc(name)}" autocomplete="off"></div>
      <button class="saveto" data-a="dest" style="margin-top:0">${ico('folder')}Save to<em>${esc(folderPath(dest) || 'Unsorted')}</em><span class="chev">${ico('right')}</span></button>
      <div class="row"><button data-a="cancel">Cancel</button><button class="primary" data-a="save" ${busy || !pages.length ? 'disabled' : ''}>Save ${pages.length} page${pages.length === 1 ? '' : 's'}</button></div>`,
      async (a) => {
        const inp = $('#scn', bd); if (inp) name = inp.value.trim() || name;
        if (a.startsWith('del:')) { URL.revokeObjectURL(pages[+a.slice(4)].url); pages.splice(+a.slice(4), 1); return draw(); }
        if (a === 'more') return pickPhoto(add);
        if (a === 'cancel') { pages.forEach(p => URL.revokeObjectURL(p.url)); return closeSheet(); }
        if (a === 'dest') { const to = await pickSection('Save to…'); if (to) { dest = to; S.lastDest = to; } return draw(); }
        if (a === 'save' && !busy && pages.length) {
          const pdf = makePdf(pages); pages.forEach(p => URL.revokeObjectURL(p.url)); closeSheet();
          uploadFlow([new File([pdf], name.replace(/\.pdf$/i, '') + '.pdf', { type: 'application/pdf' })], dest, { named: true });
        }
      });
    bd.dataset.busy = '1';
  };
  pickPhoto(add);
}
async function uploadFlow(files, sectionId, opts = {}) {
  const today = new Date().toLocaleDateString('en-GB').replace(/\//g, '-');
  const many = files.length > 1;
  let done = 0, queued = 0, failed = 0;
  let step = null;
  for (const [i, file] of files.entries()) {
    const ext = (file.name.match(/\.[a-z0-9]+$/i) || [''])[0] || (file.type === 'application/pdf' ? '.pdf' : file.type.startsWith('image/') ? '.jpg' : '');
    const generic = /^(image|IMG_|photo|\d)/i.test(file.name);
    const suggested = generic ? `Document ${today}${many ? ' (' + (i + 1) + ')' : ''}` : file.name.replace(/\.[^.]+$/, '');
    let name = suggested;
    if (!many && !opts.named) { name = await ask('Name this document', { value: suggested, ok: 'Add', sub: 'Example: Emirates ID (front)' }); if (!name) return; }
    const full = name + (name.toLowerCase().endsWith(ext.toLowerCase()) ? '' : ext);
    const blob = file.type ? file : new Blob([file], { type: 'application/octet-stream' });
    if (!navigator.onLine || !token()) { await queueUpload(blob, full, sectionId); queued++; continue; }
    if (many) { if (!step) step = progressSheet(`Adding ${files.length} documents…`, files.length); const t = $('#sheet-root h3'); if (t) t.textContent = `Adding ${i + 1} of ${files.length}…`; }
    else { const bd = sheet(`<h3>Adding…</h3><p class="sub">${esc(full)}</p><div class="progress"><i id="pg"></i></div>`); bd.dataset.busy = '1'; }
    try {
      const f = await uploadBlob(blob, full, sectionId, p => { if (!many) { const g = $('#pg'); if (g) g.style.width = (p * 100) + '%'; } });
      await cachePut(f, blob).catch(() => {}); S.offlineIds.add(f.id);
      const store = S.route.shared ? S.sfiles : S.files;
      (store[sectionId] = store[sectionId] || []).push(f); sortFiles(sectionId);
      const secObj = S.sections.find(x => x.id === sectionId);
      if ((secObj && secObj.viewOnly) || S.rootViewOnly) driveJSON(`${API}/files/${f.id}?fields=id`, 'PATCH', { copyRequiresWriterPermission: true }).catch(() => {});
      done++; if (step) step(i + 1);
      if (!many) { closeSheet(); await saveListing(); toast('Added to Google Drive ✓'); setTimeout(() => offerRead({ ...f, _sec: sectionId }), 500); }
    } catch (e) {
      if (!many) closeSheet();
      if (e instanceof AuthError || !navigator.onLine) { await queueUpload(blob, full, sectionId); queued++; }
      else { failed++; if (!many) toast('Upload failed: ' + e.message, 4000); }
      if (step) step(i + 1);
    }
    render();
  }
  if (many) {
    closeSheet(); await saveListing();
    toast([done ? `${done} document${done === 1 ? '' : 's'} added ✓` : '', queued ? `${queued} saved on this phone, will upload when online` : '', failed ? `${failed} failed` : ''].filter(Boolean).join(' · '), 3500);
  } else if (queued) toast(navigator.onLine ? 'Saved on this phone — uploading to Drive…' : 'Saved on this phone — will upload to Drive when you are online');
  doneAdding();
  if (queued) reconnectSoon();
  render();
}

/* ---- read every unread document in one go ---- */
const canReadDoc = (f) => ['img', 'pdf'].includes(kindOf(f)) || (f.mimeType || '') === 'application/vnd.google-apps.document';
function unreadDocs(scope) {
  const pool = scope ? allFolderIds(scope).flatMap(id => (S.files[id] || []).map(f => ({ ...f, _sec: f._sec || id }))) : allFiles();
  return pool.filter(f => !isShared(f) && canReadDoc(f) && !readProps(f).type);
}
function readPicker(scope) {
  if (!token() || !navigator.onLine) return toast('Connect to the internet and Google first');
  const list = unreadDocs(scope);
  if (!list.length) return sheet(`<h3>Nothing to read</h3><p class="sub">Every photo and PDF in ${esc(sectionName(scope))} already has its details. Word files and shared files can’t be read.</p><div class="row"><button data-a="close">OK</button></div>`);
  const picked = new Set(list.map(f => f.id));
  const draw = () => {
    const all = picked.size === list.length;
    sheet(`<h3>Read documents</h3><p class="sub">Google reads the ticked ones and SENTRA saves the details inside each. Untick any you don’t want read.</p>
      <div style="display:flex;justify-content:space-between;align-items:center;margin:0 4px 10px"><span style="color:var(--mist);font-size:13px">${list.length} not read yet${scope && folderById(scope) ? '' : ''}</span><button class="linkbtn" data-a="all">${all ? 'Select none' : 'Select all'}</button></div>
      ${list.map(f => `<label class="xrow"><input type="checkbox" data-pid="${f.id}" ${picked.has(f.id) ? 'checked' : ''}><span>${esc(f.name)}<small>${esc(folderPath(f._sec) || '')}</small></span></label>`).join('')}
      <p class="note" style="margin:10px 4px 0">It takes a few seconds per document. Keep SENTRA open until it finishes.</p>
      <div class="row"><button data-a="close">Cancel</button><button class="primary" data-a="go" ${picked.size ? '' : 'disabled'}>Read ${picked.size} document${picked.size === 1 ? '' : 's'}</button></div>`,
      (a) => {
        if (a === 'all') { if (picked.size === list.length) picked.clear(); else list.forEach(f => picked.add(f.id)); return draw(); }
        if (a === 'go' && picked.size) return readList(list.filter(f => picked.has(f.id)));
      });
    $$('#sheet-root [data-pid]').forEach(cb => cb.addEventListener('change', () => {
      cb.checked ? picked.add(cb.dataset.pid) : picked.delete(cb.dataset.pid);
      const go = $('#sheet-root [data-a=go]'); go.disabled = !picked.size; go.textContent = `Read ${picked.size} document${picked.size === 1 ? '' : 's'}`;
      const al = $('#sheet-root [data-a=all]'); al.textContent = picked.size === list.length ? 'Select none' : 'Select all';
    }));
  };
  draw();
}
async function readList(list) {
  if (!token() || !navigator.onLine) return toast('Connect to the internet and Google first');
  let stop = false, read = 0, empty = 0, failed = 0;
  const bd = sheet(`<h3 id="ra-t">Reading 1 of ${list.length}…</h3><p class="sub" id="ra-n"></p><div class="progress"><i id="ra-p"></i></div><p class="note" style="margin:6px 2px">Keep SENTRA open until it finishes.</p><div class="row"><button data-a="stop">Stop</button></div>`, (a) => { if (a === 'stop') { stop = true; const b = bd.querySelector('[data-a=stop]'); if (b) { b.disabled = true; b.textContent = 'Stopping…'; } } });
  bd.dataset.busy = '1';
  for (const [i, f] of list.entries()) {
    if (stop) break;
    const t = $('#ra-t'), n = $('#ra-n'), p = $('#ra-p');
    if (t) t.textContent = `Reading ${i + 1} of ${list.length}…`; if (n) n.textContent = f.name; if (p) p.style.width = (i / list.length * 100) + '%';
    try {
      const text = await ocrFile(f);
      await saveText(f.id, text).catch(() => {});
      const type = guessType(text, f);
      const { fields, extras } = extractDetails(text, type);
      const keep = extras.filter(([l]) => !/^(Number|Date)( \d+)?$/.test(l)).slice(0, 10);
      if (!Object.keys(fields).length && !keep.length) { empty++; continue; }
      await saveDetails(f, type, fields, keep);
      read++;
    } catch (e) {
      failed++;
      if (e instanceof AuthError) { stop = true; break; }
    }
  }
  closeSheet(); await saveListing(); render();
  const msg = [read ? `${read} read` : '', empty ? `${empty} had no text to read` : '', failed ? `${failed} couldn't be read` : ''].filter(Boolean).join(' · ') || 'Nothing was read';
  sheet(`<h3>${stop && read + empty + failed < list.length ? 'Stopped' : 'Done'}</h3><p class="sub">${msg}.</p><p class="note">Open any document to see or fix its details.${expiring().length ? ' Documents with an expiry date that is coming up show on Home.' : ''}</p><div class="row"><button class="primary" data-a="close">OK</button></div>`);
}
/* ------------------------------------------------------------------ global click handling */
document.addEventListener('click', async (e) => {
  if (!AES || e.target.closest('#sheet-root') || e.target.closest('.viewer')) return;
  const more = e.target.closest('[data-more]');
  if (more) { const f = findFile(more.dataset.more); if (f) fileMenu(f); return; }
  const wc = e.target.closest('[data-wcard]');
  if (wc) { const f = findFile(wc.dataset.wcard); if (f) openCard(f); return; }
  if (e.target.closest('[data-wallet]')) { if (!walletCards().length) return addCardFlow(); if (S.route.name === 'home') history.pushState({ r: 1 }, ''); return go({ name: 'wallet' }); }
  if (e.target.closest('[data-addcard]')) return addCardFlow();
  const op = e.target.closest('[data-open]');
  if (op && S.sel) { const id = op.dataset.open; S.sel.has(id) ? S.sel.delete(id) : S.sel.add(id); return render(); }
  if (op) { const f = findFile(op.dataset.open); if (f) openFile(f); return; }
  const bk = e.target.closest('[data-bulk]');
  if (bk && !bk.disabled) return bulkAction(bk.dataset.bulk);
  const sso = e.target.closest('[data-shared-open]');
  if (sso) return openSharedFolder(sso.dataset.sharedOpen);
  const stb = e.target.closest('[data-stab]');
  if (stb) { S.route = { name: 'shared', tab: stb.dataset.stab }; if (stb.dataset.stab === 'people' && !S._peopleChecked && token()) { S._peopleChecked = true; discoverPeople().then(render).catch(() => {}); } return render(); }
  const ac = e.target.closest('[data-accept]');
  if (ac) { if (ac.disabled) return; ac.disabled = true; ac.textContent = 'Adding…'; return acceptRequest(ac.dataset.accept); }
  const ig = e.target.closest('[data-ignore]');
  if (ig) { const r = friendRequests().find(x => x.id === ig.dataset.ignore); if (r) ignoreRequest(r); return; }
  const pr = e.target.closest('[data-person]');
  if (pr) return openFriend(pr.dataset.person);
  const lv = e.target.closest('[data-lvl]');
  if (lv) { const it = ((S.friendItems || {})[S.route.email] || []).find(x => x.id === lv.dataset.lvl); if (it) levelMenu(it, S.route.email); return; }
  const sti = e.target.closest('[data-stopit]');
  if (sti) { const it = ((S.friendItems || {})[S.route.email] || []).find(x => x.id === sti.dataset.stopit); if (!it) return; sti.disabled = true; sti.textContent = '…'; try { await stopSharing(it, S.route.email); toast('Stopped sharing ✓'); } catch (er) { handleErr(er); } return loadFriend(S.route.email); }
  const sp = e.target.closest('[data-sharepick]');
  if (sp) return shareSheet({ email: S.route.email, pick: sp.dataset.sharepick });
  const fm = e.target.closest('[data-fmore]');
  if (fm) return sectionMenu(fm.dataset.fmore);
  const so = e.target.closest('[data-sec-open]');
  if (so) { history.pushState({ r: 1 }, ''); return go({ name: 'section', id: so.dataset.secOpen }); }
  const fc = e.target.closest('[data-filter]');
  if (fc) { S.filter = fc.dataset.filter; return render(); }
  const th = e.target.closest('[data-settheme]');
  if (th) { localStorage.setItem(LS.theme, th.dataset.settheme); applyTheme(); return render(); }
  const vt = e.target.closest('[data-view]');
  if (vt) { const [k, v] = vt.dataset.view.split(':'); localStorage.setItem(LS[k], v); return render(); }
  const qf = e.target.closest('[data-qf]');
  if (qf) { S.query = qf.dataset.qf; S.skind = null; lastAppHtml = ''; return render(); }
  const sk = e.target.closest('[data-skind]');
  if (sk) { S.skind = sk.dataset.skind; return render(); }
  const b = e.target.closest('[data-act]'); if (!b) return;
  const act = b.dataset.act;
  try {
    if (act === 'back') { history.back(); return; }
    if (act === 'signin') return signIn();
    if (act === 'refresh') return refreshAll();
    if (act === 'flush') { toast('Uploading…'); return flushQueue(); }
    if (act === 'settings') { if (S.route.name !== 'settings') history.pushState({ r: 1 }, ''); return go({ name: 'settings' }); }
    if (act === 'nav-shared') { if (S.route.name === 'home') history.pushState({ r: 1 }, ''); go({ name: 'shared', tab: (S.route.name === 'shared' && S.route.tab) || (friendRequests().length ? 'people' : 'withme') }); if (token()) checkFriends(true); return; }
    if (act === 'sharenew') return shareSheet();
    if (act === 'invite' || act === 'addfriend') return addFriendFlow();
    if (['allowfriend', 'reinvite', 'stopallfriend', 'removefriend', 'sendrequest'].includes(act)) return friendAction(act, b);
    if (act === 'sharedrefresh') { toast('Refreshing…'); S.sfiles = {}; await loadShared().catch(handleErr); await loadLinks().catch(() => {}); if (S.route.tab === 'people') await discoverPeople().catch(() => {}); return render(); }
    if (act === 'nav-home') { if (S.route.name !== 'home') { if (history.state && history.state.r) history.back(); else go({ name: 'home' }); } else window.scrollTo({ top: 0, behavior: 'smooth' }); return; }
    if (act === 'focussearch') { const qi = $('#q'); if (qi) { qi.focus(); qi.scrollIntoView({ block: 'center', behavior: 'smooth' }); } return; }
    if (act === 'clearsearch') { S.query = ''; lastAppHtml = ''; return render(); }
    if (act === 'skindclear') { S.skind = null; return render(); }
    if (act === 'nav-search') { if (S.route.name !== 'search') { if (S.route.name === 'home') history.pushState({ r: 1 }, ''); go({ name: 'search' }); } setTimeout(() => { const q = $('#q'); if (q && !S.query) q.focus(); }, 60); return; }
    if (act === 'sort') return sortMenu();
    if (act === 'selstart') { S.sel = new Set(); return render(); }
    if (act === 'selcancel') { S.sel = null; return render(); }
    if (act === 'selall') { const ids = (b.dataset.ids || '').split(',').filter(Boolean); S.sel = ids.every(i => S.sel.has(i)) ? new Set() : new Set(ids); return render(); }
    if (act === 'add') return addFlow(S.route.name === 'section' && !S.route.shared ? S.route.id : S.route.name === 'section' ? S.route.id : null);
    if (act === 'secmenu') return sectionMenu(S.route.id);
    if (act === 'choosecats') return chooseCategories();
    if (act === 'openrequests') { history.pushState({ r: 1 }, ''); go({ name: 'shared', tab: 'people' }); checkFriends(true); return; }
    if (act === 'newsec') {
      const n = await ask('New category', { placeholder: 'e.g. Car Documents', ok: 'Create' }); if (!n) return;
      const f = await createFolder(n); S.sections.push({ id: f.id, name: f.name }); S.sections.sort((x, y) => x.name.localeCompare(y.name));
      S.files[f.id] = []; await saveListing(); render();
      const k = await iconPicker(`Icon for “${n}”`, catLook(n).icon);
      if (k) await setCatIcon(f.id, k).catch(handleErr);
      return toast('Category created');
    }
    if (act === 'locknow') return lockNow();
    if (act === 'changepin') return changePin();
    if (act === 'secretcode') return codeSettings();
    if (act === 'faceid') {
      if (!faceState()) return enableFaceId();
      if (await confirmBox('Turn off Face ID?', 'You will unlock SENTRA with your PIN only.', 'Turn off')) disableFaceId();
      return;
    }
    if (act === 'lockafter') return lockAfterMenu();
    if (act === 'alloffline') return saveAllOffline();
    if (act === 'clearoffline') {
      if (!await confirmBox('Remove offline copies?', 'Documents stay in Google Drive. They will download again when you open them.', 'Remove')) return;
      await idbClear('files'); S.offlineIds.clear(); toast('Offline copies removed'); return render();
    }
    if (act === 'signout') {
      if (!await confirmBox('Disconnect Google?', 'SENTRA will stop syncing until you connect again. Documents saved on this phone stay available.', 'Disconnect')) return;
      signOutGoogle(); toast('Disconnected'); return render();
    }
    if (act === 'update') return updateApp();
  } catch (err) { handleErr(err); }
});
window.addEventListener('popstate', () => {
  if ($('.viewer')) { closeViewer(); return; }
  if (S.sel) { S.sel = null; }
  if (S.route.name === 'friend') return go({ name: 'shared', tab: 'people' });
  if (S.route.name === 'section' && S.route.shared) return go({ name: 'shared', tab: 'withme' });
  if (S.route.name === 'section' && folderById(S.route.id)) return go({ name: 'section', id: folderById(S.route.id).parent });
  if (S.route.name !== 'home') go({ name: 'home' });
});
window.addEventListener('scroll', () => { const t = $('.topbar'); t && t.classList.toggle('scrolled', window.scrollY > 4); }, { passive: true });
window.addEventListener('online', () => { render(); flushQueue(); refreshAll(true); });
window.addEventListener('offline', () => render());

async function changePin() {
  const cur = await ask('Current PIN', { placeholder: '6 digits' }); if (!cur) return;
  const p = pinState(); const bits = await deriveBits(cur, p.salt);
  if (b64(bits.slice(0, 32)) !== p.check) return toast('Wrong PIN');
  const n1 = await ask('New 6-digit PIN'); if (!n1) return;
  if (!/^\d{6}$/.test(n1)) return toast('PIN must be exactly 6 digits');
  const n2 = await ask('Type the new PIN again'); if (n1 !== n2) return toast('PINs did not match');
  // Offline copies are locked with the old PIN: clear them and re-save the listing with the new key.
  if (S.pending && !await confirmBox('Documents waiting to upload', `${S.pending} document(s) have not reached Drive yet. Changing the PIN now would remove them from this phone. Upload them first if you can.`, 'Change anyway')) return;
  await idbClear('files'); await idbClear('queue').catch(() => {}); await idbClear('meta').catch(() => {}); S.offlineIds.clear(); THUMBS.clear(); S.pending = 0;
  const hadFace = !!faceState(); disableFaceId(true);
  await createPin(n1); await saveListing(); toast(hadFace ? 'PIN changed. Turn Face ID on again in Settings.' : 'PIN changed', 3500);
  render();
}
/* ------------------------------------------------------------------ document types & details read from scans
 * Reading: Google Drive's own text recognition (a temporary Google Doc copy is made, its text read, then it is deleted).
 * Saving: the chosen details are stored with the file in Drive as hidden "app properties", so they come back on a new phone.
 * The full text that was read is kept only on this phone, encrypted, for "All text" and searching.
 */
const DOC_TYPES = {
  emirates_id: { label: 'Emirates ID', fields: [['name', 'Name'], ['idno', 'ID number'], ['nat', 'Nationality'], ['dob', 'Date of birth'], ['sex', 'Sex'], ['issue', 'Issue date'], ['expiry', 'Expiry date'], ['cardno', 'Card number'], ['job', 'Occupation'], ['employer', 'Employer']] },
  cnic: { label: 'CNIC (Pakistan ID card)', fields: [['name', 'Name'], ['father', 'Father / Husband name'], ['idno', 'Identity number'], ['sex', 'Gender'], ['country', 'Country of stay'], ['dob', 'Date of birth'], ['issue', 'Date of issue'], ['expiry', 'Date of expiry']] },
  passport: { label: 'Passport', fields: [['surname', 'Surname'], ['given', 'Given names'], ['passno', 'Passport number'], ['nat', 'Nationality'], ['dob', 'Date of birth'], ['sex', 'Sex'], ['pob', 'Place of birth'], ['issue', 'Date of issue'], ['expiry', 'Date of expiry'], ['citizen', 'Citizenship / ID number'], ['authority', 'Issuing authority']] },
  visa: { label: 'Residence visa / permit', fields: [['name', 'Name'], ['idno', 'ID number'], ['fileno', 'File / UID number'], ['passno', 'Passport number'], ['job', 'Profession'], ['sponsor', 'Sponsor / Employer'], ['place', 'Place of issue'], ['issue', 'Issue date'], ['expiry', 'Expiry date']] },
  licence: { label: 'Driving licence', fields: [['name', 'Name'], ['licno', 'Licence number'], ['nat', 'Nationality'], ['dob', 'Date of birth'], ['issue', 'Issue date'], ['expiry', 'Expiry date'], ['tc', 'Traffic code number'], ['place', 'Place of issue']] },
  student: { label: 'Student ID card', fields: [['name', 'Name'], ['studentid', 'Student ID'], ['faculty', 'Faculty'], ['program', 'Programme'], ['uni', 'University'], ['expiry', 'Valid until']] },
  dmc: { label: 'DMC / Marks sheet', fields: [['name', 'Name'], ['father', 'Father name'], ['roll', 'Roll number'], ['reg', 'Registration number'], ['board', 'Board'], ['exam', 'Examination'], ['year', 'Year / Session'], ['total', 'Total marks'], ['obtained', 'Marks obtained'], ['grade', 'Grade']] },
  degree: { label: 'Degree / Transcript', fields: [['name', 'Name'], ['studentid', 'Student / Registration number'], ['program', 'Programme'], ['faculty', 'Faculty'], ['uni', 'University'], ['cgpa', 'CGPA / Grade'], ['year', 'Year completed']] },
  certificate: { label: 'Certificate', fields: [['name', 'Name'], ['title', 'Certificate'], ['issuer', 'Issued by'], ['certno', 'Certificate number'], ['date', 'Date']] },
  birth: { label: 'Birth certificate / B-Form / FRC', fields: [['name', 'Name'], ['father', 'Father name'], ['mother', 'Mother name'], ['dob', 'Date of birth'], ['pob', 'Place of birth'], ['regno', 'Registration / ID number'], ['issue', 'Issue date']] },
  bank: { label: 'Bank document', fields: [['accname', 'Account name'], ['accno', 'Account number'], ['iban', 'IBAN'], ['bank', 'Bank'], ['branch', 'Branch'], ['swift', 'SWIFT / BIC'], ['date', 'Date']] },
  insurance: { label: 'Insurance card', fields: [['name', 'Name'], ['memberid', 'Member / Card number'], ['policy', 'Policy number'], ['insurer', 'Insurance company'], ['network', 'Network / Plan'], ['expiry', 'Valid until']] },
  medical: { label: 'Medical report', fields: [['patient', 'Patient name'], ['mrn', 'Patient / MRN number'], ['hospital', 'Hospital / Lab'], ['doctor', 'Doctor'], ['date', 'Date'], ['test', 'Test / Diagnosis']] },
  ticket: { label: 'Ticket / Booking', fields: [['passenger', 'Passenger'], ['pnr', 'Booking reference / PNR'], ['flight', 'Flight'], ['from', 'From'], ['to', 'To'], ['date', 'Date'], ['ticketno', 'Ticket number']] },
  test: { label: 'Test score (PTE, IELTS…)', fields: [['name', 'Name'], ['testid', 'Test taker ID'], ['overall', 'Overall score'], ['date', 'Test date'], ['valid', 'Valid until']] },
  other: { label: 'Other document', fields: [] },
};
// words that introduce a value (English and Arabic)
const LABELS = {
  name: ['full name', 'name of holder', 'holder name', 'student name', 'candidate name', 'name', 'الاسم', 'الإسم'],
  father: ["father's name", 'father name', 'father / husband name', 'father/husband name', 'father/husband', 'father', 'اسم الأب', 'اسم الاب'],
  mother: ["mother's name", 'mother name', 'mother', 'اسم الأم', 'اسم الام'],
  surname: ['surname'], given: ['given names', 'given name'],
  idno: ['identity number', 'id number', 'identity no', 'id no', 'id #', 'id card number', 'cnic no', 'cnic', 'رقم الهوية'],
  nat: ['nationality', 'الجنسية'], dob: ['date of birth', 'birth date', 'd.o.b', 'dob', 'تاريخ الميلاد'], sex: ['sex', 'gender', 'الجنس'],
  issue: ['date of issue', 'issue date', 'issuing date', 'issued on', 'date issued', 'تاريخ الإصدار', 'تاريخ الاصدار'],
  expiry: ['date of expiry', 'expiry date', 'date of expiration', 'expiration date', 'expires on', 'expiry', 'valid until', 'valid till', 'valid thru', 'تاريخ الانتهاء', 'تاريخ الإنتهاء'],
  cardno: ['card number', 'card no'], job: ['occupation', 'profession', 'المهنة'], employer: ['employer', 'صاحب العمل'], sponsor: ['sponsor', 'employer', 'الكفيل'],
  country: ['country of stay'], passno: ['passport number', 'passport no', 'رقم الجواز'], pob: ['place of birth', 'مكان الميلاد'],
  citizen: ['citizenship number', 'citizenship no'], authority: ['issuing authority', 'authority'],
  fileno: ['file number', 'file no', 'u.i.d no', 'uid no', 'uid', 'رقم الملف'], licno: ['licence number', 'license number', 'licence no', 'license no'],
  tc: ['t.c. no', 'tc no', 'traffic code'], place: ['place of issue', 'جهة الإصدار'],
  roll: ['roll number', 'roll no'], reg: ['registration number', 'registration no', 'reg. no', 'reg no'],
  regno: ['registration number', 'registration no', 'certificate no', 'form no'], board: ['board'], exam: ['examination'],
  year: ['session', 'year'], total: ['total marks', 'maximum marks'], obtained: ['marks obtained', 'obtained marks', 'grand total', 'obtained'],
  grade: ['grade', 'division'], studentid: ['student id no', 'student id', 'student no', 'student number', 'enrollment no', 'registration no', 'reg no', 'id no', 'الرقم الجامعي'],
  faculty: ['faculty', 'college', 'الكلية'], program: ['programme', 'program', 'major', 'specialization', 'degree', 'التخصص'], uni: ['university', 'الجامعة'], cgpa: ['cgpa', 'gpa'],
  title: ['certificate of'], issuer: ['issued by'], certno: ['certificate number', 'certificate no', 'serial no'], date: ['date', 'التاريخ'],
  accname: ['account title', 'account name', 'customer name', 'account holder'], accno: ['account number', 'account no', 'a/c no', 'acc no', 'account #'],
  iban: ['iban'], bank: ['bank name', 'bank'], branch: ['branch'], swift: ['swift code', 'swift', 'bic'],
  memberid: ['member id', 'membership no', 'member no', 'insurance no', 'card no'], policy: ['policy number', 'policy no'], insurer: ['insurance company', 'insurer'], network: ['network', 'plan'],
  patient: ['patient name', 'patient'], mrn: ['mrn', 'patient id', 'mr no'], hospital: ['hospital', 'laboratory', 'clinic'],
  doctor: ['referred by', 'consultant', 'physician', 'doctor'], test: ['diagnosis', 'investigation', 'test name'],
  passenger: ['passenger name', 'name of passenger', 'passenger'], pnr: ['booking reference', 'booking ref', 'reservation code', 'pnr'],
  flight: ['flight'], from: ['departure', 'from'], to: ['arrival', 'destination', 'to'], ticketno: ['ticket number', 'ticket no', 'e-ticket'],
  testid: ['test taker id', 'candidate id', 'candidate number'], overall: ['overall score', 'overall band', 'overall'], valid: ['valid until', 'valid till'],
};
// a readable name for every key (used when a detail is found outside the document's usual list)
const KEY_LABEL = {};
Object.values(DOC_TYPES).forEach(t => t.fields.forEach(([k, l]) => { if (!KEY_LABEL[k]) KEY_LABEL[k] = l; }));
Object.assign(KEY_LABEL, { idno: 'ID number', studentid: 'Student ID', expiry: 'Expiry date', name: 'Name' });
const NAME_IN_LINE = new Set(['uni', 'bank', 'hospital', 'board', 'issuer', 'insurer']);
const isArabic = (s) => /[؀-ۿ]/.test(s);
const normDigits = (s) => s.replace(/[٠-٩]/g, d => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).replace(/[۰-۹]/g, d => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)));
const titleCase = (s) => s.toLowerCase().replace(/(^|[\s\-'(])([a-z])/g, (m, a, c) => a + c.toUpperCase());
const utf8len = (s) => new TextEncoder().encode(s).length;

// --- MRZ (machine-readable lines on passports and ID cards) -------------------------------
function mrzDate(yymmdd, future) {
  if (!/^\d{6}$/.test(yymmdd)) return '';
  const yy = +yymmdd.slice(0, 2), now = new Date().getFullYear() % 100;
  const year = future ? 2000 + yy : (yy > now ? 1900 + yy : 2000 + yy);
  return `${yymmdd.slice(4, 6)}/${yymmdd.slice(2, 4)}/${year}`;
}
const mrzName = (s) => s.split('<').filter(Boolean).map(titleCase).join(' ');
function parseMRZ(text) {
  const lines = text.split(/\n/).map(l => l.replace(/\s/g, '').replace(/[«‹]/g, '<').toUpperCase()).filter(l => /^[A-Z0-9<]{28,46}$/.test(l) && l.includes('<'));
  const out = {};
  // passport: two lines of 44
  for (let i = 0; i < lines.length - 1; i++) {
    const a = lines[i], b = lines[i + 1];
    if (a.startsWith('P') && a.length >= 40 && b.length >= 40) {
      const nm = a.slice(5).split('<<');
      out.surname = mrzName(nm[0] || ''); out.given = mrzName((nm.slice(1).join('<<')) || '');
      out.passno = b.slice(0, 9).replace(/</g, ''); out.nat = b.slice(10, 13).replace(/</g, '');
      out.dob = mrzDate(b.slice(13, 19), false); out.sex = { M: 'Male', F: 'Female' }[b[20]] || '';
      out.expiry = mrzDate(b.slice(21, 27), true);
      const pn = b.slice(28, 42).replace(/</g, ''); if (pn.length >= 6) out.citizen = pn;
      return out;
    }
  }
  // ID card: three lines of 30
  for (let i = 0; i < lines.length - 2; i++) {
    const a = lines[i], b = lines[i + 1], c = lines[i + 2];
    if (/^[IAC][A-Z<]/.test(a) && a.length >= 28 && /^\d{6}/.test(b)) {
      out.cardno = a.slice(5, 14).replace(/</g, '');
      const opt = a.slice(15).replace(/</g, ''); const m = opt.match(/784\d{12}/); if (m) out.idno = m[0];
      out.dob = mrzDate(b.slice(0, 6), false); out.sex = { M: 'Male', F: 'Female' }[b[7]] || ''; out.expiry = mrzDate(b.slice(8, 14), true);
      out.nat = b.slice(15, 18).replace(/</g, '');
      const nm = c.split('<<'); out.name = [mrzName(nm.slice(1).join('<<')), mrzName(nm[0])].filter(Boolean).join(' ');
      return out;
    }
  }
  return out;
}
function ibanOk(s) {
  const x = s.replace(/\s/g, '').toUpperCase(); if (!/^[A-Z]{2}\d{2}[A-Z0-9]{10,30}$/.test(x)) return false;
  const r = (x.slice(4) + x.slice(0, 4)).replace(/[A-Z]/g, c => c.charCodeAt(0) - 55);
  let m = 0; for (const d of r) m = (m * 10 + +d) % 97; return m === 1;
}
const fmtEid = (s) => { const d = s.replace(/\D/g, ''); return d.length === 15 ? `${d.slice(0, 3)}-${d.slice(3, 7)}-${d.slice(7, 14)}-${d[14]}` : s; };
const DATE_RE = /\b(\d{1,2}[\/\-. ](?:\d{1,2}|jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*[\/\-. ]\d{2,4}|\d{4}[\/\-.]\d{1,2}[\/\-.]\d{1,2})\b/ig;

const ALL_SYNS = [...new Set(Object.values(LABELS).flat())].filter(x => x.length > 2).sort((a, b) => b.length - a.length);
const DATE_KEYS = new Set(['dob', 'issue', 'expiry', 'date', 'valid']);
function synAt(low, syn, from = 0) {
  // finds a label as a whole word (Arabic labels need no word check)
  let idx = low.indexOf(syn, from);
  while (idx !== -1) {
    if (isArabic(syn)) { if (!/[\u0600-\u06FF]/.test(low[idx + syn.length] || '')) return idx; idx = low.indexOf(syn, idx + 1); continue; }
    const before = idx ? low[idx - 1] : ' ', after = low[idx + syn.length] || ' ';
    if (!/[a-z0-9@._-]/.test(before) && !/[a-z]/.test(after) && !(after === '.' && /[a-z]/.test(low[idx + syn.length + 1] || ''))) return idx;
    idx = low.indexOf(syn, idx + 1);
  }
  return -1;
}
function cutAtLabel(rest) {
  // stop a value where the next label on the same line starts ("01/02/2023 Expiry Date 31/01/2026")
  const low = rest.toLowerCase(); let cut = rest.length;
  for (const syn of ALL_SYNS) { const i = synAt(low, syn, 1); if (i > 0 && (isArabic(syn) || /\s/.test(low[i - 1]))) cut = Math.min(cut, i); }
  return rest.slice(0, cut);
}
const startsWithLabel = (line) => /^[^:]{2,32}:\s*\S/.test(line) || ALL_SYNS.some(s => synAt(line.toLowerCase(), s) === 0 && !isArabic(s));
function cleanValue(v) {
  v = v.replace(/^[\s:.\-–#\/|]+/, '').replace(/\s{2,}.*/, '').replace(/[,;:|]+$/, '').trim();
  // a value must not start with another label ("Name: Khalifa" inside a student number)
  const m = v.match(/^([A-Za-z][A-Za-z .'\/]{1,30}):\s*/); if (m && ALL_SYNS.some(s => m[1].toLowerCase().trim() === s)) return '';
  if (ALL_SYNS.includes(v.toLowerCase())) return '';
  return v;
}
function labelValue(lines, syns, key, startOnly) {
  for (let i = 0; i < lines.length; i++) {
    const L = lines[i], low = L.toLowerCase();
    for (const syn of syns) {
      const idx = synAt(low, syn); if (idx === -1 || (startOnly && idx > 0 && !isArabic(syn))) continue;
      let rest = L.slice(idx + syn.length);
      if (!isArabic(syn)) rest = rest.split(/[؀-ۿ]/)[0];
      rest = cleanValue(cutAtLabel(rest));
      if (!rest && NAME_IN_LINE.has(key) && idx > 0) rest = cleanValue(L.split(/[؀-ۿ]/)[0]); // "Al Qasimia University"
      if (!rest && lines[i + 1] && !startsWithLabel(lines[i + 1])) {
        let nx = lines[i + 1]; if (!isArabic(syn)) nx = nx.split(/[؀-ۿ]/)[0];
        // two labels side by side ("Gender  Country of Stay" over "M  Pakistan"): give each its own part
        const before = ALL_SYNS.some(o => o !== syn && !isArabic(o) && synAt(low.slice(0, idx), o) !== -1);
        const after = ALL_SYNS.some(o => o !== syn && !isArabic(o) && synAt(low.slice(idx + syn.length), o) !== -1);
        const words = nx.trim().split(/\s+/);
        if ((before || after) && words.length >= 2) nx = before ? words.slice(1).join(' ') : words[0];
        rest = cleanValue(cutAtLabel(nx));
      }
      if (rest && rest.length <= 70) return rest;
    }
  }
  return '';
}
function guessType(text, f) {
  const t = normDigits(text).toUpperCase(), n = ((f.name || '') + ' ' + sectionName(f._sec || '')).toLowerCase();
  const T = (re) => re.test(t);
  if (T(/BIRTH CERTIFICATE|FAMILY REGISTRATION|B-FORM|CHILD REGISTRATION|\bCRC\b/)) return 'birth';
  if (T(/\bP<[A-Z]{3}/) || T(/\bPASSPORT\b/) && !T(/RESIDEN|ENTRY PERMIT|VISA/)) return 'passport';
  if (T(/STUDENT ID|STUDENT CARD|بطاقة طالب|UNIVERSITY ID|STUDENT NO/)) return 'student';
  if (T(/784[-\s]?\d{4}[-\s]?\d{7}[-\s]?\d/) && T(/RESIDENCE|إقامة|اقامة|ENTRY PERMIT/) && T(/SPONSOR|PROFESSION|FILE/)) return 'visa';
  if (T(/784[-\s]?\d{4}[-\s]?\d{7}[-\s]?\d/) && T(/IDENTITY|RESIDENT|ID CARD|EMIRATES|هوية|الإمارات/)) return 'emirates_id';
  if (T(/\d{5}-\d{7}-\d/) && T(/NATIONAL IDENTITY|IDENTITY CARD|PAKISTAN/)) return 'cnic';
  if (T(/DRIVING LICEN|DRIVER.?S LICEN/)) return 'licence';
  if (T(/RESIDENCE|ENTRY PERMIT|VISA/)) return 'visa';
  if (T(/INSURANCE|POLICY NO|INSURED|MEMBER ID/)) return 'insurance';
  if (T(/MARKS|SECONDARY SCHOOL CERTIFICATE|INTERMEDIATE|MATRIC|\bSSC\b|\bHSSC\b|BOARD OF/)) return 'dmc';
  if (T(/TRANSCRIPT|BACHELOR OF|MASTER OF|CGPA|DEGREE/)) return 'degree';
  if (T(/\bPTE\b|IELTS|TOEFL|PEARSON/)) return 'test';
  if (T(/E-TICKET|BOARDING|ITINERARY|BOOKING REF|\bPNR\b|FLIGHT/)) return 'ticket';
  if (T(/\bIBAN\b|ACCOUNT STATEMENT|BANK|CHEQUE|ACCOUNT NO/)) return 'bank';
  if (T(/PATIENT|LABORATORY|HOSPITAL|CLINIC|MEDICAL/)) return 'medical';
  if (T(/CERTIFICATE/)) return 'certificate';
  if (/bank/.test(n)) return 'bank'; if (/health|medical/.test(n)) return 'medical';
  if (/school|college/.test(n)) return 'dmc'; if (/universit/.test(n)) return 'degree';
  if (/travel/.test(n)) return 'ticket'; if (/uae|emirates/.test(n)) return 'emirates_id';
  return 'other';
}
function extractDetails(rawText, type) {
  const text = normDigits(rawText);
  const lines = text.split(/\r?\n/).map(l => l.replace(/\s+/g, ' ').trim()).filter(Boolean);
  const flat = lines.join('\n');
  const mrz = parseMRZ(text);
  const fields = {};
  const tidy = (k, v) => {
    if (!v) return '';
    if (DATE_KEYS.has(k)) { const dm = v.match(DATE_RE); if (dm) v = dm[0]; }
    if (k === 'sex') { const sx = v.trim()[0].toUpperCase(); v = sx === 'M' ? 'Male' : sx === 'F' ? 'Female' : v; }
    if (k === 'idno' && /784/.test(v)) v = fmtEid(v);
    if (/^(name|surname|given|father|mother|patient|passenger|accname)$/.test(k) && v === v.toUpperCase() && !isArabic(v)) v = titleCase(v);
    return v.slice(0, 80);
  };
  const special = (k) => {
    if (k === 'idno') { const e = flat.match(/784[-\s]?\d{4}[-\s]?\d{7}[-\s]?\d/); if (e) return fmtEid(e[0]); const c = flat.match(/\b\d{5}-\d{7}-\d\b/); if (c && type !== 'emirates_id') return c[0]; }
    if (k === 'regno') { const c = flat.match(/\b\d{5}-\d{7}-\d\b/); if (c) return c[0]; }
    if (k === 'iban') { const m = flat.toUpperCase().match(/\b[A-Z]{2}\d{2}(?:\s?[A-Z0-9]){10,30}\b/g) || []; const v = m.find(ibanOk); if (v) return v.replace(/\s/g, '').replace(/(.{4})/g, '$1 ').trim(); }
    if (k === 'passno' && type === 'passport') { const m = flat.match(/\b[A-Z]{1,2}\d{6,8}\b/); if (m) return m[0]; }
    if (k === 'fileno') { const m = flat.match(/\b\d{3}\/\d{4}\/\d{1,2}\/\d{3,7}\b/); if (m) return m[0]; }
    if (k === 'email') { const m = flat.match(/[\w.+-]+@[\w-]+\.[\w.]+/); if (m) return m[0]; }
    return '';
  };
  const find = (k) => {
    let v = special(k);
    const labelFirst = k === 'nat' || k === 'name';
    if (!v && labelFirst && LABELS[k]) v = labelValue(lines, LABELS[k], k);
    if (!v && mrz[k]) v = mrz[k];
    if (!v && LABELS[k]) v = labelValue(lines, LABELS[k], k);
    return tidy(k, v);
  };
  for (const [k] of DOC_TYPES[type].fields) { const v = find(k); if (v) fields[k] = v; }
  // names of organisations usually sit on their own line ("Emirates NBD", "Daman Health Insurance")
  const ORG = { bank: /\b(bank|nbd|hbl|adcb|fab|mashreq|meezan|ubl|alfalah)\b/i, insurer: /insurance|takaful/i, uni: /universit|college/i, hospital: /hospital|clinic|medical cent/i };
  for (const [k] of DOC_TYPES[type].fields) if (!fields[k] && ORG[k]) { const l = lines.find(x => ORG[k].test(x) && !x.includes(':') && !/@/.test(x) && x.length <= 50 && !/statement|card|certificate/i.test(x)); if (l) fields[k] = l.split(/[\u0600-\u06FF]/)[0].trim() || l; }
  // the person's own name, if the document mentions it but no "Name" label was found
  const myName = (me().name || '').trim();
  if (myName && !fields.name && DOC_TYPES[type].fields.some(([k]) => k === 'name') && flat.toLowerCase().includes(myName.toLowerCase())) fields.name = myName;
  if (mrz.idno && type === 'emirates_id' && !fields.idno) fields.idno = fmtEid(mrz.idno);
  // everything else useful, as extra details
  const used = new Set(Object.values(fields).map(v => v.replace(/\W/g, '').toLowerCase()));
  const extras = [];
  const add = (label, value) => {
    value = (value || '').trim(); const key = value.replace(/\W/g, '').toLowerCase();
    if (key.length < 2 || [...used].some(u => u && (u.includes(key) || key.includes(u)) && Math.min(u.length, key.length) >= 4)) return;
    if (extras.some(([l]) => l.toLowerCase() === label.toLowerCase())) label = label + ' ' + (extras.filter(([l]) => l.startsWith(label)).length + 1);
    used.add(key); extras.push([label, value.slice(0, 80)]);
  };
  const typeKeys = new Set(DOC_TYPES[type].fields.map(([k]) => k));
  // known labels that this kind of document doesn't list (e.g. "ID NO" on a student card)
  for (const k of Object.keys(LABELS)) {
    if (typeKeys.has(k) || ['date', 'from', 'to', 'year', 'bank', 'board', 'plan', 'network', 'title'].includes(k)) continue;
    const v = tidy(k, special(k) || labelValue(lines, LABELS[k], k, true));
    if (v) add(KEY_LABEL[k] || titleCase(k), v);
  }
  // any other "Label: value" line
  for (const L of lines) {
    const m = L.split(/[؀-ۿ]/)[0].match(/^([A-Za-z][A-Za-z .'\/&()-]{1,30}?)\s*[:：]\s*(.{1,70})$/);
    if (m) { const v = cleanValue(cutAtLabel(m[2])); if (v) add(titleCase(m[1].trim()), v); }
  }
  (flat.toUpperCase().match(/\b[A-Z]{2}\d{2}(?:\s?[A-Z0-9]){10,30}\b/g) || []).filter(ibanOk).forEach(v => add('IBAN', v.replace(/\s/g, '')));
  (flat.match(/784[-\s]?\d{4}[-\s]?\d{7}[-\s]?\d/g) || []).forEach(v => add('Emirates ID number', fmtEid(v)));
  (flat.match(/\b\d{5}-\d{7}-\d\b/g) || []).forEach(v => add('CNIC number', v));
  (flat.match(/[\w.+-]+@[\w-]+\.[\w.]+/g) || []).forEach(v => add('Email', v));
  (flat.match(/(?:\+|00)\d[\d\s-]{8,15}\d/g) || []).forEach(v => add('Phone', v.trim()));
  lines.filter(l => /mark|total|score|obtained/i.test(l)).forEach(l => { const m = l.match(/\b(\d{1,4})\s*\/\s*(\d{2,4})\b/); if (m && !DATE_RE.test(m[0])) add('Marks', `${m[1]} / ${m[2]}`); DATE_RE.lastIndex = 0; });
  (flat.match(DATE_RE) || []).filter(v => parseDate(v)).forEach(v => add('Date', v));
  (flat.match(/\b[A-Z]{0,3}\d[\d-]{5,}\d\b/g) || []).forEach(v => add('Number', v));
  return { fields, extras: extras.slice(0, 16) };
}

// --- reading text with Google Drive -------------------------------------------------------
async function deleteTemp(id) { try { await gfetch(`${API}/files/${id}`, { method: 'DELETE' }); } catch {} }
async function exportText(id) { return (await gfetch(`${API}/files/${id}/export?mimeType=text/plain`)).text(); }
async function ocrViaUpload(blob) {
  const meta = { name: 'SENTRA reading (temporary)', mimeType: 'application/vnd.google-apps.document', parents: ['root'] };
  const boundary = 'sentra' + Math.random().toString(16).slice(2);
  const body = new Blob([`--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(meta)}\r\n`,
    `--${boundary}\r\nContent-Type: ${blob.type || 'image/jpeg'}\r\n\r\n`, blob, `\r\n--${boundary}--`]);
  const r = await gfetch(`${UPLOAD}/files?uploadType=multipart&ocrLanguage=en&fields=id`, { method: 'POST', headers: { 'Content-Type': `multipart/related; boundary=${boundary}` }, body });
  return (await r.json()).id;
}
async function ocrFile(f) {
  const m = f.mimeType || '';
  if (m === 'application/vnd.google-apps.document') return exportText(f.id);
  const k = kindOf(f);
  if (k !== 'img' && k !== 'pdf') throw new Error('SENTRA can read details from photos and PDFs.');
  if (!navigator.onLine) throw new Error('Reading needs internet. Connect and try again.');
  if (!token()) throw new AuthError('signin');
  let tmp = null;
  try {
    try { tmp = (await driveJSON(`${API}/files/${f.id}/copy?ocrLanguage=en&fields=id`, 'POST', { name: 'SENTRA reading (temporary)', mimeType: 'application/vnd.google-apps.document', parents: ['root'] })).id; }
    catch (e) {
      if (e instanceof AuthError || k !== 'img') throw e;
      // e.g. HEIC photos: turn into a JPEG on the phone, then let Google read that
      const small = await makeSmall(await download(f), 2200);
      tmp = await ocrViaUpload(small);
    }
    return await exportText(tmp);
  } finally { if (tmp) deleteTemp(tmp); }
}
async function saveText(id, text) { const { iv, ct } = await seal(enc.encode(text)); await idbPut('meta', 'ocr:' + id, { iv, ct }); S.ocr.set(id, text); }
async function loadTexts() {
  S.ocr = new Map();
  const keys = (await idbKeys('meta').catch(() => [])).filter(k => String(k).startsWith('ocr:'));
  for (const k of keys) { try { S.ocr.set(k.slice(4), dec.decode(await open(await idbGet('meta', k)))); } catch {} }
}

// --- saved details (Drive app properties) --------------------------------------------------
function readProps(f) {
  const p = f.appProperties || {};
  const type = p.st && DOC_TYPES[p.st] ? p.st : null;
  const fields = {}; const extras = [];
  for (const [k, v] of Object.entries(p)) {
    if (k.startsWith('sf.')) fields[k.slice(3)] = v;
    else if (/^sx\d+$/.test(k)) { const i = v.indexOf('|'); extras.push([+k.slice(2), v.slice(0, i), v.slice(i + 1)]); }
  }
  extras.sort((a, b) => a[0] - b[0]);
  return { type, fields, extras: extras.map(([, l, v]) => [l, v]) };
}
// one list of rows: {key, label, value}; key is set for the type's own fields
function detailRows(f) {
  const d = readProps(f); if (!d.type) return [];
  const rows = DOC_TYPES[d.type].fields.filter(([k]) => d.fields[k]).map(([k, l]) => ({ key: k, label: l, value: d.fields[k] }));
  return rows.concat(d.extras.map(([l, v]) => ({ label: l, value: v })));
}
const MAX_DETAILS = 28;
function fitProp(k, v) { v = String(v); while (v && utf8len(k) + utf8len(v) > 124) v = v.slice(0, -1); return v; }
const detailKeys = (f) => Object.keys(f.appProperties || {}).filter(k => k === 'st' || k.startsWith('sf.') || /^sx\d+$/.test(k));
async function patchProps(f, props) {
  const u = await driveJSON(`${API}/files/${f.id}?fields=${FIELDS}`, 'PATCH', { appProperties: props });
  replaceFile(f._sec, u); await saveListing();
  const out = { ...u, _sec: f._sec };
  if (VIEWER_HOOK && VIEWER_HOOK.id === f.id) VIEWER_HOOK.saved(out);
  return out;
}
async function saveRows(f, type, rows) {
  const props = {};
  for (const k of detailKeys(f)) props[k] = null;
  props.st = type;
  const own = new Map(DOC_TYPES[type].fields);
  let x = 0, n = 0;
  for (const r of rows) {
    const label = (r.label || '').trim(), value = (r.value || '').trim();
    if (!value || n >= MAX_DETAILS) continue;
    const key = r.key && own.get(r.key) === label ? r.key : [...own].find(([, l]) => l.toLowerCase() === label.toLowerCase())?.[0];
    if (key && !props['sf.' + key]) props['sf.' + key] = fitProp('sf.' + key, value);
    else props['sx' + x] = fitProp('sx' + x, `${(label || 'Detail').replace(/\|/g, '/')}|${value}`), x++;
    n++;
  }
  return patchProps(f, props);
}
async function saveDetails(f, type, fields, extras) {
  const rows = DOC_TYPES[type].fields.map(([k, l]) => ({ key: k, label: l, value: fields[k] || '' })).concat(extras.map(([l, v]) => ({ label: l, value: v })));
  return saveRows(f, type, rows);
}
async function removeDetails(f) {
  const props = {}; for (const k of detailKeys(f)) props[k] = null;
  const u = await patchProps(f, props);
  S.ocr.delete(f.id); try { await idbDel('meta', 'ocr:' + f.id); } catch {}
  return u;
}
const typeLabel = (f) => { const t = (f.appProperties || {}).st; return t && t !== 'other' && DOC_TYPES[t] ? DOC_TYPES[t].label.split(' (')[0].split(' / ')[0] : ''; };

// --- details card (in the viewer) and sheets --------------------------------------------------
function copyText(v, el) {
  const done = () => {
    if (el) { el.classList.add('copied'); clearTimeout(el._ct); el._ct = setTimeout(() => el.classList.remove('copied'), 1200); }
    else toast('Copied ✓', 1400);
  };
  if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(v).then(done, () => fallbackCopy(v, done));
  else fallbackCopy(v, done);
}
function fallbackCopy(v, done) { const t = document.createElement('textarea'); t.value = v; t.style.position = 'fixed'; t.style.opacity = '0'; document.body.appendChild(t); t.select(); try { document.execCommand('copy'); done(); } catch {} t.remove(); }
const drow = (label, value) => `<button class="drow" data-copy="${esc(value)}" aria-label="Copy ${esc(label)}"><span class="dv"><small>${esc(label)}</small><b>${esc(value)}</b></span><span class="dcopy">${ico('copy')}</span><span class="dok">Copied ✓</span></button>`;
const copyAllText = (f) => detailRows(f).map(r => `${r.label}: ${r.value}`).join('\n');
function detailsCard(f) {
  const d = readProps(f);
  const canRead = ['img', 'pdf'].includes(kindOf(f)) || (f.mimeType || '') === 'application/vnd.google-apps.document';
  const ro = isShared(f) && !caps(f).canEdit;
  if (!d.type) {
    if (ro) return '';
    return canRead ? `<div class="dcard empty"><span class="dic">${ico('scan')}</span><div class="grow"><b>Read details from this document</b><small>Names, numbers and dates you can copy</small></div><button class="dbtn" data-v="read">Read</button></div>`
      : `<div class="dcard empty"><span class="dic">${ico('scan')}</span><div class="grow"><b>Details</b><small>Add numbers or dates you want to copy quickly</small></div><button class="dbtn" data-v="adddetail">Add</button></div>`;
  }
  const rows = detailRows(f);
  return `<div class="dcard"><div class="dhead"><span class="dic">${ico('scan')}</span><b>${esc(DOC_TYPES[d.type].label)}</b>
      ${rows.length > 1 ? `<button class="dlink" data-copy="${esc(copyAllText(f))}">Copy all</button>` : ''}${ro ? '' : '<button class="dlink" data-v="details">Edit</button>'}${S.ocr.get(f.id) || canRead ? '<button class="dlink" data-v="alltext">Text</button>' : ''}</div>
    ${rows.map(r => drow(r.label, r.value)).join('') || '<p class="note" style="margin:6px 2px">No details saved yet.</p>'}
    ${ro ? '' : `<button class="dadd" data-v="adddetail">${ico('plus')} Add detail</button>`}</div>`;
}
function addDetailSheet(f) {
  const bd = sheet(`<h3>Add a detail</h3><p class="sub">For example “ID number” and the number itself.</p>
    <div class="field"><label>Name of the detail</label><input id="dl" placeholder="e.g. ID number" autocomplete="off" autocapitalize="sentences"></div>
    <div class="field"><label>Value</label><input id="dvv" placeholder="e.g. Q23116118" autocomplete="off" autocapitalize="off" spellcheck="false"></div>
    <div class="row"><button data-a="close">Cancel</button><button class="primary" data-a="save">Add</button></div>`, async (a) => {
    if (a !== 'save') return;
    const label = $('#dl', bd).value.trim(), value = $('#dvv', bd).value.trim();
    if (!value) return toast('Type the value first');
    const btn = bd.querySelector('[data-a=save]'); if (btn.disabled) return; btn.disabled = true; btn.textContent = 'Saving…';
    try {
      const type = readProps(f).type || 'other';
      if (detailRows(f).length >= MAX_DETAILS) throw new Error(`A document can keep up to ${MAX_DETAILS} details.`);
      const u = await saveRows(f, type, detailRows(f).concat([{ label: label || 'Detail', value }]));
      closeSheet(); toast('Detail added ✓'); return u;
    } catch (e) { btn.disabled = false; btn.textContent = 'Add'; handleErr(e); }
  });
  setTimeout(() => { const i = $('#dl', bd); if (i) i.focus(); }, 250);
}
async function readFlow(f, onSaved) {
  const bd = sheet(`<h3>Reading “${esc(f.name)}”…</h3><p class="note">Google is reading the text in this document. This takes a few seconds.</p><div class="spinner"></div>`);
  bd.dataset.busy = '1';
  let text;
  try { text = await ocrFile(f); }
  catch (e) { closeSheet(); return handleErr(e); }
  await saveText(f.id, text).catch(() => {});
  const cur = readProps(f);
  const type = cur.type || guessType(text, f);
  const { fields, extras } = extractDetails(text, type);
  closeSheet();
  // keep anything already saved, then add what was read
  const rows = detailRows(f);
  for (const [k, l] of DOC_TYPES[type].fields) if (!rows.some(r => r.key === k)) rows.push({ key: k, label: l, value: fields[k] || '' });
  editDetails(f, type, rows, extras, onSaved, text, true);
}
function editDetails(f, type, rows, found = [], onSaved, text = '', fresh = false) {
  rows = rows.map(r => ({ ...r }));
  const had = !!readProps(f).type;
  // show the type's empty fields so they're easy to fill
  const withBlanks = () => { for (const [k, l] of DOC_TYPES[type].fields) if (!rows.some(r => r.key === k)) rows.push({ key: k, label: l, value: '' }); };
  withBlanks();
  const draw = () => {
    const html = `<h3>${fresh ? 'Check the details' : 'Edit details'}</h3>
      <p class="sub">${fresh ? 'Fix anything read wrongly. Empty boxes are not saved.' : 'Change any name or value. Empty boxes are not saved.'}</p>
      <div class="field"><label>Type of document</label><select id="dtype">${Object.entries(DOC_TYPES).map(([k, v]) => `<option value="${k}" ${k === type ? 'selected' : ''}>${esc(v.label)}</option>`).join('')}</select></div>
      <div class="erows">${rows.map((r, i) => `<div class="erow" data-ri="${i}"><input class="el" data-rl="${i}" value="${esc(r.label)}" placeholder="Name" autocomplete="off" aria-label="Detail name"><div class="ev"><input data-rv="${i}" value="${esc(r.value)}" placeholder="Value" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="${esc(r.label)}"><button class="ex" data-a="del:${i}" aria-label="Delete ${esc(r.label)}">${ico('x')}</button></div></div>`).join('')}</div>
      <button class="dadd" data-a="addrow">${ico('plus')} Add detail</button>
      ${found.length ? `<div class="label" style="margin:16px 6px 8px">Also found — tick to keep</div>${found.map(([l, v], i) => `<label class="xrow"><input type="checkbox" data-xi="${i}"><span><small>${esc(l)}</small>${esc(v)}</span></label>`).join('')}` : ''}
      <div class="row" style="margin-top:14px"><button data-a="close">Cancel</button><button class="primary" data-a="save">Save details</button></div>
      ${had && !fresh ? `<button class="dremove" data-a="removeall">Remove all details</button>` : ''}`;
    const bd = sheet(html, async (a) => {
      collect();
      if (a.startsWith('del:')) { rows.splice(+a.slice(4), 1); return draw(); }
      if (a === 'addrow') { rows.push({ label: '', value: '' }); draw(); const ins = sheetEl().querySelectorAll('[data-rl]'); const last = ins[ins.length - 1]; if (last) { last.focus(); last.scrollIntoView({ block: 'center' }); } return; }
      if (a === 'removeall') return confirmRemove();
      if (a !== 'save') return;
      const keep = [...sheetEl().querySelectorAll('[data-xi]')].filter(x => x.checked).map(x => found[+x.dataset.xi]);
      const all = rows.concat(keep.map(([l, v]) => ({ label: l, value: v })));
      if (all.filter(r => (r.value || '').trim()).length > MAX_DETAILS) return toast(`Up to ${MAX_DETAILS} details per document`);
      const btn = sheetEl().querySelector('[data-a=save]'); if (btn.disabled) return; btn.disabled = true; btn.textContent = 'Saving…';
      try { const u = await saveRows(f, type, all); closeSheet(); toast('Details saved ✓'); onSaved && onSaved(u); render(); }
      catch (e) { btn.disabled = false; btn.textContent = 'Save details'; handleErr(e); }
    });
    const collect = () => {
      bd.querySelectorAll('[data-rl]').forEach(i => { rows[+i.dataset.rl].label = i.value; });
      bd.querySelectorAll('[data-rv]').forEach(i => { rows[+i.dataset.rv].value = i.value; });
    };
    bd.querySelector('#dtype').addEventListener('change', (e) => {
      collect(); type = e.target.value;
      rows = rows.filter(r => !r.key || (r.value || '').trim()).map(r => DOC_TYPES[type].fields.some(([k]) => k === r.key) ? r : { label: r.label, value: r.value });
      if (text) { const re = extractDetails(text, type).fields; for (const [k, l] of DOC_TYPES[type].fields) if (re[k] && !rows.some(r => r.key === k)) rows.push({ key: k, label: l, value: re[k] }); }
      withBlanks(); draw();
    });
  };
  const confirmRemove = () => sheet(`<h3>Remove all details?</h3><p class="note">The saved names, numbers and dates for “${esc(f.name)}” will be removed. The document itself stays. You can read it again any time.</p>
      <div class="row"><button data-a="close">Cancel</button><button class="danger" data-a="yes">Remove</button></div>`, async (a) => {
      if (a !== 'yes') return;
      const btn = sheetEl().querySelector('[data-a=yes]'); if (btn.disabled) return; btn.disabled = true; btn.textContent = 'Removing…';
      try { const u = await removeDetails(f); closeSheet(); toast('Details removed'); onSaved && onSaved(u); render(); }
      catch (e) { btn.disabled = false; btn.textContent = 'Remove'; handleErr(e); }
    });
  draw();
}
function allTextSheet(f, onSaved) {
  const text = S.ocr.get(f.id);
  const lines = (text || '').split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  const bd = sheet(`<h3>All text</h3><p class="sub">Tap any line to copy it.</p>
    ${lines.length ? `<div class="tlines">${lines.map(l => `<button class="tline" data-copy="${esc(l)}">${esc(l)}</button>`).join('')}</div>`
      : `<p class="note">The full text isn't saved on this phone yet.</p><div class="row"><button class="primary" data-a="read">Read the document</button></div>`}`,
    (a) => { if (a === 'read') { closeSheet(); readFlow(f, onSaved); } });
  bd.addEventListener('click', (e) => { const c = e.target.closest('[data-copy]'); if (c) copyText(c.dataset.copy); });
}
function offerRead(f) {
  if (!['img', 'pdf'].includes(kindOf(f))) return;
  sheet(`<h3>Read details from it?</h3><p class="note">SENTRA can pick out names, numbers and dates from “${esc(f.name)}” and give each one a copy button.</p>
    <div class="row"><button data-a="close">Not now</button><button class="primary" data-a="read">Read details</button></div>`,
    (a) => { if (a === 'read') { closeSheet(); readFlow(f); } });
}
// search inside saved details and read text
function detailText(f) {
  const d = f.appProperties || {};
  return Object.entries(d).filter(([k]) => k.startsWith('sf.') || /^sx\d+$/.test(k)).map(([, v]) => v).join(' ') + ' ' + ((f.appProperties || {}).st ? (DOC_TYPES[(f.appProperties).st] || {}).label || '' : '');
}
let driveSearchTimer = 0;
function driveSearch(q) {
  clearTimeout(driveSearchTimer);
  if (!q || q.length < 3 || !navigator.onLine || !token()) { S.remoteHits = null; return; }
  driveSearchTimer = setTimeout(async () => {
    try {
      const qq = q.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
      const r = await gfetch(`${API}/files?q=${encodeURIComponent(`fullText contains '${qq}' and trashed = false`)}&fields=files(id)&pageSize=100`);
      const ids = new Set(((await r.json()).files || []).map(x => x.id));
      if (S.query.trim().toLowerCase() === q) { S.remoteHits = { q, ids }; if (S.route.name === 'search') { lastAppHtml = ''; renderSearch(); loadThumbs(); const n = $('#q'); if (n) { n.focus(); n.setSelectionRange(n.value.length, n.value.length); } } }
    } catch {}
  }, 600);
}

/* ------------------------------------------------------------------ sharing with people (Google Drive permissions)
 * Levels: view = can look only (Drive blocks download/print/copy for viewers), download = can view and save, edit = can change.
 * Everything shared through SENTRA is tagged with the public property sentraShare=1, so the other person's SENTRA can find it.
 */
const LEVELS = {
  view: { label: 'View only', note: 'Can open and look. Download, send and print are blocked (screenshots can\'t be blocked).', role: 'reader', icon: 'eye' },
  download: { label: 'View & download', note: 'Can open, save and send copies.', role: 'reader', icon: 'download' },
  edit: { label: 'Can edit', note: 'Can also add, rename and delete. Deleted items go to your Drive Bin.', role: 'writer', icon: 'edit' },
};
const SHARED_FIELDS = FIELDS + ',owners(displayName,emailAddress),capabilities(canDownload,canEdit,canRename,canTrash,canAddChildren,canCopy)';
const isOwnerOfApp = () => !!S.isOwner;
async function checkOwner() {
  const email = (me().email || '').toLowerCase(); if (!email) { S.isOwner = false; return; }
  const d = await crypto.subtle.digest('SHA-256', enc.encode(email));
  S.isOwner = [...new Uint8Array(d)].map(x => x.toString(16).padStart(2, '0')).join('') === CFG.ownerHash;
}
const people = () => { try { return JSON.parse(localStorage.getItem(LS.people) || '[]'); } catch { return []; } };
function rememberPerson(email) { const l = people(); if (!l.includes(email)) { l.push(email); localStorage.setItem(LS.people, JSON.stringify(l)); } }
const allowedList = () => { try { return JSON.parse(localStorage.getItem(LS.allowed) || '[]'); } catch { return []; } };
function markAllowed(email) { const l = allowedList(); if (!l.includes(email)) { l.push(email); localStorage.setItem(LS.allowed, JSON.stringify(l)); } }
const validEmail = (e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);
const qEsc = (s) => s.replace(/\\/g, '\\\\').replace(/'/g, "\\'");

async function filesInFolder(id, depth = 0) {
  if (S.files[id] && depth === 0 && (S.sections.some(s => s.id === id) || folderById(id))) return allFolderIds(id).flatMap(x => S.files[x] || []);
  const kids = await listChildren(id); const out = kids.filter(f => f.mimeType !== FOLDER);
  if (depth < 4) for (const k of kids.filter(f => f.mimeType === FOLDER)) out.push(...await filesInFolder(k.id, depth + 1));
  return out;
}
async function setViewOnly(item, on) {
  // Drive's "viewers can't download" switch works per file, so apply it to every file the share covers
  const isFolder = item.mimeType === FOLDER;
  const targets = [];
  if (!isFolder) targets.push(item);
  else if (item.id === ROOT_ID) { for (const s of S.sections) targets.push(...await filesInFolder(s.id)); targets.push(...(S.files[ROOT_ID] || [])); }
  else targets.push(...await filesInFolder(item.id));
  for (const f of targets) if (!!f.copyRequiresWriterPermission !== on) {
    await driveJSON(`${API}/files/${f.id}?fields=id`, 'PATCH', { copyRequiresWriterPermission: on }).catch(() => {});
    f.copyRequiresWriterPermission = on;
  }
  if (isFolder) await driveJSON(`${API}/files/${item.id}?fields=id`, 'PATCH', { properties: { sentraViewOnly: on ? '1' : null } }).catch(() => {});
  if (isFolder && item.id === ROOT_ID) S.rootViewOnly = on;
  const sec = S.sections.find(s => s.id === item.id) || folderById(item.id); if (sec) sec.viewOnly = on;
}
async function shareItem(item, email, level, notify) {
  const msg = `${me().name || 'Someone'} shared “${item.name}” with you in SENTRA. Open it here: ${CFG.appUrl}`;
  const qs = `sendNotificationEmail=${notify ? 'true' : 'false'}${notify ? '&emailMessage=' + encodeURIComponent(msg) : ''}&fields=id`;
  await driveJSON(`${API}/files/${item.id}/permissions?${qs}`, 'POST', { type: 'user', role: LEVELS[level].role, emailAddress: email });
  const tags = { sentraShare: '1' };
  if (item.id === ROOT_ID) tags.sentraRoot = '1';
  else if (item.mimeType !== FOLDER) tags.sentraCat = sectionName(topSec(item._sec || (item.parents || [])[0])) || 'Other';
  await driveJSON(`${API}/files/${item.id}?fields=id`, 'PATCH', { properties: tags });
  if (level === 'view') await setViewOnly(item, true);
  else if (level === 'download' && (item.copyRequiresWriterPermission || (item.properties || {}).sentraViewOnly === '1' || (item.id === ROOT_ID && S.rootViewOnly))) await setViewOnly(item, false);
  rememberPerson(email);
}
async function stopSharing(item, email) {
  const r = await gfetch(`${API}/files/${item.id}/permissions?fields=permissions(id,emailAddress,role)`);
  const p = ((await r.json()).permissions || []).find(x => (x.emailAddress || '').toLowerCase() === email);
  if (p) await gfetch(`${API}/files/${item.id}/permissions/${p.id}`, { method: 'DELETE' });
}
// what I have shared with one person: top-level items only (things inside a shared folder come with it)
async function sharedWith(email) {
  const get = async (rel) => {
    const q = encodeURIComponent(`'me' in owners and '${qEsc(email)}' in ${rel} and trashed = false`);
    return ((await (await gfetch(`${API}/files?q=${q}&fields=files(id,name,mimeType,parents,properties,copyRequiresWriterPermission)&pageSize=1000`)).json()).files) || [];
  };
  const [readers, writers] = await Promise.all([get('readers'), get('writers')]);
  const all = new Map(); readers.forEach(f => all.set(f.id, { ...f, level: f.copyRequiresWriterPermission || (f.properties || {}).sentraViewOnly === '1' ? 'view' : 'download' }));
  writers.forEach(f => all.set(f.id, { ...f, level: 'edit' }));
  const ids = new Set(all.keys());
  return [...all.values()].filter(f => (f.properties || {}).sentraFriend !== '1' && !(f.parents || []).some(p => ids.has(p)));
}
// everyone I share with (from items tagged by SENTRA)
async function discoverPeople() {
  const q = encodeURIComponent(`'me' in owners and properties has { key='sentraShare' and value='1' } and trashed = false`);
  const items = ((await (await gfetch(`${API}/files?q=${q}&fields=files(id)&pageSize=200`)).json()).files) || [];
  const myEmail = (me().email || '').toLowerCase();
  for (const it of items) {
    try {
      const ps = ((await (await gfetch(`${API}/files/${it.id}/permissions?fields=permissions(emailAddress,type)`)).json()).permissions) || [];
      ps.filter(p => p.type === 'user' && p.emailAddress && p.emailAddress.toLowerCase() !== myEmail).forEach(p => rememberPerson(p.emailAddress.toLowerCase()));
    } catch {}
  }
}

/* --- Shared with me ------------------------------------------------------------------------- */
async function listSharedDeep(id, depth) {
  // documents inside folders of a shared category are shown together in that category
  const kids = await listShared(id); const out = kids.filter(x => x.mimeType !== FOLDER);
  if (depth < 4) for (const k of kids.filter(x => x.mimeType === FOLDER)) { try { out.push(...await listSharedDeep(k.id, depth + 1)); } catch {} }
  return out;
}
async function listShared(id) {
  const out = []; let page = '';
  do {
    const qq = encodeURIComponent(`'${id}' in parents and trashed = false`);
    const j = await (await gfetch(`${API}/files?q=${qq}&fields=nextPageToken,files(${SHARED_FIELDS})&pageSize=1000&orderBy=folder,name${page ? '&pageToken=' + page : ''}`)).json();
    out.push(...(j.files || [])); page = j.nextPageToken || '';
  } while (page);
  return out;
}
// Shared with me, organised like the owner's home: one group per person, category cards inside
async function loadShared() {
  if (!token()) return;
  const q = encodeURIComponent(`sharedWithMe = true and properties has { key='sentraShare' and value='1' } and trashed = false`);
  const r = await gfetch(`${API}/files?q=${q}&fields=files(${SHARED_FIELDS})&pageSize=500&orderBy=folder,name`);
  S.shared = ((await r.json()).files || []);
  const groups = {}, catMap = {}, sfiles = {};
  const ownerOf = (f) => (f.owners || [])[0] || {};
  const keyOf = (o) => (o.emailAddress || 'unknown').toLowerCase();
  const addCat = (owner, cat) => { const k = keyOf(owner); (groups[k] = groups[k] || { email: k, name: owner.displayName || k, cats: [] }); if (!catMap[cat.id]) { groups[k].cats.push(cat); catMap[cat.id] = cat; } };
  const folderCat = (f, owner, extraProps) => ({ id: f.id, name: f.name, owners: [owner], capabilities: f.capabilities, properties: { ...(f.properties || {}), ...(extraProps || {}) }, folder: true });
  for (const f of S.shared.filter(x => x.mimeType === FOLDER)) {
    const owner = ownerOf(f);
    if ((f.properties || {}).sentraRoot === '1' || f.name === 'SENTRA') {
      let kids = []; try { kids = await listShared(f.id); } catch {}
      const vo = (f.properties || {}).sentraViewOnly === '1' ? { sentraViewOnly: '1' } : {};
      kids.filter(k => k.mimeType === FOLDER).forEach(k => addCat(owner, folderCat(k, owner, vo)));
      const loose = kids.filter(k => k.mimeType !== FOLDER);
      if (loose.length) { const id = 'v:' + f.id; sfiles[id] = loose; addCat(owner, { id, name: 'Unsorted', owners: [owner], virtual: true }); }
    } else addCat(owner, folderCat(f, owner));
  }
  for (const f of S.shared.filter(x => x.mimeType !== FOLDER)) {
    const owner = ownerOf(f), k = keyOf(owner), cat = (f.properties || {}).sentraCat || 'Other';
    if (groups[k] && groups[k].cats.some(c => c.folder && c.name === cat)) continue; // already inside a shared category
    const id = 'v:' + k + ':' + cat;
    if (!catMap[id]) { sfiles[id] = []; addCat(owner, { id, name: cat, owners: [owner], virtual: true }); }
    sfiles[id].push(f);
  }
  await Promise.all(Object.values(catMap).filter(c => c.folder).map(async c => {
    try { sfiles[c.id] = await listSharedDeep(c.id, 0); } catch { sfiles[c.id] = []; }
  }));
  Object.values(groups).forEach(g => g.cats.sort((a, b) => a.name.localeCompare(b.name)));
  S.sfiles = sfiles; S.sharedCatMap = catMap; S.sharedGroups = Object.values(groups).sort((a, b) => a.name.localeCompare(b.name));
  S.sharedNames = {}; Object.values(catMap).forEach(c => { S.sharedNames[c.id] = c.name; });
  if (['shared', 'home', 'friend'].includes(S.route.name) || (S.route.name === 'section' && S.route.shared)) render();
}
function catAccess(c) {
  if (!c.virtual) return accessOf(c);
  const levels = new Set((S.sfiles[c.id] || []).map(accessOf));
  return levels.size === 1 ? [...levels][0] : 'mixed';
}
const accLabel = (k) => k === 'mixed' ? 'Mixed access' : LEVELS[k].label;
function sharedCards(cats) {
  return `<div class="grid">${cats.map(c => { const l = catIcon(c.name, c.id); const n = (S.sfiles[c.id] || []).length; const a = catAccess(c); return `
    <button class="sec" style="${l.style}" data-shared-open="${c.id}">${l.html}
      <span style="min-width:0"><div class="nm">${esc(c.name)}</div><div class="ct">${n} document${n === 1 ? '' : 's'}</div><span class="acc ${a} short">${{ view: 'View only', download: 'Download', edit: 'Can edit', mixed: 'Mixed' }[a]}</span></span></button>`; }).join('')}</div>`;
}
async function openSharedFolder(id) {
  history.pushState({ r: 1 }, ''); go({ name: 'section', id, shared: true });
  if (!S.sfiles[id] && navigator.onLine && token()) {
    try { S.sfiles[id] = (await listShared(id)).filter(f => f.mimeType !== FOLDER); }
    catch (e) { S.sfiles[id] = []; handleErr(e); }
    if (S.route.id === id) render();
  }
}
const caps = (f) => f.capabilities || { canDownload: true, canEdit: true, canRename: true, canTrash: true, canAddChildren: true, canCopy: true };
const isShared = (f) => !!(f.owners && f.owners.length && (f.owners[0].emailAddress || '').toLowerCase() !== (me().email || '').toLowerCase());
const accessOf = (f) => { const c = caps(f); if (c.canEdit) return 'edit'; if (!c.canDownload || f.copyRequiresWriterPermission || (f.properties || {}).sentraViewOnly === '1') return 'view'; return 'download'; };
async function viewOnlyPreview(f, body) {
  // download is blocked for view-only items: show Google's large preview image instead
  try {
    if (!f.thumbnailLink) throw new Error('none');
    const r = await fetch(f.thumbnailLink.replace(/=s\d+$/, '=s2000'), { headers: { Authorization: 'Bearer ' + token() } });
    if (!r.ok) throw new Error('none');
    viewerUrl = URL.createObjectURL(await r.blob());
    body.innerHTML = `<div class="vonote">${ico('eye')}<span>View only. ${kindOf(f) === 'pdf' ? 'Showing the first page. ' : ''}Shared by ${esc((f.owners && f.owners[0] && f.owners[0].displayName) || 'the owner')}.</span></div><img src="${viewerUrl}" alt="">
      ${f.webViewLink ? `<a class="linkbtn" href="${esc(f.webViewLink)}" target="_blank" rel="noopener">See all pages in Google Drive</a>` : ''}`;
  } catch {
    body.innerHTML = `<div class="empty">This document is shared with you as <b>view only</b>, so SENTRA can't show it here.<br><br>
      ${f.webViewLink ? `<a class="bigbtn" style="display:inline-grid;place-items:center;text-decoration:none" href="${esc(f.webViewLink)}" target="_blank" rel="noopener">Open in Google Drive</a>` : ''}</div>`;
  }
}

/* --- share sheet --------------------------------------------------------------------------- */
function shareSheet(preset = {}) {
  // preset: { items: [...] } fixed things to share, { email } a friend, { pick: 'everything'|'cats'|'docs' }
  const fixed = preset.items && preset.items.length ? preset.items : (preset.item ? [preset.item] : null);
  let level = 'download', notify = false, pick = fixed ? 'fixed' : (preset.pick || 'docs'), filter = '';
  const chosenCats = new Set(), chosenDocs = new Set();
  const st = { mail: preset.email || '' };
  const title = fixed ? (fixed.length === 1 ? `Share “${esc(fixed[0].name)}”` : `Share ${fixed.length} documents`) : 'Share';
  const docPicker = () => {
    const q = filter.toLowerCase();
    return `<div class="field" style="margin-top:4px"><input id="docfilter" placeholder="Find a document" value="${esc(filter)}" autocomplete="off"></div>
      <div class="catpick">${S.sections.map(s => {
        const docs = allFolderIds(s.id).flatMap(id => (S.files[id] || []).map(f => ({ ...f, _sec: id }))).filter(f => !q || f.name.toLowerCase().includes(q));
        if (!docs.length) return '';
        return `<div class="label" style="margin:10px 8px 6px">${esc(s.name)}</div>${docs.map(f => `<label class="xrow"><input type="checkbox" data-doc="${f.id}" ${chosenDocs.has(f.id) ? 'checked' : ''}><span>${esc(f.name)}<small>${f._sec !== s.id ? esc(folderPath(f._sec)) + ' · ' : ''}${fmtSize(f.size)}</small></span></label>`).join('')}`;
      }).join('')}</div>`;
  };
  const collect = (bd) => {
    const m = $('#shmail', bd); if (m) st.mail = m.value.trim();
    const n = $('#shnotify', bd); if (n) notify = n.checked;
    const fl = $('#docfilter', bd); if (fl) filter = fl.value;
    bd.querySelectorAll('[data-cat]').forEach(c => c.checked ? chosenCats.add(c.dataset.cat) : chosenCats.delete(c.dataset.cat));
    bd.querySelectorAll('[data-doc]').forEach(c => c.checked ? chosenDocs.add(c.dataset.doc) : chosenDocs.delete(c.dataset.doc));
  };
  const draw = () => {
    const known = people();
    const bd = sheet(`<h3>${title}</h3>
      ${preset.email ? `<p class="sub">With ${esc(preset.email)}</p>` : `<div class="field"><label>Friend's Gmail address</label><input id="shmail" type="email" inputmode="email" autocomplete="off" autocapitalize="off" placeholder="name@gmail.com" value="${esc(st.mail)}"></div>
      ${known.length ? `<div class="pchips">${known.map(e => `<button class="pchip ${st.mail === e ? 'on' : ''}" data-mail="${esc(e)}">${esc(e)}</button>`).join('')}</div>` : ''}`}
      ${fixed ? (fixed.length > 1 ? `<p class="note">${fixed.map(f => esc(f.name)).join(', ')}</p>` : '') : `<div class="label" style="margin:14px 6px 8px">What to share</div>
        <div class="themeseg tabs three">${[['docs', 'doc', 'Documents'], ['cats', 'folder', 'Categories'], ['everything', 'checks', 'Everything']].map(([k, ic, l]) => `<button class="${pick === k ? 'on' : ''}" data-pick="${k}">${ico(ic)}${l}</button>`).join('')}</div>
        ${pick === 'cats' ? `<div class="catpick">${S.sections.map(s => `<label class="xrow"><input type="checkbox" data-cat="${s.id}" ${chosenCats.has(s.id) ? 'checked' : ''}><span>${esc(s.name)}<small>${countDocs(s.id)} documents</small></span></label>`).join('')}</div>` : ''}
        ${pick === 'docs' ? docPicker() : ''}
        ${pick === 'everything' ? '<p class="note">All your categories and documents, including ones you add later.</p>' : ''}`}
      <div class="label" style="margin:14px 6px 8px">What they can do</div>
      ${Object.entries(LEVELS).map(([k, l]) => `<button class="opt lvl ${level === k ? 'sel' : ''}" data-level="${k}"><span class="oi">${ico(level === k ? 'check' : l.icon)}</span><span class="lt"><b>${l.label}</b><small>${l.note}</small></span></button>`).join('')}
      ${level === 'view' ? '<p class="note">“View only” applies to everyone who views these documents, and their SENTRA shows a preview instead of the full file.</p>' : ''}
      <label class="xrow" style="margin-top:10px"><input type="checkbox" id="shnotify" ${notify ? 'checked' : ''}><span>Also email them about it<small>Google sends the email from your account</small></span></label>
      <div class="row" style="margin-top:12px"><button data-a="close">Cancel</button><button class="primary" data-a="share">Share</button></div>`,
      async (a) => { if (a === 'share') { collect(bd); doShare(); } });
    bd.addEventListener('click', (e) => {
      const t = e.target.closest('[data-pick],[data-level],[data-mail]'); if (!t) return;
      collect(bd);
      if (t.dataset.pick) pick = t.dataset.pick;
      if (t.dataset.level) level = t.dataset.level;
      if (t.dataset.mail) st.mail = t.dataset.mail;
      const y = $('.sheet', bd).scrollTop; draw(); const s2 = $('.sheet'); if (s2) s2.scrollTop = y;
    });
    const fl = $('#docfilter', bd);
    if (fl) fl.addEventListener('input', () => { collect(bd); const pos = fl.selectionStart; const y = $('.sheet', bd).scrollTop; draw(); const n = $('#docfilter'); if (n) { n.focus(); n.setSelectionRange(pos, pos); } const s2 = $('.sheet'); if (s2) s2.scrollTop = y; });
  };
  const doShare = async () => {
    const email = (preset.email || st.mail).trim().toLowerCase();
    if (!validEmail(email)) return toast('Type a valid email address');
    if (email === (me().email || '').toLowerCase()) return toast('That is your own account');
    let items;
    if (fixed) items = fixed;
    else if (pick === 'everything') items = [{ id: ROOT_ID, name: 'Everything in SENTRA', mimeType: FOLDER }];
    else if (pick === 'cats') items = S.sections.filter(s => chosenCats.has(s.id)).map(s => ({ id: s.id, name: s.name, mimeType: FOLDER, properties: s.viewOnly ? { sentraViewOnly: '1' } : {} }));
    else items = allFiles().filter(f => chosenDocs.has(f.id));
    if (!items.length) return toast(pick === 'cats' ? 'Choose at least one category' : 'Choose at least one document');
    runShare(items, email, level, notify);
  };
  draw();
}

// share one by one; a dropped connection is retried, one failure never stops the rest, and the end says exactly what happened
const netErr = (e) => e instanceof TypeError || /load failed|network|failed to fetch|timed? ?out|429|5\d\d|rate|backend/i.test((e && e.message) || '');
async function shareWithRetry(it, email, level, notify) {
  for (let t = 1; ; t++) {
    try { return await shareItem(it, email, level, notify); }
    catch (e) { if (t >= 3 || !netErr(e) || !navigator.onLine) throw e; await new Promise(r => setTimeout(r, 900 * t)); }
  }
}
async function runShare(items, email, level, notify) {
  const step = progressSheet(`Sharing with ${email}…`, items.length);
  const done = [], failed = []; let lastErr = null, needsNotify = false, authLost = false;
  for (const [i, it] of items.entries()) {
    if (authLost) { failed.push(it); continue; }
    try { await shareWithRetry(it, email, level, notify); done.push(it); }
    catch (e) {
      failed.push(it); lastErr = e;
      if (e instanceof AuthError) authLost = true;
      if (!notify && /invalid|not.*found|notify/i.test(e.message || '')) needsNotify = true;
    }
    step(i + 1);
  }
  closeSheet();
  done.forEach(it => { const sec = S.sections.find(s => s.id === it.id); if (sec) sec.shared = true; });
  if (done.length) { S.sel = null; saveListing(); }
  if (S.route.name === 'friend' && S.route.email === email) loadFriend(email); else render();
  if (!failed.length) {
    toast(items.length === 1 ? 'Shared ✓' : `All ${items.length} shared ✓`);
    if (isOwnerOfApp() && !allowedList().includes(email)) allowHelper(email);
    return;
  }
  if (needsNotify && !done.length) return toast('Google needs to email this person first. Turn on “Also email them” and try again.', 5000);
  const why = authLost ? 'Google asked SENTRA to sign in again.' : !navigator.onLine ? 'You went offline.' : (lastErr && netErr(lastErr)) ? 'The connection dropped.' : 'Google did not accept them.';
  sheet(`<h3>${done.length ? `${done.length} of ${items.length} shared` : 'Nothing was shared'}</h3>
    <p class="sub">${failed.length === 1 ? 'One could not be shared' : `${failed.length} could not be shared`}. ${esc(why)} The rest ${done.length ? 'are shared with ' + esc(email) + '.' : 'were not changed.'}</p>
    <div class="list sharefail">${failed.slice(0, 8).map(f => `<div class="file"><span class="ic">${ico(f.mimeType === FOLDER ? 'folder' : 'doc')}</span><div class="meta"><div class="t">${esc(f.name)}</div></div></div>`).join('')}${failed.length > 8 ? `<p class="note">and ${failed.length - 8} more</p>` : ''}</div>
    <div class="row"><button data-a="close">Close</button><button class="primary" data-a="retry">${authLost ? 'Reconnect and try again' : 'Try again'}</button></div>`,
  (a) => {
    if (a !== 'retry') return;
    closeSheet();
    if (authLost && !token()) { toast('Reconnect, then tap Share again for these'); return signIn(); }
    runShare(failed, email, level, notify);
  });
}

/* --- friends: connect first, share later ------------------------------------------------------ */
const friendInfo = () => { try { return JSON.parse(localStorage.getItem('sentra.friendInfo') || '{}'); } catch { return {}; } };
function setFriendInfo(email, patch) { const all = friendInfo(); all[email] = { ...(all[email] || {}), ...patch }; localStorage.setItem('sentra.friendInfo', JSON.stringify(all)); }
function removeFriend(email) {
  localStorage.setItem(LS.people, JSON.stringify(people().filter(e => e !== email)));
  const all = friendInfo(); delete all[email]; localStorage.setItem('sentra.friendInfo', JSON.stringify(all));
}
/* --- friend links: a tiny file shared between two people so each SENTRA knows they are friends ---
 * No documents are shared by a link. Outgoing links live in "SENTRA friend links" in My Drive (not inside SENTRA).
 */
const ignoredLinks = () => { try { return JSON.parse(localStorage.getItem('sentra.ignoredLinks') || '[]'); } catch { return []; } };
function ignoreLink(id) { const l = ignoredLinks(); if (!l.includes(id)) { l.push(id); localStorage.setItem('sentra.ignoredLinks', JSON.stringify(l)); } }
async function linksFolder() {
  const saved = localStorage.getItem('sentra.linksFolder');
  if (saved) return saved;
  const q = encodeURIComponent(`name = 'SENTRA friend links' and mimeType = '${FOLDER}' and 'root' in parents and 'me' in owners and trashed = false`);
  let id = (((await (await gfetch(`${API}/files?q=${q}&fields=files(id)`)).json()).files || [])[0] || {}).id;
  if (!id) id = (await driveJSON(`${API}/files?fields=id`, 'POST', { name: 'SENTRA friend links', mimeType: FOLDER, parents: ['root'] })).id;
  localStorage.setItem('sentra.linksFolder', id);
  return id;
}
// friend requests are checked on their own (they never wait for the shared-documents check),
// each time Shared opens, and every few minutes while SENTRA is open, because Google can be slow to show new shares
let linksAt = 0;
function checkFriends(now) {
  if (!token() || !navigator.onLine) return;
  if (!now && Date.now() - linksAt < 20000) return;
  linksAt = Date.now();
  loadLinks().catch(() => {});
  loadShared().catch(() => {}).then(() => loadLinks().catch(() => {}));
}
setInterval(() => { if (!document.hidden && AES) checkFriends(); }, 120000);
function requestNotice() {
  const r = friendRequests(); if (!r.length) return '';
  const who = r.length === 1 ? esc(r[0].name || r[0].email) : `${r.length} people`;
  return `<button class="reqnote" data-act="openrequests"><span class="av sm">${esc((r[0].name || r[0].email)[0].toUpperCase())}</span><span class="grow"><b>${who} sent you a friend request</b><small>Tap to add back or ignore</small></span>${ico('right')}</button>`;
}
async function loadLinks() {
  if (!token()) return;
  const myEmail = (me().email || '').toLowerCase();
  const out = {}, inc = {};
  const q1 = encodeURIComponent(`'me' in owners and properties has { key='sentraFriend' and value='1' } and trashed = false`);
  const q2 = encodeURIComponent(`sharedWithMe = true and properties has { key='sentraFriend' and value='1' } and trashed = false`);
  const [a, b] = await Promise.all([
    gfetch(`${API}/files?q=${q1}&fields=files(id,properties)&pageSize=200`).then(r => r.json()),
    gfetch(`${API}/files?q=${q2}&fields=files(id,properties,owners(displayName,emailAddress))&pageSize=200`).then(r => r.json()),
  ]);
  (a.files || []).forEach(f => { const to = ((f.properties || {}).sentraTo || '').toLowerCase(); if (to) out[to] = f.id; });
  (b.files || []).forEach(f => { const o = (f.owners || [])[0] || {}; const from = (o.emailAddress || '').toLowerCase(); if (from && from !== myEmail) inc[from] = { id: f.id, name: o.displayName || from }; });
  S.links = { out, inc };
  // people who share documents with me are friends too
  (S.sharedGroups || []).forEach(g => { if (g.email && g.email !== 'unknown' && !people().includes(g.email) && !ignoredLinks().includes('share:' + g.email)) { rememberPerson(g.email); setFriendInfo(g.email, { via: 'share' }); } });
  if (['shared', 'friend', 'home', 'settings'].includes(S.route.name)) render();
}
const linkJobs = {};
function sendFriendLink(email) {
  if (S.links && S.links.out[email]) return Promise.resolve(S.links.out[email]);
  if (!linkJobs[email]) linkJobs[email] = makeFriendLink(email).finally(() => { delete linkJobs[email]; });
  return linkJobs[email];
}
async function makeFriendLink(email) {
  const folder = await linksFolder();
  const myEmail = (me().email || '').toLowerCase();
  const meta = { name: `SENTRA friend link (${email})`, mimeType: 'text/plain', parents: [folder],
    properties: { sentraFriend: '1', sentraFrom: myEmail, sentraTo: email },
    description: 'Lets SENTRA show you as friends. It shares no documents. Deleting it removes the friendship.' };
  const f = await uploadBlob(new Blob([`SENTRA friend link\n${myEmail} → ${email}\nThis file shares no documents.`], { type: 'text/plain' }), meta.name, folder);
  await driveJSON(`${API}/files/${f.id}?fields=id`, 'PATCH', { properties: meta.properties, description: meta.description });
  await driveJSON(`${API}/files/${f.id}/permissions?sendNotificationEmail=false&fields=id`, 'POST', { type: 'user', role: 'reader', emailAddress: email });
  S.links = S.links || { out: {}, inc: {} }; S.links.out[email] = f.id;
  return f.id;
}
async function dropFriendLink(email) {
  const id = S.links && S.links.out[email];
  if (id) { try { await gfetch(`${API}/files/${id}`, { method: 'DELETE' }); } catch {} delete S.links.out[email]; }
  const inc = S.links && S.links.inc[email]; if (inc) ignoreLink(inc.id);
  ignoreLink('share:' + email);
}
const friendRequests = () => {
  const inc = (S.links || {}).inc || {}, ign = ignoredLinks(), mine = people();
  return Object.entries(inc).filter(([e, v]) => !mine.includes(e) && !ign.includes(v.id)).map(([email, v]) => ({ email, ...v }));
};
function friendStatus(email) {
  const out = !!((S.links || {}).out || {})[email], inc = !!((S.links || {}).inc || {})[email];
  if (out && inc) return ['ok', 'Connected ✓'];
  if (out) return ['', 'Request sent'];
  if (inc) return ['ok', 'Added you'];
  if ((friendInfo()[email] || {}).via === 'share') return ['', 'Shares with you'];
  return ['warn', 'Not connected yet'];
}
async function acceptRequest(email) {
  if ((S.accepting = S.accepting || {})[email]) return; S.accepting[email] = true;
  rememberPerson(email); setFriendInfo(email, { added: Date.now(), via: 'request' });
  try { await sendFriendLink(email); toast('You are now friends ✓'); } catch (e) { handleErr(e); }
  delete S.accepting[email]; render();
}
function ignoreRequest(r) { ignoreLink(r.id); toast('Request ignored'); render(); }

function addFriendFlow() {
  const bd = sheet(`<h3>Add a friend</h3>
    <p class="note">Connect first. Nothing is shared until you choose: <b>nothing, some documents, some categories or everything</b>, and you can change it any time.</p>
    <div class="field"><label>Their Gmail address</label><input id="frmail" type="email" inputmode="email" autocomplete="off" autocapitalize="off" placeholder="name@gmail.com"></div>
    <div class="row"><button data-a="close">Cancel</button><button class="primary" data-a="next">Next</button></div>`,
    (a) => {
      if (a !== 'next') return;
      const email = $('#frmail', bd).value.trim().toLowerCase();
      if (!validEmail(email)) return toast('Type a valid email address');
      if (email === (me().email || '').toLowerCase()) return toast('That is your own account');
      rememberPerson(email); setFriendInfo(email, { added: Date.now() });
      sendFriendLink(email).then(render).catch(() => {});
      closeSheet();
      const next = () => inviteStep(email);
      if (isOwnerOfApp() && !allowedList().includes(email)) allowHelper(email, next); else next();
    });
  setTimeout(() => { const i = $('#frmail', bd); i && i.focus(); }, 60);
}
function inviteStep(email) {
  sheet(`<h3>Send ${esc(email)} the app</h3>
    <p class="note">Opens your share menu (WhatsApp, Messages, Mail…) with the SENTRA link and short setup steps.</p>
    ${isOwnerOfApp() ? '' : '<p class="note">Only the person who set up SENTRA can allow new people to sign in, so also ask them to allow this email.</p>'}
    <button class="opt" data-a="send"><span class="oi">${ico('send')}</span>Send invite</button>
    <button class="opt" data-a="skip"><span class="oi">${ico('check')}</span>They already have SENTRA</button>`,
    (a) => {
      if (a === 'send') { sendInvite(email); setFriendInfo(email, { invited: Date.now() }); }
      closeSheet(); setTimeout(() => shareChoice(email), a === 'send' ? 600 : 0);
    });
}
function shareChoice(email) {
  sheet(`<h3>Share something with ${esc(email)}?</h3>
    <button class="opt" data-a="none"><span class="oi">${ico('x')}</span>Nothing for now</button>
    <button class="opt" data-a="docs"><span class="oi">${ico('doc')}</span>Some documents</button>
    <button class="opt" data-a="cats"><span class="oi">${ico('folder')}</span>Some categories</button>
    <button class="opt" data-a="everything"><span class="oi">${ico('checks')}</span>Everything</button>`,
    (a) => { closeSheet(); if (a === 'none') { toast('Friend added ✓'); return openFriend(email); } openFriend(email); shareSheet({ email, pick: a }); });
}
function openFriend(email) {
  if (S.route.name !== 'friend') history.pushState({ r: 1 }, '');
  go({ name: 'friend', email }); loadFriend(email);
}
async function loadFriend(email) {
  S.friendItems = S.friendItems || {};
  S.friendItems[email] = null; render();
  try { S.friendItems[email] = await sharedWith(email); } catch (e) { S.friendItems[email] = []; handleErr(e); }
  if (S.route.name === 'friend' && S.route.email === email) render();
}
async function changeLevel(item, email, level) {
  const r = await gfetch(`${API}/files/${item.id}/permissions?fields=permissions(id,emailAddress,role)`);
  const p = ((await r.json()).permissions || []).find(x => (x.emailAddress || '').toLowerCase() === email);
  if (!p) throw new Error('This is no longer shared with them.');
  const role = LEVELS[level].role;
  if (p.role !== role) await driveJSON(`${API}/files/${item.id}/permissions/${p.id}?fields=id`, 'PATCH', { role });
  if (level === 'view') await setViewOnly(item, true);
  else if (item.level === 'view') await setViewOnly(item, false);
}
function levelMenu(item, email) {
  sheet(`<h3>${esc(item.id === ROOT_ID ? 'Everything in SENTRA' : item.name)}</h3><p class="sub">What ${esc(email)} can do</p>
    ${Object.entries(LEVELS).map(([k, l]) => `<button class="opt lvl ${item.level === k ? 'sel' : ''}" data-a="${k}"><span class="oi">${ico(item.level === k ? 'check' : l.icon)}</span><span class="lt"><b>${l.label}</b><small>${l.note}</small></span></button>`).join('')}
    <button class="opt danger" data-a="stop"><span class="oi">${ico('x')}</span>Stop sharing this</button>`,
    async (a) => {
      closeSheet();
      try {
        if (a === 'stop') { await stopSharing(item, email); toast('Stopped sharing ✓'); }
        else if (a !== item.level) { toast('Changing…'); await changeLevel(item, email, a); toast(`Now: ${LEVELS[a].label} ✓`); }
        loadFriend(email);
      } catch (e) { handleErr(e); }
    });
}
function renderFriend() {
  const email = S.route.email;
  const items = (S.friendItems || {})[email];
  const theirGroup = (S.sharedGroups || []).find(g => g.email === email);
  const info = friendInfo()[email] || {};
  const owner = isOwnerOfApp();
  const nameOf = (it) => it.id === ROOT_ID ? 'Everything in SENTRA' : it.name;
  const iconOf = (it) => it.id === ROOT_ID ? `<span class="cic">${ico('checks')}</span>` : it.mimeType === FOLDER ? catIcon(it.name, it.id).html : `<span class="ic">${fileIcon(it)}</span>`;
  const fs = friendStatus(email);
  const status = owner && !allowedList().includes(email) ? '<span class="acc warn">Not allowed to sign in yet</span>' : `<span class="acc ${fs[0]}">${fs[1]}</span>`;
  const mine = items === null || items === undefined ? '<div class="spinner"></div>'
    : items.length ? `<div class="list">${items.map(it => `<div class="file frow">${iconOf(it)}<div class="meta"><div class="t">${esc(nameOf(it))}</div><div class="s"><button class="acc ${it.level} lvlbtn" data-lvl="${it.id}">${LEVELS[it.level].label} ${ico('down')}</button></div></div><button class="txtbtn danger" data-stopit="${it.id}">Stop</button></div>`).join('')}</div>`
    : `<div class="empty small">You aren't sharing anything with them.</div>`;
  APP_SCREEN = `<div class="screen">
    <div class="topbar"><button class="iconbtn" data-act="back" aria-label="Back">${ico('back')}</button><h2></h2></div>
    <div class="content">
      <div class="fhero"><span class="av">${esc(email[0].toUpperCase())}</span><b>${esc((info.name || email.split('@')[0]))}</b><small style="color:var(--mist)">${esc(email)}</small><div class="em">${status}</div></div>
      ${owner && !allowedList().includes(email) ? `<button class="opt" data-act="allowfriend" style="margin-top:10px;background:var(--card)"><span class="oi">${ico('lock')}</span>Allow them to sign in to SENTRA<span class="v">1 step</span></button>` : ''}
      ${!((S.links || {}).out || {})[email] && token() ? `<button class="opt" data-act="sendrequest" style="margin-top:10px;background:var(--card)"><span class="oi">${ico('users')}</span>Send friend request<span class="v">shows you in their Friends</span></button>` : ''}
      <div class="headrow" style="margin-top:22px"><h3>You share with them</h3></div>
      ${mine}
      <div class="sharebtns">
        <button class="chip" data-sharepick="docs">${ico('doc')}Documents</button>
        <button class="chip" data-sharepick="cats">${ico('folder')}Categories</button>
        <button class="chip" data-sharepick="everything">${ico('checks')}Everything</button></div>
      <div class="headrow" style="margin-top:22px"><h3>They share with you</h3></div>
      ${theirGroup && theirGroup.cats.length ? sharedCards(theirGroup.cats) : '<div class="empty small">Nothing yet. When they share with you, it appears here.</div>'}
      <div class="group" style="margin-top:24px">
        <button class="opt" data-act="reinvite"><span class="oi">${ico('send')}</span>Send the app link again</button>
        ${items && items.length ? `<button class="opt danger" data-act="stopallfriend"><span class="oi">${ico('x')}</span>Stop sharing everything</button>` : ''}
        <button class="opt danger" data-act="removefriend"><span class="oi">${ico('trash')}</span>Remove friend</button></div>
    </div>${bottomNav('shared')}</div>`;
}
async function friendAction(act, el) {
  const email = S.route.email; const items = (S.friendItems || {})[email] || [];
  if (act === 'allowfriend') return allowHelper(email, () => render());
  if (act === 'sendrequest') { if (el.disabled) return; el.disabled = true; el.innerHTML = '<span class="oi">…</span>Sending…'; try { await sendFriendLink(email); toast('Friend request sent ✓'); } catch (e) { handleErr(e); } return render(); }
  if (act === 'reinvite') { sendInvite(email); setFriendInfo(email, { invited: Date.now() }); return; }
  if (act === 'stopallfriend' || act === 'removefriend') {
    const remove = act === 'removefriend';
    if (!await confirmBox(remove ? 'Remove this friend?' : 'Stop sharing everything?', `${email} will lose access to everything you shared with them${remove ? ' and leave your Friends list' : ''}. Copies they already downloaded can't be taken back. What they share with you isn't affected.`, remove ? 'Remove' : 'Stop sharing')) return;
    if (items.length) { const step = progressSheet('Stopping…', items.length); for (const [i, it] of items.entries()) { await stopSharing(it, email).catch(() => {}); step(i + 1); } closeSheet(); }
    if (remove) { await dropFriendLink(email); removeFriend(email); toast('Friend removed'); return go({ name: 'shared', tab: 'people' }); }
    toast('Stopped sharing ✓'); return loadFriend(email);
  }
}

function allowHelper(email, after) {
  const bd = sheet(`<h3>One more step: allow ${esc(email)}</h3>
    <p class="note">SENTRA is in Google's testing mode, so only people on its list can sign in. Add them once (about 30 seconds):</p>
    <ol class="steps"><li><b>Copy their email</b> <button class="dbtn small" data-copy="${esc(email)}">Copy</button></li>
      <li><b>Open the Google page</b>, scroll to <b>Test users</b>, tap <b>+ Add users</b>, paste, then <b>Save</b>.<br><a class="dbtn small" style="display:inline-block;margin-top:8px;text-decoration:none" href="${CFG.allowListUrl}" target="_blank" rel="noopener">Open Google page</a></li>
      <li>Come back and tap <b>Done</b>.</li></ol>
    <div class="row"><button data-a="close">Later</button><button class="primary" data-a="done">Done</button></div>`,
    (a) => { if (a === 'done') { markAllowed(email); closeSheet(); toast('They can now sign in to SENTRA ✓'); render(); if (after) after(); } });
  bd.addEventListener('click', (e) => { const c = e.target.closest('[data-copy]'); if (c) copyText(c.dataset.copy); });
}
/* --- invite a friend to use SENTRA for their own documents (nothing of yours is shared) --- */
function inviteText(email) {
  return `Hi! I use SENTRA to keep important documents organised in my own Google Drive. You can use it too: your documents stay in your own Drive, private to you.

1. Open ${CFG.appUrl} in Safari (iPhone) or Chrome (Android)
2. iPhone: tap Share → Add to Home Screen. Android: tap ⋮ → Install app
3. Open SENTRA, create a PIN and connect your Google account (${email})

Google may say the app isn't verified yet. Tap Continue.`;
}
async function sendInvite(email) {
  const text = inviteText(email);
  if (navigator.share) { try { await navigator.share({ title: 'SENTRA', text }); return; } catch (e) { if (e.name === 'AbortError') return; } }
  copyText(text); toast('Invite copied. Paste it in WhatsApp or a message.', 3500);
}
/* --- Shared screen --------------------------------------------------------------------------- */
function renderShared() {
  const tab = S.route.tab || 'withme';
  let body = '';
  if (tab === 'withme') {
    const groups = S.sharedGroups || [];
    if (!token() && !groups.length) body = '<div class="empty">Connect to Google Drive to see what others shared with you.</div>';
    else if (!groups.length) body = `<div class="empty">Nothing has been shared with you yet.<br><small>When a friend shares documents with you in SENTRA, they appear here, organised by category.</small></div>`;
    else body = groups.map(g => `<div class="headrow fromrow"><span class="av sm">${esc((g.name || '?')[0].toUpperCase())}</span><h3>From ${esc(g.name)}</h3></div>${sharedCards(g.cats)}`).join('<div style="height:18px"></div>');
  } else {
    const list = people(), info = friendInfo(), owner = isOwnerOfApp();
    const reqs = friendRequests();
    body = `${reqs.length ? `<div class="headrow"><h3>Friend requests</h3></div><div class="list" style="margin-bottom:16px">${reqs.map(r => `<div class="file reqrow"><span class="av sm">${esc((r.name || r.email)[0].toUpperCase())}</span><div class="meta"><div class="t">${esc(r.name)}</div><div class="s">${esc(r.email)} added you</div></div>
        <button class="dbtn small" data-accept="${esc(r.email)}">Add back</button><button class="txtbtn" data-ignore="${esc(r.id)}">Ignore</button></div>`).join('')}</div>` : ''}
      <button class="bigbtn wide" data-act="addfriend">${ico('plus')} Add a friend</button>
      ${list.length ? `<div class="list" style="margin-top:14px">${list.map(e => `<div class="file secrow" data-person="${esc(e)}"><span class="av sm">${esc(e[0].toUpperCase())}</span><div class="meta"><div class="t">${esc(e)}</div><div class="s">${owner && !allowedList().includes(e) ? '<span class="acc warn">Not allowed to sign in yet</span>' : `<span class="acc ${friendStatus(e)[0]}">${friendStatus(e)[1]}</span>`}</div></div><span class="chev">${ico('right')}</span></div>`).join('')}</div>`
        : '<div class="empty">No friends yet.<br><small>Add a friend first, then choose what to share — nothing, some documents, some categories or everything.</small></div>'}
      <p class="note">Friends use their own Google account and get their own SENTRA. They only see what you share with them.</p>`;
  }
  APP_SCREEN = `<div class="screen">
    <div class="topbar"><h2>Shared</h2><button class="iconbtn" data-act="sharedrefresh" aria-label="Refresh">${ico('refresh')}</button></div>
    <div class="content">${updateBanner()}${signInBanner()}
      <div class="themeseg tabs"><button class="${tab === 'withme' ? 'on' : ''}" data-stab="withme">${ico('inbox')}Shared with me</button><button class="${tab === 'people' ? 'on' : ''}" data-stab="people">${ico('users')}Friends${friendRequests().length ? `<span class="nbadge">${friendRequests().length}</span>` : ''}</button></div>
      <div style="height:14px"></div>${body}</div>${bottomNav('shared')}</div>`;
}

/* ------------------------------------------------------------------ several documents at once */
function progressSheet(title, total) {
  const bd = sheet(`<h3>${esc(title)}</h3><p class="sub" id="bpc">0 of ${total}</p><div class="progress"><i id="bpp"></i></div><p class="note">Please keep SENTRA open.</p>`);
  bd.dataset.busy = '1';
  return (n) => { const c = $('#bpc', bd), p = $('#bpp', bd); if (c) c.textContent = `${n} of ${total}`; if (p) p.style.width = (n / total * 100) + '%'; };
}
async function bulkAction(kind) {
  const sec = S.route.id;
  const files = [...S.sel].map(findFile).filter(Boolean);
  if (!files.length) return;
  const n = files.length, docs = `${n} document${n > 1 ? 's' : ''}`;
  const finish = async (msg) => { S.sel = null; await saveListing(); closeSheet(); if (msg) toast(msg); render(); };
  if (kind === 'read') {
    const todo = files.filter(f => !isShared(f) && canReadDoc(f));
    if (!todo.length) return toast('These can’t be read (only photos and PDFs can)');
    const already = todo.filter(f => readProps(f).type).length;
    if (already && !await confirmBox(`Read ${todo.length} document${todo.length === 1 ? '' : 's'}?`, `${already} already ${already === 1 ? 'has' : 'have'} details. Reading again replaces ${already === 1 ? 'them' : 'their details'} with what Google reads now.`, 'Read', 'primary')) return;
    S.sel = null; render();
    return readList(todo);
  }
  try {
    if (kind === 'share') return shareSheet({ items: files });
    if (kind === 'send') {
      const step = progressSheet(`Preparing ${docs}…`, n); const blobs = [];
      for (const [i, f] of files.entries()) { const b = await download(f); blobs.push(new File([b], f.name, { type: b.type || f.mimeType || 'application/octet-stream' })); step(i + 1); }
      const bd = sheet(`<h3>Send ${docs}</h3><p class="note">Sends copies of the files. Your Google Drive stays private.</p>
        <div class="row"><button data-a="close">Cancel</button><button class="primary" data-a="go">Send now</button></div>`, async (a) => {
        if (a !== 'go') return;
        closeSheet();
        if (navigator.canShare && navigator.canShare({ files: blobs })) {
          try { await navigator.share({ files: blobs }); S.sel = null; render(); }
          catch (e) { if (e.name !== 'AbortError') toast('Could not share: ' + e.message, 3500); }
        } else { for (const f of blobs) await shareBlob(f, f.name); }
      });
      return;
    }
    if (kind === 'move' || kind === 'copy') {
      const to = await pickSection(`${kind === 'move' ? 'Move' : 'Copy'} ${docs} to…`, sec); if (!to) return;
      const step = progressSheet(`${kind === 'move' ? 'Moving' : 'Copying'} ${docs}…`, n);
      for (const [i, f] of files.entries()) {
        const u = kind === 'move' ? await moveItem(f, to) : await copyItem(f, to);
        if (kind === 'move') removeFile(f._sec, f.id);
        (S.files[to] = S.files[to] || []).push(u); step(i + 1);
      }
      sortFiles(to);
      return finish(`${kind === 'move' ? 'Moved' : 'Copied'} ${docs} to ${sectionName(to)}`);
    }
    if (kind === 'offline') {
      const step = progressSheet(`Saving ${docs} on this phone…`, n);
      for (const [i, f] of files.entries()) { await download(f); step(i + 1); }
      return finish(`${docs} saved on this phone`);
    }
    if (kind === 'delete') {
      if (!await confirmBox(`Delete ${docs}?`, `${n > 1 ? 'They' : 'It'} will go to your Google Drive Bin. You can restore ${n > 1 ? 'them' : 'it'} from there for 30 days.`)) return;
      const step = progressSheet(`Deleting ${docs}…`, n);
      for (const [i, f] of files.entries()) {
        await trashItem(f.id); removeFile(f._sec, f.id); await idbDel('files', f.id).catch(() => {}); S.offlineIds.delete(f.id); step(i + 1);
      }
      return finish(`${docs} moved to Drive Bin`);
    }
  } catch (e) { await saveListing().catch(() => {}); closeSheet(); render(); handleErr(e); }
}
function sortMenu() {
  const cur = localStorage.getItem(LS.sort) || 'modified';
  sheet(`<h3>Sort by</h3>${SORTS.map(([k, l]) => `<button class="opt ${cur === k ? 'sel' : ''}" data-a="${k}"><span class="oi">${ico(cur === k ? 'check' : 'sort')}</span>${l}</button>`).join('')}`,
    (a) => { localStorage.setItem(LS.sort, a); closeSheet(); render(); });
}
function lockAfterMenu() {
  const opts = [[0, 'Immediately'], [60000, 'After 1 minute'], [300000, 'After 5 minutes'], [900000, 'After 15 minutes']];
  sheet(`<h3>Lock when I leave the app</h3>${opts.map(([v, l]) => `<button class="opt ${lockAfterMs() === v ? 'sel' : ''}" data-a="${v}"><span class="oi">${ico(lockAfterMs() === v ? 'check' : 'clock')}</span>${l}</button>`).join('')}`,
    (a) => { localStorage.setItem(LS.lockAfter, a); closeSheet(); render(); });
}
async function saveAllOffline() {
  const files = allFiles().filter(f => !S.offlineIds.has(f.id));
  if (!files.length) return toast('Everything is already saved on this phone');
  const bd = sheet(`<h3>Saving on this phone…</h3><p class="sub" id="offc">0 of ${files.length}</p><div class="progress"><i id="offp"></i></div><p class="note">You can keep using the app.</p>`);
  let n = 0;
  for (const f of files) {
    try { await download(f); } catch (e) { if (e instanceof AuthError) { closeSheet(); return handleErr(e); } }
    n++; const c = $('#offc', bd), p = $('#offp', bd); if (c) c.textContent = `${n} of ${files.length}`; if (p) p.style.width = (n / files.length * 100) + '%';
  }
  closeSheet(); toast('All documents saved on this phone ✓'); render();
}
async function updateApp() {
  if (!UPDATE) { toast('Checking for updates…'); await checkUpdate(); if (!UPDATE) return toast('You have the newest version ✓'); }
  toast('Updating…');
  try {
    const reg = await navigator.serviceWorker?.getRegistration();
    if (reg) { await reg.update(); if (reg.waiting) reg.waiting.postMessage('skipWaiting'); }
    const keys = await caches.keys(); await Promise.all(keys.map(k => caches.delete(k)));
  } catch {}
  sessionStorage.setItem(SS.unlockedAt, Date.now());
  setTimeout(() => location.reload(), 600);
}

/* ------------------------------------------------------------------ update check */
let UPDATE = null; // {version, notes} when a newer version is on GitHub
async function checkUpdate() {
  if (!navigator.onLine) return;
  try {
    const r = await fetch('version.json?t=' + Date.now(), { cache: 'no-store' });
    if (!r.ok) return;
    const j = await r.json();
    const newer = j.version && j.version.split('.').map(Number).reduce((acc, n, i) => acc !== 0 ? acc : n - (VERSION.split('.').map(Number)[i] || 0), 0) > 0;
    const had = !!UPDATE; UPDATE = newer ? j : null;
    if (!!UPDATE !== had && AES) render();
  } catch {}
}
function updateBanner() {
  if (!UPDATE) return '';
  return `<div class="banner update"><span class="grow"><b>New version available</b>${UPDATE.notes ? `<br><small>${esc(UPDATE.notes)}</small>` : ''}</span><button data-act="update">Update</button></div>`;
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) checkUpdate(); });

/* ------------------------------------------------------------------ installing on Android, and leaving in-app browsers */
let installEvt = null;
const isStandalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const isAndroid = /Android/i.test(navigator.userAgent);
const inAppBrowser = () => /FBAN|FBAV|FB_IAB|Instagram|Snapchat|musical_ly|Bytedance|Line\/|WhatsApp|; wv\)/i.test(navigator.userAgent);
function installBar() {
  let bar = document.getElementById('installbar');
  const dismissed = Number(localStorage.getItem('sentra.installHide') || 0) > Date.now();
  let html = '';
  if (!isStandalone() && inAppBrowser()) {
    html = `<span class="ib-ic">${ico('external')}</span><span class="grow"><b>Open SENTRA in ${isAndroid ? 'Chrome' : 'Safari'}</b><small>This app's built-in browser can't install SENTRA. Tap ⋮ or ⋯ and choose “Open in ${isAndroid ? 'Chrome' : 'browser'}”.</small></span>
      <button class="ib-copy" data-ib="copy">Copy link</button>`;
  } else if (!isStandalone() && isAndroid && installEvt && !dismissed) {
    html = `<img src="icons/icon-192.png" alt=""><span class="grow"><b>Install SENTRA</b><small>Add it to your phone like a normal app.</small></span>
      <button class="ib-go" data-ib="install">Install</button><button class="ib-x" data-ib="hide" aria-label="Not now">${ico('x')}</button>`;
  }
  document.body.classList.toggle('has-ib', !!html);
  if (!html) { if (bar) bar.remove(); return; }
  if (!bar) { bar = document.createElement('div'); bar.id = 'installbar'; document.body.appendChild(bar);
    bar.addEventListener('click', async (e) => {
      const b = e.target.closest('[data-ib]'); if (!b) return;
      if (b.dataset.ib === 'copy') copyText(CFG.appUrl);
      if (b.dataset.ib === 'hide') { localStorage.setItem('sentra.installHide', Date.now() + 7 * 864e5); installBar(); }
      if (b.dataset.ib === 'install' && installEvt) { installEvt.prompt(); const r = await installEvt.userChoice.catch(() => ({})); installEvt = null; installBar(); if (r.outcome === 'accepted') toast('SENTRA is being added to your phone ✓'); }
    });
  }
  bar.innerHTML = html;
}
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installEvt = e; installBar(); });
window.addEventListener('appinstalled', () => { installEvt = null; installBar(); });

/* ------------------------------------------------------------------ start */
async function start() {
  const routeSaved = sessionStorage.getItem(SS.route); if (routeSaved) { try { S.route = JSON.parse(routeSaved); } catch {} sessionStorage.removeItem(SS.route); }
  S.offlineIds = new Set(await idbKeys('files').catch(() => []));
  await loadTexts();
  await checkOwner().catch(() => {});
  await countPending();
  await loadListing();
  render();
  const reopen = sessionStorage.getItem(SS.reopen); sessionStorage.removeItem(SS.reopen);
  if (reopen && !gateState()) { const f = findFile(reopen); if (f) openFile(f); }
  checkUpdate();
  if (token()) { await refreshAll(true); flushQueue(); }
  else silentReconnect();
}
async function boot() {
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
  const r = readRedirect();
  if (r && r.error && !/access_denied|interaction_required|login_required|consent_required|account_selection_required/.test(r.error)) setTimeout(() => toast('Google sign-in did not finish (' + r.error + ')'), 400);
  installBar();
  if (await resumeFromSession()) return start();
  renderLock();
}
boot();
