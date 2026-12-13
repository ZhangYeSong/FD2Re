// 关卡攻略页渲染：数据来自 content/levels/chXX.json（由游戏工程 Tools/guide_export/build_guide.py 生成），
// 手写要点来自 content/levels/chXX.md
(function () {
  const BASE = 'content/levels/';
  const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const pad = n => String(n).padStart(2, '0');

  function trigger(u) {
    if (u.flag) return u.flagText || `条件触发（${u.flag}）`;
    return `第 ${u.turn} 回合 · ${u.turnState}开始`;
  }

  function campClass(u) {
    return u.camp === 'Enemy' ? 'enemy' : 'ally';
  }

  // 按 名字+等级+装备 合并同类单位
  function groupUnits(list) {
    const map = new Map();
    for (const u of list) {
      const key = [u.name, u.lv, u.weapon, u.armor, u.camp].join('|');
      if (!map.has(key)) map.set(key, { ...u, count: 0, dropList: [], ids: [] });
      const g = map.get(key);
      g.count++;
      g.ids.push(u._id);
      g.dropList.push(...u.drops);
    }
    return [...map.values()];
  }

  function dropText(list) {
    if (!list.length) return '—';
    const c = {};
    list.forEach(d => c[d] = (c[d] || 0) + 1);
    return Object.entries(c).map(([k, v]) => {
      const [name, qty] = k.split('×');
      const t = FD2Codex.linkItemName(name) + (qty ? '×' + qty : '');
      return v > 1 ? `${t}（${v}人）` : t;
    }).join('、');
  }

  function unitRows(groups) {
    return groups.map(g => `
      <tr data-ids="${g.ids.join(',')}" class="${campClass(g)}">
        <td class="u-name">${g.icon ? `<img src="${BASE + g.icon}" alt="">` : ''}<span>${FD2Codex.linkUnitName(g.name)}</span></td>
        <td>${esc(g.career || '')}</td>
        <td class="num">${g.lv}</td>
        <td class="num">${g.count}</td>
        <td class="num">${g.hp}</td>
        <td class="num">${g.mp || '—'}</td>
        <td class="num">${g.at}</td>
        <td class="num">${g.df}</td>
        <td class="num">${g.hit}</td>
        <td class="num">${g.ev}</td>
        <td class="num">${g.mv}</td>
        <td>${g.weapon ? FD2Codex.linkItemName(g.weapon) : '—'}</td>
        <td>${g.armor ? FD2Codex.linkItemName(g.armor) : '—'}</td>
        <td>${dropText(g.dropList)}</td>
      </tr>`).join('');
  }

  const UNIT_HEAD = `<tr><th>单位</th><th>职业</th><th>Lv</th><th>数量</th><th>HP</th><th>MP</th><th>攻击</th><th>防御</th><th>命中</th><th>回避</th><th>移动</th><th>武器</th><th>防具</th><th>携带（击杀掉落）</th></tr>`;

  function unitTable(list) {
    return `<div class="tbl-wrap"><table class="lv-table">${UNIT_HEAD}${unitRows(groupUnits(list))}</table></div>`;
  }

  function tip(u) {
    const lines = [`<b>${esc(u.name)}</b> Lv${u.lv}`, `HP ${u.hp} 攻 ${u.at} 防 ${u.df} 移 ${u.mv}`];
    if (u.drops.length) lines.push('携带：' + u.drops.map(esc).join('、'));
    if (u.turn != null) lines.push(trigger(u));
    return lines.join('<br>');
  }

  function renderMap(b, bi) {
    const { w, h, img } = b.map;
    const pos = (x, y) => `left:${(x / w) * 100}%;top:${((h - 1 - y) / h) * 100}%;width:${100 / w}%;height:${100 / h}%`;
    let marks = '';
    // 队员多于出生点时需要出战前选人，出生点只标序号
    const mapParty = b.party.length <= b.births.length ? b.party : [];
    b.births.forEach((p, i) => {
      const pm = mapParty[i];
      const who = pm ? pm.name : `${i + 1}`;
      marks += `<div class="mk mk-birth" data-layer="birth" style="${pos(p.x, p.y)}" data-tip="${esc('我方出生点 ' + (i + 1) + (pm ? '：' + who : ''))}">${pm && pm.icon ? `<img src="${BASE + pm.icon}" alt="">` : `<span>${i + 1}</span>`}</div>`;
    });
    b.units.forEach(u => {
      marks += `<div class="mk mk-unit ${campClass(u)}" data-layer="unit" data-id="${u._id}" style="${pos(u.x, u.y)}" data-tip="${esc(tip(u))}">${u.icon ? `<img src="${BASE + u.icon}" alt="">` : ''}${u.drops.length ? '<i class="drop">●</i>' : ''}</div>`;
    });
    b.reinforce.forEach(u => {
      const badge = u.flag ? '条' : `${u.turn}`;
      marks += `<div class="mk mk-unit mk-reinf ${campClass(u)}${u.flag && !b.flagOn ? ' off' : ''}" data-layer="${u.flag ? 'flag' : 'reinf'}" data-id="${u._id}" style="${pos(u.x, u.y)}" data-tip="${esc(tip(u))}">${u.icon ? `<img src="${BASE + u.icon}" alt="">` : ''}<i class="badge">${badge}</i>${u.drops.length ? '<i class="drop">●</i>' : ''}</div>`;
    });
    b.chests.forEach(c => {
      marks += `<div class="mk mk-chest${c.hidden ? ' hidden' : ''}" data-layer="chest" style="${pos(c.x, c.y)}" data-tip="${esc((c.hidden ? '隐藏宝物：' : '宝箱：') + c.item + (c.qty > 1 ? ' ×' + c.qty : '') + ` （${c.x},${c.y}）`)}">${c.hidden ? '❄' : '<span class="chest-ico"></span>'}</div>`;
    });
    const hasReinf = b.reinforce.some(u => !u.flag);
    const hasFlag = b.reinforce.some(u => u.flag);
    return `
      <div class="map-tools">
        <label><input type="checkbox" data-toggle="unit" checked> 初始单位</label>
        ${hasReinf ? '<label><input type="checkbox" data-toggle="reinf" checked> 增援（角标=出现回合）</label>' : ''}
        ${hasFlag ? `<label><input type="checkbox" data-toggle="flag"${b.flagOn ? ' checked' : ''}> 条件增援（角标「条」）</label>` : ''}
        ${b.chests.length ? '<label><input type="checkbox" data-toggle="chest" checked> 宝箱</label>' : ''}
        <label><input type="checkbox" data-toggle="birth" checked> 我方出生点</label>
        <label><input type="checkbox" data-toggle="grid"> 网格</label>
      </div>
      <div class="map-box" id="map-${bi}" style="aspect-ratio:${w}/${h}">
        <img class="map-img" src="${BASE + img}" alt="地图">
        <div class="map-grid" style="background-size:${100 / w}% ${100 / h}%"></div>
        ${marks}
      </div>
      <div class="map-legend">
        <span><i class="lg enemy"></i>敌军</span><span><i class="lg ally"></i>友军/可操控NPC</span>
        <span><i class="lg birth"></i>我方出生点</span><span><i class="lg reinf"></i>增援</span>
        <span><span class="chest-ico"></span>宝箱</span><span>❄ 隐藏宝物</span><span><i class="drop-lg">●</i>携带物品</span>
      </div>
      <p class="map-hint muted">悬停/点击图标查看数据；坐标以地图左下角为 (0,0)，向右 x+1、向上 y+1，可勾选「网格」数格子。</p>`;
  }

  function renderBattle(b, bi) {
    let id = 0;
    b.units.forEach(u => u._id = `${bi}-${id++}`);
    b.reinforce.forEach(u => u._id = `${bi}-${id++}`);
    const enemies = b.units.filter(u => u.camp === 'Enemy');
    const allies = b.units.filter(u => u.camp !== 'Enemy');
    const enemyCount = enemies.length + b.reinforce.filter(u => u.camp === 'Enemy').length;

    // 增援按触发条件分组
    const triggers = new Map();
    b.reinforce.forEach(u => {
      const t = trigger(u);
      if (!triggers.has(t)) triggers.set(t, []);
      triggers.get(t).push(u);
    });

    let html = `<section class="battle" id="battle-${bi}">
      <h2>⚔️ ${esc(b.label)}</h2>
      <div class="chips">
        ${b.victory ? `<span class="chip win">胜利：${esc(b.victory)}</span>` : ''}
        ${b.defeat ? `<span class="chip lose">失败：${esc(b.defeat)}</span>` : ''}
        ${b.maxTurns ? `<span class="chip">回合限制：${b.maxTurns}</span>` : ''}
        <span class="chip">敌军总数：${enemyCount}</span>
      </div>`;
    if (b.party.length) {
      html += `<h3>我方出场${b.party.length > b.births.length ? `<small>（队员 ${b.party.length} 人，可出战 ${b.births.length} 人，出战前选择）</small>` : ''}</h3><div class="party">${b.party.map(p => `<span class="pm">${p.icon ? `<img src="${BASE + p.icon}" alt="">` : ''}${FD2Codex.linkUnitName(p.name)}</span>`).join('')}</div>`;
    }
    html += `<h3>地图</h3>${renderMap(b, bi)}`;
    if (enemies.length) html += `<h3>初始敌军</h3>${unitTable(enemies)}`;
    if (allies.length) html += `<h3>友军 / 可操控 NPC</h3>${unitTable(allies)}`;
    if (triggers.size) {
      html += `<h3>增援</h3>`;
      for (const [t, list] of triggers) html += `<h4>${esc(t)}</h4>${unitTable(list)}`;
    }
    if (b.chests.length) {
      html += `<h3>战场宝箱</h3><div class="tbl-wrap"><table class="lv-table"><tr><th>物品</th><th>数量</th><th>效果</th><th>坐标</th><th>备注</th></tr>${b.chests.map(c => `
        <tr><td>${FD2Codex.linkItemName(c.item)}</td><td class="num">${c.qty}</td><td>${esc(c.stat || '—')}</td><td class="num">(${c.x}, ${c.y})</td><td>${c.hidden ? '❄ 隐藏宝物（游戏地图上有雪花标记）' : '宝箱'}</td></tr>`).join('')}</table></div>`;
    }
    return html + '</section>';
  }

  function renderPrebattle(d) {
    let html = '';
    const chestBlocks = d.prebattle.filter(p => p.chests.length);
    const shops = d.town && Object.keys(d.town.shops).length ? d.town.shops : null;
    if (!chestBlocks.length && !shops) return '';
    html += `<section class="prebattle"><h2>🏕️ 战前准备</h2>`;
    for (const p of chestBlocks) {
      html += `<h3>${esc(p.label)} · 宝箱</h3><ul class="chest-list">${p.chests.map(c => `<li><span class="chest-ico"></span><b>${FD2Codex.linkItemName(c.item)}</b>${c.qty > 1 ? ' ×' + c.qty : ''}${c.stat ? `<span class="muted"> — ${esc(c.stat)}</span>` : ''}${c.hidden ? ' ❄隐藏' : ''}</li>`).join('')}</ul>`;
    }
    if (shops) {
      html += `<h3>商店</h3><div class="shops">`;
      for (const [name, items] of Object.entries(shops)) {
        html += `<div class="shop"><div class="shop-title">${esc(name)}</div><table class="lv-table">${items.map(i => `<tr><td>${FD2Codex.linkItemName(i.name)}</td><td class="muted">${esc(i.kind)}</td><td>${esc(i.stat)}</td><td class="num price">${i.price}</td></tr>`).join('')}</table></div>`;
      }
      html += `</div>`;
    }
    return html + '</section>';
  }

  function bindMaps(root) {
    // 图层开关
    root.querySelectorAll('.map-tools input').forEach(cb => {
      cb.addEventListener('change', () => {
        const box = cb.closest('.battle').querySelector('.map-box');
        const layer = cb.dataset.toggle;
        if (layer === 'grid') box.classList.toggle('show-grid', cb.checked);
        else box.querySelectorAll(`[data-layer="${layer}"]`).forEach(m => m.classList.toggle('off', !cb.checked));
      });
    });
    // 悬停提示
    let tipEl = document.getElementById('mk-tip');
    if (!tipEl) {
      tipEl = document.createElement('div');
      tipEl.id = 'mk-tip';
      document.body.appendChild(tipEl);
    }
    const show = (m, e) => {
      tipEl.innerHTML = m.dataset.tip;
      tipEl.style.display = 'block';
      const r = m.getBoundingClientRect();
      const tw = tipEl.offsetWidth;
      let left = r.left + r.width / 2 - tw / 2;
      left = Math.max(8, Math.min(left, window.innerWidth - tw - 8));
      tipEl.style.left = left + 'px';
      tipEl.style.top = (r.top - tipEl.offsetHeight - 6 < 60 ? r.bottom + 6 : r.top - tipEl.offsetHeight - 6) + 'px';
    };
    root.querySelectorAll('.mk').forEach(m => {
      m.addEventListener('mouseenter', e => show(m, e));
      m.addEventListener('mouseleave', () => tipEl.style.display = 'none');
      m.addEventListener('click', e => {
        show(m, e);
        // 高亮对应表格行
        const id = m.dataset.id;
        if (!id) return;
        root.querySelectorAll('tr.hl').forEach(r => r.classList.remove('hl'));
        const row = [...root.querySelectorAll('tr[data-ids]')].find(r => r.dataset.ids.split(',').includes(id));
        if (row) row.classList.add('hl');
      });
    });
    // 表格行 → 高亮地图上的同组单位
    root.querySelectorAll('tr[data-ids]').forEach(row => {
      row.addEventListener('mouseenter', () => row.dataset.ids.split(',').forEach(id => root.querySelector(`.mk[data-id="${id}"]`)?.classList.add('pulse')));
      row.addEventListener('mouseleave', () => root.querySelectorAll('.mk.pulse').forEach(m => m.classList.remove('pulse')));
    });
    window.addEventListener('scroll', () => tipEl.style.display = 'none', { passive: true });
  }

  async function renderLevel(contentEl, n) {
    const [, index, data, notes] = await Promise.all([
      FD2Codex.load(),
      fetch(BASE + 'index.json').then(r => r.json()),
      fetch(`${BASE}ch${pad(n)}.json`).then(r => { if (!r.ok) throw new Error(r.status); return r.json(); }),
      fetch(`${BASE}ch${pad(n)}.md`).then(r => r.ok ? r.text() : '').catch(() => ''),
    ]);
    const pos = index.findIndex(c => c.n === n);
    const prev = index[pos - 1], next = index[pos + 1];
    const nav = `<div class="lv-nav">
      ${prev ? `<a href="?page=level&ch=${prev.n}" data-ch="${prev.n}">← ${esc(prev.title)}</a>` : '<span></span>'}
      ${next ? `<a href="?page=level&ch=${next.n}" data-ch="${next.n}">${esc(next.title)} →</a>` : '<span></span>'}
    </div>`;
    let html = `<div class="level-page"><h1>${esc(data.title)}</h1>`;
    if (notes.trim()) html += `<section class="notes">${marked.parse(notes)}</section>`;
    html += renderPrebattle(data);
    data.battles.forEach((b, i) => html += renderBattle(b, i));
    html += nav + '</div>';
    contentEl.innerHTML = html;
    const notesEl = contentEl.querySelector('.notes');
    if (notesEl) FD2Codex.linkifyText(notesEl);
    bindMaps(contentEl);
  }

  async function renderLevelIndex(contentEl) {
    const index = await fetch(BASE + 'index.json').then(r => r.json());
    contentEl.innerHTML = `<div class="level-page"><h1>关卡攻略</h1>
      <p class="muted">每关的敌人数据、我方出场、宝箱与隐藏宝物、增援时机、战前商店与特殊事件。数据直接取自游戏工程。</p>
      <div class="lv-grid"><a class="lv-card lv-basics" href="?page=basics"><span class="lv-no">00</span>操作方式与 FAQ</a>${index.map(c => `<a class="lv-card" href="?page=level&ch=${c.n}" data-ch="${c.n}"><span class="lv-no">${pad(c.n)}</span>${esc(c.title.replace(/^第.+?章\s*/, ''))}</a>`).join('')}</div></div>`;
  }

  window.FD2Levels = { renderLevel, renderLevelIndex };
})();
