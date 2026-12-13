// 简繁切换：内容全部以简体编写，切到繁体时用 opencc-js（简体→台湾正体，与游戏内 ChineseConverter 同一套 OpenCC 词典）
// 实时转换页面文字。动态渲染的内容由 MutationObserver 跟进转换；切回简体直接刷新页面。
(function () {
  const KEY = 'fd2lang';
  const OPENCC_URL = 'https://cdn.jsdelivr.net/npm/opencc-js@1.0.5/dist/umd/full.js';
  // 游戏专名覆盖词典，同步自游戏工程 Assets/Resources/OpenCC/GameTerms.txt（命中后不再经过 OpenCC）
  const GAME_TERMS = [
    ['岩', '岩'], ['秘', '秘'], ['台', '台'], ['台风', '颱風'], ['回复', '回復'],
    ['简体中文', '简体中文'],
  ];
  // 需要转换的属性（提示框、占位符等）
  const ATTRS = ['title', 'placeholder', 'aria-label', 'data-tip', 'alt'];
  const SKIP = new Set(['SCRIPT', 'STYLE', 'TEXTAREA', 'INPUT']);

  const isTW = () => localStorage.getItem(KEY) === 'tw';
  let s2t = null, t2s = null;

  // 专名优先：先按专名切段，其余部分交给 OpenCC
  const termRe = new RegExp(GAME_TERMS.map(t => t[0]).sort((a, b) => b.length - a.length).join('|'), 'g');
  const termMap = Object.fromEntries(GAME_TERMS);
  function convert(text) {
    if (!s2t || !/[一-鿿]/.test(text)) return text;
    let out = '', last = 0;
    text.replace(termRe, (m, idx) => {
      out += s2t(text.slice(last, idx)) + termMap[m];
      last = idx + m.length;
      return m;
    });
    return out + s2t(text.slice(last));
  }

  function convertNode(root) {
    if (root.nodeType === Node.TEXT_NODE) {
      if (root.parentNode && SKIP.has(root.parentNode.nodeName)) return;
      const v = convert(root.nodeValue);
      if (v !== root.nodeValue) root.nodeValue = v;
      return;
    }
    if (root.nodeType !== Node.ELEMENT_NODE || SKIP.has(root.nodeName) && root.nodeName !== 'INPUT') return;
    const els = [root, ...root.querySelectorAll('*')];
    for (const el of els) {
      for (const a of ATTRS) {
        const v = el.getAttribute(a);
        if (v) { const c = convert(v); if (c !== v) el.setAttribute(a, c); }
      }
    }
    if (SKIP.has(root.nodeName)) return;
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);
    nodes.forEach(convertNode);
  }

  function loadOpenCC() {
    return new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = OPENCC_URL;
      s.onload = resolve;
      s.onerror = reject;
      document.head.appendChild(s);
    });
  }

  async function enableTW() {
    await loadOpenCC();
    s2t = OpenCC.Converter({ from: 'cn', to: 'tw' });
    t2s = OpenCC.Converter({ from: 'tw', to: 'cn' });
    document.documentElement.lang = 'zh-TW';
    document.title = convert(document.title);
    convertNode(document.body);
    new MutationObserver(muts => {
      for (const m of muts) {
        if (m.type === 'childList') m.addedNodes.forEach(convertNode);
        else if (m.type === 'characterData') convertNode(m.target);
        else if (m.type === 'attributes') {
          const v = m.target.getAttribute(m.attributeName);
          if (v) { const c = convert(v); if (c !== v) m.target.setAttribute(m.attributeName, c); }
        }
      }
    }).observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTRS });
  }

  function setLang(tw) {
    localStorage.setItem(KEY, tw ? 'tw' : 'cn');
    location.reload();
  }

  // 繁体输入的搜索词转回简体，用于匹配简体数据
  const toSimp = q => (t2s ? t2s(q) : q);

  function initButton() {
    const btn = document.getElementById('lang-toggle');
    if (!btn) return;
    btn.innerHTML = `<span class="${isTW() ? '' : 'on'}">简</span><span class="${isTW() ? 'on' : ''}">繁</span>`;
    btn.title = isTW() ? '切換為简体' : '切换为繁體';
    btn.addEventListener('click', () => setLang(!isTW()));
  }

  window.FD2Lang = { isTW, toSimp };
  document.addEventListener('DOMContentLoaded', () => {
    initButton();
    if (isTW()) enableTW().catch(() => console.warn('OpenCC 加载失败，保持简体显示'));
  });
})();
