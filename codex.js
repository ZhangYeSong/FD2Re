// 图鉴：人物 / 敌人 / 物品 / 魔法特技。数据由游戏工程 Tools/guide_export/build_codex.py 生成。
// 同时提供 FD2Codex.link* 给关卡攻略页做名字 → 图鉴的跳转。
(function () {
  const BASE = 'content/codex/';
  const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const STATS = [['hp', 'HP'], ['mp', 'MP'], ['ap', '攻击'], ['dp', '防御'], ['ev', '敏捷']];
  const DIFF = [['简单', g => g[1]], ['普通', g => Math.ceil((g[0] + g[1]) / 2)], ['困难', g => g[0]]];

  let db = null;
  async function load() {
    if (db) return db;
    const [units, items, magics] = await Promise.all(['units', 'items', 'magics'].map(n => fetch(`${BASE}${n}.json`).then(r => r.json())));
    db = { units: new Map(), items: new Map(), magics: new Map(), unitByName: new Map(), itemByName: new Map(), magicByName: new Map(),
      players: units.players, enemies: units.enemies, itemList: items, magicList: magics };
    for (const u of [...units.players, ...units.enemies]) {
      db.units.set(u.id, u);
      if (!db.unitByName.has(u.key)) db.unitByName.set(u.key, u);
    }
    for (const u of units.players) {
      const root = db.units.get(u.root);
      u.title = u.id === u.root ? u.key : `${root.key}（${u.career.name}）`;
      u.short = root.key;
    }
    for (const u of units.enemies) { u.title = u.key; u.short = u.key; }
    for (const i of items) { db.items.set(i.id, i); if (!db.itemByName.has(i.name)) db.itemByName.set(i.name, i); }
    for (const m of magics) { db.magics.set(m.id, m); if (!db.magicByName.has(m.name)) db.magicByName.set(m.name, m); }
    return db;
  }

  // 是否为实际可用的我方形态（未接入游戏的转职形态没有入队记录）
  const isUsed = u => !!(u && db.units.get(u.root)?.joins?.length);

  // ---------- 链接 ----------
  const unitHref = id => `?page=unit&id=${id}`;
  const itemHref = id => `?page=items&id=${id}`;
  const magicHref = id => `?page=magics&id=${id}`;

  function unitLink(u, opts = {}) {
    if (!u) return '';
    const icon = opts.icon && u.icon ? `<img class="ic" src="${BASE + u.icon}" alt="">` : '';
    return `<a class="cx-link" href="${unitHref(u.id)}" data-page="unit" data-id="${u.id}">${icon}${esc(opts.text || u.title)}</a>`;
  }
  function itemLink(i, text) {
    if (!i) return esc(text || '');
    return `<a class="cx-link" href="${itemHref(i.id)}" data-page="items" data-id="${i.id}">${i.icon ? `<img class="ic sm" src="${BASE + i.icon}" alt="">` : ''}${esc(text || i.name)}</a>`;
  }
  function magicLink(m, text) {
    if (!m) return esc(text || '');
    return `<a class="cx-link" href="${magicHref(m.id)}" data-page="magics" data-id="${m.id}">${esc(text || m.name)}</a>`;
  }
  // 按名字找；找不到就原样输出
  const linkUnitName = (name, opts) => db && db.unitByName.get(name) ? unitLink(db.unitByName.get(name), { ...opts, text: opts?.text || name }) : esc(name);
  const linkItemName = (name, text) => db && db.itemByName.get(name) ? itemLink(db.itemByName.get(name), text || name) : esc(text || name);

  // 手写攻略正文自动链接：出现的人物/敌人/物品/魔法名第一次出现时变成链接（最长匹配优先）
  let nameRe = null, nameMap = null;
  function buildNameIndex() {
    nameMap = new Map();
    const add = (name, html) => { if (name && name.length >= 2 && !nameMap.has(name)) nameMap.set(name, html); };
    for (const m of db.magicList) add(m.name, t => magicLink(m, t));
    for (const i of db.itemList) if (i.id !== 10000) add(i.name, t => itemLink(i, t));
    for (const u of db.players) if (u.id === u.root && u.joins && u.joins.length) add(u.key, t => unitLink(u, { text: t }));
    for (const u of db.enemies) if (u.appear && u.appear.some(a => a.camp === 'Enemy')) add(u.key, t => unitLink(u, { text: t }));
    const names = [...nameMap.keys()].sort((a, b) => b.length - a.length).map(n => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
    nameRe = new RegExp(names.join('|'), 'g');
  }
  function linkifyText(root) {
    if (!db) return;
    if (!nameRe) buildNameIndex();
    const used = new Set();
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
      acceptNode: n => n.parentElement.closest('a, code, h1, h2, h3, h4') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT,
    });
    const nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);
    for (const node of nodes) {
      const text = node.nodeValue;
      let out = '', last = 0, changed = false;
      text.replace(nameRe, (m, idx) => {
        if (used.has(m)) return m;
        used.add(m);
        out += esc(text.slice(last, idx)) + nameMap.get(m)(m);
        last = idx + m.length;
        changed = true;
        return m;
      });
      if (!changed) continue;
      out += esc(text.slice(last));
      const span = document.createElement('span');
      span.innerHTML = out;
      node.replaceWith(...span.childNodes);
    }
  }

  // ---------- 公共片段 ----------
  const statAt = (u, k, lv, pick) => u.base[k] + pick(u.grow[k]) * (lv - 1);

  function magicRows(list, withLv) {
    return list.map(x => {
      const m = db.magics.get(x.id);
      if (!m) return '';
      const cost = m.passive ? '被动' : `MP ${m.mp}`;
      const range = m.passive ? '—' : `${m.spell} / ${m.area}`;
      return `<tr>${withLv ? `<td class="${x.where ? 'nowrap' : 'num'}">${x.where ? esc(x.where) : x.lv === 0 ? '初始' : 'Lv ' + x.lv}</td>` : ''}<td class="nowrap">${magicLink(m)}</td><td>${esc(m.type)}</td><td class="nowrap">${cost}</td><td class="nowrap">${range}</td><td class="wrap">${esc(m.desc)}${m.uses ? `<span class="tag">每场限 ${m.uses} 次</span>` : ''}</td></tr>`;
    }).join('');
  }
  const MAGIC_HEAD = withLv => `<tr>${withLv ? '<th>习得</th>' : ''}<th>名称</th><th>系统</th><th>消耗</th><th>射程/范围</th><th>说明</th></tr>`;

  function careerChips(c) {
    if (!c) return '';
    return `<div class="chips">
      <span class="chip">职业：${esc(c.name)}</span>
      <span class="chip">最高等级 ${c.maxLv}</span>
      ${c.weapons.length ? `<span class="chip">武器：${c.weapons.join('、')}</span>` : ''}
      ${c.armors.length ? `<span class="chip">防具：${c.armors.join('、')}</span>` : ''}
      <span class="chip">暴击 ${c.crit}%</span>
      ${c.magicRes ? `<span class="chip">魔抗 ${c.magicRes}%</span>` : ''}
    </div>`;
  }

  function growTable(u) {
    return `<div class="tbl-wrap"><table class="lv-table compact">
      <tr><th></th>${STATS.map(s => `<th>${s[1]}</th>`).join('')}<th>移动</th></tr>
      ${u.id === u.root || u.id >= 1000 ? `<tr><td>Lv1 初始</td>${STATS.map(s => `<td class="num">${u.base[s[0]]}</td>`).join('')}<td class="num">${u.mv}</td></tr>` : ''}
      <tr><td>每级成长</td>${STATS.map(s => `<td class="num">${u.grow[s[0]][0] === u.grow[s[0]][1] ? u.grow[s[0]][0] : u.grow[s[0]][0] + '~' + u.grow[s[0]][1]}</td>`).join('')}<td class="num">—</td></tr>
    </table></div>`;
  }

  // 等级估算器：本体按 Lv1 初始 + 成长 × (Lv-1)
  function calculator(u) {
    const max = u.career ? u.career.maxLv : 40;
    return `<div class="calc" data-uid="${u.id}">
      <label>等级 <input type="number" min="1" max="${max}" value="${Math.min(20, max)}" class="calc-lv"></label>
      <span class="seg">${DIFF.map((d, i) => `<button data-d="${i}" class="${i === 1 ? 'on' : ''}">${d[0]}</button>`).join('')}</span>
      <div class="calc-out"></div>
      <p class="muted small">按难度对应的固定成长计算（简单=最大成长，普通=平均，困难=最低），不含装备、药水和转职加成。</p>
    </div>`;
  }
  function bindCalc(root) {
    root.querySelectorAll('.calc').forEach(c => {
      const u = db.units.get(+c.dataset.uid);
      let d = 1;
      const out = c.querySelector('.calc-out'), inp = c.querySelector('.calc-lv');
      const draw = () => {
        const lv = Math.max(1, Math.min(+inp.value || 1, +inp.max));
        out.innerHTML = STATS.map(s => `<span><b>${s[1]}</b> ${statAt(u, s[0], lv, DIFF[d][1])}</span>`).join('');
      };
      inp.addEventListener('input', draw);
      c.querySelectorAll('.seg button').forEach(b => b.addEventListener('click', () => {
        d = +b.dataset.d;
        c.querySelectorAll('.seg button').forEach(x => x.classList.toggle('on', x === b));
        draw();
      }));
      draw();
    });
  }

  // ---------- 人物 ----------
  function formsOf(root) {
    // 本体 → 各转职形态（广度优先）
    const out = [root], seen = new Set([root.id]);
    for (let i = 0; i < out.length; i++) {
      for (const p of out[i].promotions) {
        const t = db.units.get(p.to);
        if (t && !seen.has(t.id)) { seen.add(t.id); out.push(t); }
      }
    }
    return out;
  }

  // 转职路线文字：单线用 →，分叉写成（A / B 二选一），可嵌套
  function routeOf(f, fmt, seen = new Set()) {
    seen.add(f.id);
    const next = f.promotions.map(p => db.units.get(p.to)).filter(t => t && !seen.has(t.id));
    if (!next.length) return fmt(f);
    const subs = next.map(t => routeOf(t, fmt, seen));
    return `${fmt(f)} → ${subs.length === 1 ? subs[0] : `（${subs.join(' / ')} 二选一）`}`;
  }

  async function renderUnits(el, tab) {
    await load();
    tab = ['players', 'enemies', 'npcs'].includes(tab) ? tab : 'players';
    const roots = db.players.filter(u => u.id === u.root && u.joins && u.joins.length); // 未使用的转职形态（无入队记录）不列出
    const firstJoin = u => (u.joins && u.joins[0]) ? u.joins[0] : null;
    roots.sort((a, b) => ((firstJoin(a) || { order: 999 }).order - (firstJoin(b) || { order: 999 }).order) || a.id - b.id);
    const enemies = db.enemies.filter(u => u.appear && u.appear.some(a => a.camp === 'Enemy'));
    const npcs = db.enemies.filter(u => u.appear && !u.appear.some(a => a.camp === 'Enemy'));

    const playerGrid = `<p class="muted">我方全部 ${roots.length} 名角色，按加入顺序排列。点开可查看成长、技能及学习方式、转职路线和等级属性估算。</p>
      <div class="cx-grid">${roots.map(u => {
        const j = firstJoin(u);
        const route = u.promotions.length ? routeOf(u, f => esc(f.career.name)) : esc(u.career.name);
        return `<a class="cx-card" href="${unitHref(u.id)}">
          ${u.avatar ? `<img class="av" src="${BASE + u.avatar}" alt="">` : `<img class="av px" src="${BASE + u.icon}" alt="">`}
          <div><div class="nm">${esc(u.key)}</div>
          <div class="muted small">${esc(u.race)} · ${route}</div>
          <div class="muted small">${j ? esc(j.where) : ''}</div></div></a>`;
      }).join('')}</div>`;
    const row = u => {
      const lvs = u.appear.map(a => a.lv);
      const chs = [...new Set(u.appear.map(a => a.where))];
      return `<tr><td class="u-name">${unitLink(u, { icon: true })}</td><td>${esc(u.career?.name || '')}</td><td>${esc(u.race)}</td>
        <td class="num">${u.mv}${u.fly ? ' ✈' : ''}</td><td class="num">${Math.min(...lvs)}${Math.max(...lvs) !== Math.min(...lvs) ? '~' + Math.max(...lvs) : ''}</td>
        <td class="wrap">${chs.slice(0, 4).map(esc).join('、')}${chs.length > 4 ? ` 等 ${chs.length} 关` : ''}</td></tr>`;
    };
    const head = '<tr><th>单位</th><th>职业</th><th>种族</th><th>移动</th><th>出场等级</th><th>出场关卡</th></tr>';
    const enemyTable = list => `<p class="muted">点开查看成长、技能与每一关的出场等级/属性。剧情中途刷出的少量单位可能未统计。</p>
      <div class="tbl-wrap"><table class="lv-table">${head}${list.map(row).join('')}</table></div>`;

    const tabs = [['players', `我方角色（${roots.length}）`], ['enemies', `敌方单位（${enemies.length}）`], ['npcs', `友军 / NPC（${npcs.length}）`]];
    el.innerHTML = `<div class="level-page"><h1>人物图鉴</h1>
      <div class="tabs">${tabs.map(([k, t]) => `<button data-tab="${k}" class="${k === tab ? 'on' : ''}">${t}</button>`).join('')}</div>
      <div class="tab-body" data-tab="players"${tab !== 'players' ? ' hidden' : ''}>${playerGrid}</div>
      <div class="tab-body" data-tab="enemies"${tab !== 'enemies' ? ' hidden' : ''}>${enemyTable(enemies)}</div>
      <div class="tab-body" data-tab="npcs"${tab !== 'npcs' ? ' hidden' : ''}>${enemyTable(npcs)}</div></div>`;
    el.querySelectorAll('.tabs button').forEach(b => b.addEventListener('click', () => {
      el.querySelectorAll('.tabs button').forEach(x => x.classList.toggle('on', x === b));
      el.querySelectorAll('.tab-body').forEach(x => x.hidden = x.dataset.tab !== b.dataset.tab);
      // 切换分页记在当前历史记录里，返回时停在同一分页
      history.replaceState(history.state, '', `?page=units${b.dataset.tab === 'players' ? '' : '&tab=' + b.dataset.tab}`);
    }));
  }

  // 我方技能一览：合并本体/各转职形态/剧情/专属武器，标注学习方式
  function skillTable(root, forms) {
    const rows = new Map(); // magicId -> {id, ways:[]}
    // key = [来源顺序, 形态序号, 等级]，用于排序
    const add = (id, way, key) => {
      if (!db.magics.get(id)) return;
      if (!rows.has(id)) rows.set(id, { id, ways: [], key });
      const r = rows.get(id);
      if (!r.ways.includes(way)) r.ways.push(way);
    };
    const parentOf = f => forms.find(x => x.promotions.some(p => p.to === f.id));
    forms.forEach((f, idx) => {
      const learnedBefore = new Set();
      for (let p = parentOf(f); p; p = parentOf(p)) p.magics.forEach(m => learnedBefore.add(m.id));
      for (const m of f.magics) {
        if (idx === 0) add(m.id, m.lv === 0 ? '初始自带' : `Lv ${m.lv} 升级习得`, [0, 0, m.lv]);
        else if (learnedBefore.has(m.id)) continue; // 转职前已会，转职后保留
        else add(m.id, m.lv === 0 ? `转职「${f.career.name}」时习得` : `转职「${f.career.name}」后 Lv ${m.lv} 习得`, [1, idx, m.lv]);
      }
    });
    (root.storyMagics || []).forEach(m => add(m.id, m.where.startsWith('支线') ? m.where : `剧情：${m.where}`, [2, 0, 0]));
    db.itemList.filter(i => i.limit === root.id && i.magic).forEach(i => add(i.magic, `装备专属武器「${i.name}」时可用`, [3, 0, 0]));
    if (!rows.size) return '';
    const cmp = (a, b) => a.key[0] - b.key[0] || a.key[1] - b.key[1] || a.key[2] - b.key[2];
    const list = [...rows.values()].sort(cmp);
    return `<h2>技能一览</h2><div class="tbl-wrap"><table class="lv-table">
      <tr><th>名称</th><th>学习方式</th><th>系统</th><th>消耗</th><th>射程/范围</th><th>说明</th></tr>
      ${list.map(r => {
        const m = db.magics.get(r.id);
        return `<tr><td class="nowrap">${magicLink(m)}</td><td class="ways">${r.ways.map(w => `<span>${esc(w)}</span>`).join('')}</td>
          <td class="nowrap">${esc(m.type)}</td><td class="nowrap">${m.passive ? '被动' : 'MP ' + m.mp}</td>
          <td class="nowrap">${m.passive ? '—' : `${m.spell} / ${m.area}`}</td>
          <td class="wrap">${esc(m.desc)}${m.uses ? `<span class="tag">每场限 ${m.uses} 次</span>` : ''}</td></tr>`;
      }).join('')}</table></div>`;
  }

  function promoBlock(u) {
    if (!u.promotions.length) return '';
    return `<h3>转职</h3><div class="tbl-wrap"><table class="lv-table">
      <tr><th>转职为</th><th>等级要求</th><th>所需道具</th><th>HP</th><th>MP</th><th>攻击</th><th>防御</th><th>敏捷</th><th>移动</th></tr>
      ${u.promotions.map(p => {
        const t = db.units.get(p.to);
        return `<tr><td>${t ? `<a href="#form-${t.id}" class="cx-link">${esc(t.career.name)}</a>` : '?'}</td><td class="num">Lv ${p.lv}</td>
        <td>${p.item ? itemLink(db.items.get(p.item)) : '—'}</td>
        ${['hp', 'mp', 'ap', 'dp', 'ev', 'mv'].map(k => `<td class="num">${p.inc[k] ? '+' + p.inc[k] : '—'}</td>`).join('')}</tr>`;
      }).join('')}</table></div>
      <p class="muted small">转职后等级回到 1，属性在原有基础上增加上表数值；新职业中「初始」习得的技能转职时直接学会。</p>`;
  }

  // 个别角色转职的补充说明（数据里体现不出来的获取途径等）
  const PROMO_NOTES = {
    0: () => {
      const it = n => itemLink(db.itemByName.get(n)), mg = n => magicLink(db.magicByName.get(n));
      return `<div class="note"><b>英雄王（二次转职）：</b>先用${it('勇者徽章')}从剑士转职为英雄，英雄 Lv20 时再用${it('英雄之证')}转职为英雄王。英雄之证来自<a href="?page=level&ch=5">第五章</a>战前支线「讨伐兽人强盗」：支线结束后把宝箱里的钻石归还给村民获得。英雄王等级上限为 1，转职后不再升级；转职时 HP+500、MP+100、攻击+50、防御+50，并习得被动技能${mg('英雄光环')}（全体友军防御+50）。</div>`;
    },
  };

  async function renderUnit(el, id) {
    await load();
    const u0 = db.units.get(id);
    if (!u0) throw new Error('no unit');
    if (u0.id >= 1000) return renderEnemy(el, u0);
    const root = db.units.get(u0.root);
    const forms = formsOf(root);
    const joins = (root.joins || []).map(j => `${esc(j.where)}（${esc(j.how)}，Lv${j.lv}）`).join('；');
    const exclusive = db.itemList.filter(i => i.limit === root.id);
    let html = `<div class="level-page unit-page">
      <div class="u-head">
        ${root.avatar ? `<img class="av-lg" src="${BASE + root.avatar}" alt="">` : ''}
        <div>
          <h1>${esc(root.key)}</h1>
          <div class="chips"><span class="chip">${esc(root.race)}</span><span class="chip">${esc(root.career.name)}</span>
          ${root.fly ? '<span class="chip">飞行</span>' : ''}<span class="chip">移动 ${root.mv}</span></div>
          ${joins ? `<p><b>加入：</b>${joins}</p>` : ''}
          ${forms.length > 1 ? `<p><b>转职路线：</b>${routeOf(root, f => `<a href="#form-${f.id}" class="cx-link">${esc(f.career.name)}</a>`)}</p>` : ''}
          ${PROMO_NOTES[root.id] ? PROMO_NOTES[root.id]() : ''}
          ${exclusive.length ? `<p><b>专属装备：</b>${exclusive.map(i => itemLink(i)).join('、')}</p>` : ''}
        </div>
      </div>`;
    html += skillTable(root, forms);
    forms.forEach((f, idx) => {
      html += `<section class="form" id="form-${f.id}">
        <h2>${idx === 0 ? '初始职业' : '转职'} · ${esc(f.career.name)}</h2>
        ${careerChips(f.career)}
        <h3>属性与成长</h3>${growTable(f)}
        ${f.career.maxLv === 1 ? `<div class="note">${esc(f.career.name)}等级上限为 1，转职后不会再升级，上表中的成长数值实际不会生效。</div>` : ''}
        ${idx === 0 ? calculator(f) : ''}
        ${promoBlock(f)}
      </section>`;
    });
    if (root.ending) html += `<h2>结局</h2><p class="ending">${esc(root.ending)}</p>`;
    el.innerHTML = html + `<p class="lv-nav"><a href="?page=units">← 人物图鉴</a></p></div>`;
    bindCalc(el);
    if (u0.id !== root.id) setTimeout(() => document.getElementById('form-' + u0.id)?.scrollIntoView(), 0);
  }

  // ---------- 敌人 ----------
  function renderEnemy(el, u) {
    const appear = u.appear || [];
    let html = `<div class="level-page unit-page">
      <div class="u-head">${u.avatar ? `<img class="av-lg" src="${BASE + u.avatar}" alt="">` : ''}
      <div><h1>${u.icon ? `<img class="ic lg" src="${BASE + u.icon}" alt="">` : ''}${esc(u.key)}</h1>
      <div class="chips"><span class="chip">${esc(u.race)}</span>${u.career ? `<span class="chip">${esc(u.career.name)}</span>` : ''}
      <span class="chip">移动 ${u.mv}</span>${u.fly ? '<span class="chip">飞行</span>' : ''}${u.career?.ai ? `<span class="chip">AI：${esc(u.career.ai)}</span>` : ''}</div></div></div>
      ${careerChips(u.career)}
      <h3>属性与成长</h3>${growTable(u)}
      <p class="muted small">敌人按最低成长计算：Lv N 的属性 = 初始 + 最低成长 × (N-1)，不受难度影响。</p>`;
    if (u.magics.length) html += `<h3>魔法 / 特技</h3><div class="tbl-wrap"><table class="lv-table">${MAGIC_HEAD(true)}${magicRows(u.magics, true)}</table></div>`;
    if (appear.length) {
      html += `<h3>出场</h3><div class="tbl-wrap"><table class="lv-table"><tr><th>关卡</th><th>方式</th><th>Lv</th><th>数量</th><th>HP</th><th>MP</th><th>攻击</th><th>防御</th><th>敏捷</th></tr>
        ${appear.map(a => `<tr><td>${esc(a.where)}</td><td>${a.camp !== 'Enemy' ? '友军' : a.reinf ? '增援' : '初始'}</td><td class="num">${a.lv}</td><td class="num">${a.count}</td>
        ${STATS.map(s => `<td class="num">${statAt(u, s[0], a.lv, g => g[0])}</td>`).join('')}</tr>`).join('')}</table></div>
        <p class="muted small">此处攻击/防御不含装备，含装备的实际数值见对应关卡攻略。</p>`;
    }
    el.innerHTML = html + `<p class="lv-nav"><a href="?page=units&tab=enemies">← 人物图鉴 · 敌方单位</a></p></div>`;
  }

  // ---------- 物品 ----------
  async function renderItems(el, focusId) {
    await load();
    const cats = ['武器', '防具', '道具', '其他'];
    let html = `<div class="level-page"><h1>物品图鉴</h1>
      <div class="cx-filter"><input type="search" placeholder="搜索物品名…" id="cx-search"></div>
      <div class="cx-toc">${cats.map(c => `<a href="#cat-${c}" class="chip">${c}</a>`).join('')}</div>`;
    for (const c of cats) {
      const list = db.itemList.filter(i => i.cat === c && i.id !== 10000);
      if (!list.length) continue;
      html += `<h2 id="cat-${c}">${c}</h2>`;
      const subs = [...new Set(list.map(i => i.sub))];
      for (const s of subs) {
        const rows = list.filter(i => i.sub === s);
        html += `${subs.length > 1 || s !== c ? `<h3>${esc(s)}</h3>` : ''}<div class="tbl-wrap"><table class="lv-table items">
          <tr><th>名称</th><th>效果</th><th>价格</th><th>备注</th></tr>${rows.map(itemRow).join('')}</table></div>`;
      }
    }
    el.innerHTML = html + '</div>';
    const search = el.querySelector('#cx-search');
    search.addEventListener('input', () => {
      const q = FD2Lang.toSimp(search.value.trim());  // 繁体输入转简体再匹配
      el.querySelectorAll('tr[data-name]').forEach(r => r.style.display = !q || r.dataset.name.includes(q) ? '' : 'none');
    });
    focusRow(el, focusId);
  }

  function itemRow(i) {
    const notes = [];
    if (i.limit != null && db.units.get(i.limit)) notes.push(`${unitLink(db.units.get(i.limit), { text: db.units.get(i.limit).short })}专用`);
    if (i.magic && db.magics.get(i.magic)) notes.push(`附带魔法 ${magicLink(db.magics.get(i.magic))}`);
    const promo = i.notes.filter(n => n.promote != null);
    if (promo.length) notes.push('转职用：' + promo.map(n => {
      const from = db.units.get(n.promote), to = db.units.get(n.to);
      return `${unitLink(from, { text: from.short })} → ${esc(to.career.name)}`;
    }).join('、'));
    if (i.noSell) notes.push('不可出售');
    if (i.desc) notes.push(`<span class="muted">${esc(i.desc)}</span>`);
    return `<tr id="item-${i.id}" data-name="${esc(i.name)}"><td class="u-name nowrap">${i.icon ? `<img class="ic" src="${BASE + i.icon}" alt="">` : ''}<span>${esc(i.name)}</span></td>
      <td class="stats">${i.stats.map(x => `<span>${esc(x)}</span>`).join('') || '—'}</td><td class="num">${i.price ? i.price : '—'}</td><td class="wrap">${notes.join('<br>') || ''}</td></tr>`;
  }

  // ---------- 魔法 ----------
  async function renderMagics(el, focusId) {
    await load();
    const types = [...new Set(db.magicList.map(m => m.type))];
    let html = `<div class="level-page"><h1>魔法 / 特技</h1>
      <div class="cx-toc">${types.map(t => `<a href="#mt-${t}" class="chip">${esc(t)}</a>`).join('')}</div>`;
    for (const t of types) {
      const list = db.magicList.filter(m => m.type === t);
      html += `<h2 id="mt-${t}">${esc(t)}</h2><div class="tbl-wrap"><table class="lv-table">
        <tr><th>名称</th><th>消耗</th><th>射程/范围</th><th>命中</th><th>说明</th><th>习得</th></tr>
        ${list.map(m => {
          const learners = m.learners.filter(l => l.unit < 1000 && isUsed(db.units.get(l.unit))).map(l => {
            const u = db.units.get(l.unit);
            return `${unitLink(u, { text: u.title })}${l.lv === -1 ? `（${esc(l.where)}）` : l.lv ? ' Lv' + l.lv : '（初始）'}`;
          });
          const weapons = m.weapons.map(w => itemLink(db.items.get(w)));
          const enemyCount = m.learners.filter(l => l.unit >= 1000).length;
          const src = [...learners, ...weapons.map(w => w + '附带')];
          if (enemyCount) src.push(`<span class="muted">敌方 ${enemyCount} 种单位</span>`);
          return `<tr id="magic-${m.id}"><td class="nowrap"><b>${esc(m.name)}</b></td><td class="nowrap">${m.passive ? '被动' : 'MP ' + m.mp}</td>
          <td class="nowrap">${m.passive ? '—' : `${m.spell} / ${m.area}`}</td><td class="num">${m.passive || !m.hit ? '—' : m.hit + '%'}</td>
          <td class="wrap">${esc(m.desc)}${m.uses ? `<span class="tag">每场限 ${m.uses} 次</span>` : ''}</td><td class="wrap">${src.join('<br>') || '—'}</td></tr>`;
        }).join('')}</table></div>`;
    }
    el.innerHTML = html + '</div>';
    focusRow(el, focusId, 'magic-');
  }

  function focusRow(el, id, prefix = 'item-') {
    if (!id) return;
    const row = el.querySelector('#' + prefix + id);
    if (!row) return;
    row.classList.add('hl');
    setTimeout(() => row.scrollIntoView({ block: 'center' }), 0);
  }

  // ---------- 秘籍页：人物 / 物品 / 魔法 ID 查询表 ----------
  async function renderCheatIds(el) {
    await load();
    const cell = (id, html, name) => `<div class="id-cell" data-name="${esc(name)}"><code>${id}</code>${html}</div>`;
    const sec = (title, cells) => `<section class="id-sec"><h3>${title}</h3><div class="id-grid">${cells.join('')}</div></section>`;
    const firstOrder = u => (u.joins && u.joins[0]) ? u.joins[0].order : 999;
    const roots = db.players.filter(u => u.id === u.root && u.joins && u.joins.length)
      .sort((a, b) => firstOrder(a) - firstOrder(b) || a.id - b.id);
    let html = `<h2 id="ids">ID 查询</h2>
      <div class="cx-filter"><input type="search" placeholder="搜索名称或 ID…" id="id-search"></div>
      ${sec('人物 ID', roots.map(u => cell(u.id, unitLink(u, { text: u.key }), u.key)))}`;
    for (const c of ['武器', '防具', '道具', '其他']) {
      const list = db.itemList.filter(i => i.cat === c && i.id !== 10000);
      if (list.length) html += sec(`物品 ID · ${c}`, list.map(i => cell(i.id, itemLink(i), i.name)));
    }
    const types = [...new Set(db.magicList.map(m => m.type))];
    for (const t of types)
      html += sec(`魔法 ID · ${esc(t)}`, db.magicList.filter(m => m.type === t).map(m => cell(m.id, magicLink(m), m.name)));
    el.insertAdjacentHTML('beforeend', html);
    // 按名称（繁体输入先转简体）或 ID 精确匹配过滤
    const search = el.querySelector('#id-search');
    search.addEventListener('input', () => {
      const q = FD2Lang.toSimp(search.value.trim());
      el.querySelectorAll('.id-cell').forEach(c =>
        c.style.display = !q || c.dataset.name.includes(q) || c.querySelector('code').textContent === q ? '' : 'none');
      // 没有匹配项的分类整段隐藏
      el.querySelectorAll('.id-sec').forEach(s =>
        s.style.display = [...s.querySelectorAll('.id-cell')].some(c => c.style.display !== 'none') ? '' : 'none');
    });
  }

  window.FD2Codex = { load, renderUnits, renderUnit, renderItems, renderMagics, renderCheatIds,
    unitLink, itemLink, magicLink, linkUnitName, linkItemName, linkifyText, get db() { return db; } };
})();
