/**
 * 《蓝色星原：旅谣》蓝色星原装备刷取规划器 - UI 渲染与交互控制器
 */

(function () {
  const D = window.AP_DATA;
  const S = window.AP_STORE;
  const E = window.AP_ENGINE;

  // 临时 UI 局部状态（无需持久化）
  const ui = {
    plannerCharFilter: 'all', // 'all' | 'box' | '5' | '4'
    plannerSolutionIdx: 0,
    crisisTrackMode: 'remaining', // 'remaining' | 'all'
    rankingTypeFilter: 'all', // 'all' | 'equip' | 'crisis' | 'sudden'
    rankingSort: 'score', // 'score' | 'hits' | 'chars' | 'box'
    compareFilterSet: 'all',
    compareFilterSlot: 'all',
    compareSearch: '',
    charFilterRarity: 'all',
    charFilterRole: 'all',
    charFilterElement: 'all',
    charFilterBoxOnly: false,
    charSearch: '',
    archEqRarity: '5',
    archEqSlot: 'all',
    archEqSet: 'all',
    archEqEl: 'all',
    archEqSearch: '',
    dungeonModalShowNon5: false
  };

  // DOM 引用
  const elMain = document.getElementById('appMain');
  const elNavDemandBadge = document.getElementById('navDemandBadge');
  const elNavBoxBadge = document.getElementById('navBoxBadge');
  const elThemeLabel = document.getElementById('themeToggleLabel');
  const elSearchInput = document.getElementById('globalSearchInput');
  const elSearchClear = document.getElementById('globalSearchClear');
  const elSearchDropdown = document.getElementById('globalSearchDropdown');
  const elModalBackdrop = document.getElementById('modalBackdrop');
  const elModalTitleWrap = document.getElementById('modalTitleWrap');
  const elModalBody = document.getElementById('modalBody');
  const elToastContainer = document.getElementById('toastContainer');
  const elSaveModalBtn = document.getElementById('openSaveModalBtn');
  const elSaveStatusDot = document.getElementById('saveStatusDot');
  const elSaveStatusTag = document.getElementById('saveStatusTag');
  const elSaveUnboundBadge = document.getElementById('saveUnboundBadge');

  // =========================================================================
  // 通用渲染辅助函数
  // =========================================================================

  function esc(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function showToast(msg) {
    const div = document.createElement('div');
    div.className = 'toast';
    div.textContent = msg;
    elToastContainer.appendChild(div);
    setTimeout(() => {
      div.style.opacity = '0';
      div.style.transition = 'opacity 0.25s';
      setTimeout(() => div.remove(), 260);
    }, 2000);
  }

  function renderElChip(elName) {
    if (!elName || !D.ELEMENTS[elName]) return '';
    const key = D.ELEMENTS[elName].key;
    return `<span class="chip-el el-${key}">${esc(elName)}</span>`;
  }

  function equipRarityLabel(rarity) {
    return rarity === 5 ? '金色' : '紫色';
  }

  function renderCharAvatar(ch, opts) {
    if (!ch) return '';
    const o = opts || {};
    const sizeClass = o.size ? `char-avatar-${o.size}` : '';
    const initial = esc((ch.name || '?').slice(0, 1));
    const hasImg = Boolean(ch.avatar);
    const fallbackClass = hasImg ? '' : 'is-fallback';
    const imgHtml = hasImg
      ? `<img class="char-avatar-img" src="${esc(ch.avatar)}" alt="${esc(ch.name)}头像" loading="lazy" decoding="async" onerror="this.hidden=true;this.parentElement.classList.add('is-fallback')" />`
      : '';
    if (o.clickable) {
      return `
        <button type="button" class="char-avatar r${ch.rarity} ${sizeClass} ${fallbackClass} is-clickable" data-action="inspect-char" data-char="${esc(ch.id)}" title="查看 ${esc(ch.name)} 全部配装">
          <span class="char-avatar-fallback" aria-hidden="true">${initial}</span>
          ${imgHtml}
        </button>
      `;
    }
    return `
      <span class="char-avatar r${ch.rarity} ${sizeClass} ${fallbackClass}">
        <span class="char-avatar-fallback" aria-hidden="true">${initial}</span>
        ${imgHtml}
      </span>
    `;
  }

  function renderEquipIcon(eq, opts) {
    if (!eq) return '';
    const o = opts || {};
    const sizeClass = o.size ? `eq-icon-${o.size}` : '';
    const slotShort = esc(D.SLOTS[eq.slot] ? D.SLOTS[eq.slot].short : '装');
    const hasImg = Boolean(eq.icon);
    const fallbackClass = hasImg ? '' : 'is-fallback';
    const imgHtml = hasImg
      ? `<img class="eq-icon-img" src="${esc(eq.icon)}" alt="${esc(eq.name)}图标" loading="lazy" decoding="async" onerror="this.hidden=true;this.parentElement.classList.add('is-fallback')" />`
      : '';
    if (o.clickable) {
      return `
        <button type="button" class="eq-icon r${eq.rarity} ${sizeClass} ${fallbackClass} is-clickable" data-action="inspect-equip" data-eq="${esc(eq.id)}" title="查看 ${esc(eq.name)} 掉率详情">
          <span class="eq-icon-fallback" aria-hidden="true">${slotShort}</span>
          ${imgHtml}
        </button>
      `;
    }
    return `
      <span class="eq-icon r${eq.rarity} ${sizeClass} ${fallbackClass}">
        <span class="eq-icon-fallback" aria-hidden="true">${slotShort}</span>
        ${imgHtml}
      </span>
    `;
  }

  function renderEquipPill(eqId, opts) {
    const eq = D.EQUIP_MAP[eqId];
    if (!eq) return '';
    const o = opts || {};
    const slotShort = D.SLOTS[eq.slot].short;
    const setName = eq.setId ? D.SET_MAP[eq.setId].name : '';
    const iconHtml =
      o.showIcon && eq.icon
        ? `<img class="eq-pill-icon" src="${esc(eq.icon)}" alt="" loading="lazy" decoding="async" onerror="this.hidden=true" />`
        : '';
    return `
      <button type="button" class="eq-pill r${eq.rarity}" data-action="inspect-equip" data-eq="${esc(eq.id)}" title="${esc(eq.name)}${setName ? ' · ' + setName : ''} (${esc(eq.mainStat)})">
        ${iconHtml}
        <span class="slot-tag">[${slotShort}]</span>
        <span class="eq-pill-name">${esc(eq.name)}</span>
        ${eq.element ? renderElChip(eq.element) : ''}
        ${o.showSet && setName ? `<span class="slot-tag">${esc(setName)}</span>` : ''}
      </button>
    `;
  }

  function dungeonDisplayName(d, diff) {
    if (diff === 'lv70' && d.lv70Name) return d.lv70Name;
    return d.name;
  }

  function dungeonTypeChip(d) {
    if (d.type === 'equip') return `<span class="chip chip-equip">装备副本 · 体力×40</span>`;
    if (d.type === 'crisis') return `<span class="chip chip-crisis">常规危机 · 晶钥石×1</span>`;
    return `<span class="chip chip-sudden">突发危机 · 异辉晶钥石×1</span>`;
  }

  function renderSlotProbText(prob, diff) {
    if (!prob) return '-';
    if (prob.rarity === 5) {
      if (diff === 'lv80') {
        return `位1 ${E.fmtPct(prob.slot1, 1)} / 位2·3 各 ${E.fmtPct(prob.slot2, 2)}`;
      }
      return `3位同率 各 ${E.fmtPct(prob.slot1, 2)}`;
    }
    if (diff === 'lv80') {
      return `位2·3 各 ${E.fmtPct(prob.slot2, 1)}`;
    }
    return `3位同率 各 ${E.fmtPct(prob.slot1, 1)}`;
  }

  // =========================================================================
  // 渲染：副本评估卡片（同时复用于 规划器集合覆盖、排行榜、单件比对）
  // =========================================================================

  function renderDungeonEvalCard(ev, diff, options) {
    const opts = Object.assign({ showMarkDone: false, badges: [], maxByproducts: 6 }, options);
    const d = ev.dungeon;
    const dName = dungeonDisplayName(d, diff);
    const avgRuns = ev.atLeastOneHitProb > 0 ? (1 / ev.atLeastOneHitProb).toFixed(1) : '∞';

    const badgesHtml = (opts.badges || [])
      .map((b) => {
        const cls = b.type === 'best-rate' || b.type === 'multiplier' ? 'chip-ok' : b.type === 'best-box' ? 'chip-box' : 'chip-equip';
        return `<span class="chip ${cls}">${esc(b.text)}</span>`;
      })
      .join('');

    const matchedHtml = ev.matchedItems
      .map((m) => {
        const setObj = m.eq.setId ? D.SET_MAP[m.eq.setId] : null;
        const ownersHtml = m.owners
          .map((o) => {
            const copyTag = m.totalCopiesNeeded > 1 && o.copiesNeeded > 1 ? ` ×${o.copiesNeeded}` : '';
            const doneBtn = opts.showMarkDone
              ? `<button type="button" class="btn btn-sm btn-ok" style="padding:1px 5px;margin-left:3px;" data-action="mark-obtained" data-char="${esc(o.charId)}" data-slot="${esc(o.slot)}" title="标记 ${esc(o.charName)} 的此部位已出货">✓出货</button>`
              : '';
            return `<span class="hit-owner-tag"><button type="button" class="slot-eq-btn" style="font-size:11px;" data-action="inspect-char" data-char="${esc(o.charId)}">${esc(o.charName)}</button>${copyTag}${doneBtn}</span>`;
          })
          .join('');

        return `
          <div class="hit-item-row">
            <div class="hit-item-left">
              <div class="hit-item-top">
                ${renderEquipPill(m.eqId, { showSet: false })}
                ${setObj ? `<span class="chip">${esc(setObj.name)}</span>` : `<span class="chip">武器</span>`}
              </div>
              <div class="hit-owners">${ownersHtml}</div>
            </div>
            <div class="hit-item-right">
              <span class="prob-badge" title="${esc(renderSlotProbText(m.prob, diff))}">期望 ${E.fmtNum(m.prob.expectedPerRun, 3)} / 次</span>
              <span class="search-item-meta num">至少1件 ${E.fmtPct(m.prob.atLeastOneProb, 1)} · 均 ${m.prob.expectedRunsForOne.toFixed(1)} 次</span>
            </div>
          </div>
        `;
      })
      .join('');

    const visibleByproducts = ev.byproducts.slice(0, opts.maxByproducts);
    const hiddenCount = Math.max(0, ev.byproducts.length - visibleByproducts.length);

    const byproductsHtml =
      visibleByproducts.length === 0
        ? `<div class="search-item-meta">当前筛选条件下无额外副产物</div>`
        : visibleByproducts
            .map((bp) => {
              const hasBox = bp.boxUserCount > 0;
              const usersHtml =
                bp.users.length > 0
                  ? bp.users
                      .slice(0, 6)
                      .map((u) => {
                        const cls = u.isGraduated ? 'user-pill graduated' : `user-pill ${u.inBox ? 'in-box' : ''}`;
                        const tip = `${u.inBox ? '★ 我的Box · ' : ''}${u.tags.join('/')}${u.isGraduated ? ' · 该部位已毕业' : ''}`;
                        const suffix = u.isGraduated ? '<small>·已毕业</small>' : '';
                        return `<button type="button" class="${cls}" data-action="inspect-char" data-char="${esc(u.charId)}" title="${esc(tip)}">${u.inBox ? '★' : ''}${esc(u.charName)}${suffix}</button>`;
                      })
                      .join('')
                  : bp.hiddenGraduatedCount > 0
                    ? `<span class="search-item-meta">推荐角色均已毕业</span>`
                    : `<span class="search-item-meta">暂无推荐角色</span>`;
              return `
                <div class="byproduct-row ${hasBox ? 'has-box' : ''}">
                  <div>
                    <button type="button" class="slot-eq-btn" data-action="inspect-equip" data-eq="${esc(bp.eqId)}">
                      <span class="chip chip-r${bp.eq.rarity}" style="padding:0 4px;font-size:10px;">${D.SLOTS[bp.eq.slot].short}</span>
                      ${esc(bp.eq.name)}
                    </button>
                    <span class="search-item-meta num">${E.fmtPct(bp.prob.expectedPerRun, 1)}</span>
                  </div>
                  <div class="byproduct-users">${usersHtml}</div>
                </div>
              `;
            })
            .join('');

    return `
      <article class="dungeon-card">
        <div class="dungeon-card-hd">
          <div>
            <div class="dungeon-title">
              <span>${esc(dName)}</span>
              ${dungeonTypeChip(d)}
            </div>
            <div class="dungeon-sub">
              ${esc(d.subName)}
              ${d.pairedName ? ` · 对应${d.type === 'equip' ? '危机讨伐' : '装备本'}：<strong>${esc(d.pairedName)}</strong>` : ''}
            </div>
            ${badgesHtml ? `<div style="display:flex;flex-wrap:wrap;gap:4px;margin-top:5px;">${badgesHtml}</div>` : ''}
          </div>
        </div>

        <div class="dungeon-metrics">
          <div class="metric-item">
            <span>命中目标</span>
            <strong>${ev.hitCount} 件 / ${ev.hitCharCount} 人</strong>
          </div>
          <div class="metric-item">
            <span>合计有效期望</span>
            <strong style="color:var(--mark-gold)">${E.fmtNum(ev.totalExpectedDrops, 3)} 件/次</strong>
          </div>
          <div class="metric-item">
            <span>单次至少出1件</span>
            <strong>${E.fmtPct(ev.atLeastOneHitProb, 1)} (均${avgRuns}次)</strong>
          </div>
          <div class="metric-item">
            <span>顺带 Box 角色</span>
            <strong style="color:${ev.boxByproductCharCount > 0 ? 'var(--ok)' : 'var(--muted)'}">${ev.boxByproductCharCount} 人</strong>
          </div>
        </div>

        <div class="dungeon-body">
          <div>
            <div class="subsec-label">
              <span>命中你的目标装备</span>
              <span class="num">${diff === 'lv80' ? 'Lv.80 保底1金' : 'Lv.70 无保底'}</span>
            </div>
            <div class="hit-item-list">${matchedHtml}</div>
          </div>

          <div class="byproduct-wrap">
            <div class="subsec-label">
              <span>副产物角色透视（★ = 我的 Box 角色）</span>
              <span>${ev.byproducts.length} 件</span>
            </div>
            <div class="byproduct-list">${byproductsHtml}</div>
            ${
              hiddenCount > 0
                ? `<div style="margin-top:6px;"><button type="button" class="btn btn-sm btn-ghost" data-action="inspect-dungeon" data-dungeon="${esc(d.id)}">查看本副本全部 ${Object.keys(d.drops).length} 件掉落与对应角色 →</button></div>`
                : ''
            }
          </div>
        </div>
      </article>
    `;
  }

  // =========================================================================
  // 视图 01：多角色刷取规划（核心功能 ② + 双轨协同 + 本地打勾）
  // =========================================================================

  function renderPlannerView(state) {
    const plan = E.buildFullPlan(state);
    const demand = plan.demand;
    const boxSet = new Set(state.boxChars || []);
    const selectedSet = new Set(state.selectedChars || []);
    const diff = state.difficulty;

    // 左侧：快速选角区
    const filteredChars = D.CHARACTERS.filter((ch) => {
      if (ui.plannerCharFilter === 'box') return boxSet.has(ch.id);
      if (ui.plannerCharFilter === '5') return ch.rarity === 5;
      if (ui.plannerCharFilter === '4') return ch.rarity === 4;
      return true;
    });

    const pickerBtns = filteredChars
      .map((ch) => {
        const sel = selectedSet.has(ch.id);
        const inBox = boxSet.has(ch.id);
        return `
          <button type="button" class="char-pick-btn ${sel ? 'selected' : ''}" data-action="toggle-select-char" data-char="${esc(ch.id)}">
            <span class="star-dot s${ch.rarity}">★</span>
            <span>${esc(ch.name)}</span>
            ${inBox ? `<span class="box-mark" title="在我的Box中">●</span>` : ''}
          </button>
        `;
      })
      .join('');

    // 左侧：已选角色的细化部位勾选卡片
    const selectedCardsHtml =
      state.selectedChars.length === 0
        ? `<div class="empty-state"><h3>还没有选择待刷角色</h3><p>在上方点击角色名加入待刷清单，或一键导入「我的 Box」。</p></div>`
        : state.selectedChars
            .map((charId) => {
              const ch = D.CHAR_MAP[charId];
              if (!ch) return '';
              const cs = S.ensureCharState(charId);
              const baseBuild = ch.builds.find((b) => b.id === (cs.buildId || 'official')) || ch.builds[0];
              const effSlots = E.getEffectiveCharSlots(charId, cs);
              const buildOpts = ch.builds
                .map((b) => `<option value="${esc(b.id)}" ${cs.buildId === b.id ? 'selected' : ''}>${esc(b.label)}</option>`)
                .join('');

              const slotRows = D.SLOT_ORDER.map((slot) => {
                const eqId = effSlots[slot];
                const eq = D.EQUIP_MAP[eqId];
                const baseEqId = baseBuild && baseBuild.slots[slot];
                const isCustom = Boolean(cs.customSlots && cs.customSlots[slot] && cs.customSlots[slot] !== baseEqId);
                const copiesNeeded = E.getSlotCopiesNeeded(cs, slot, state.starMode);
                const isOwned = copiesNeeded <= 0;
                const st = (cs.stars && cs.stars[slot]) || { cur: -1, target: 0 };

                const starControls = state.starMode
                  ? `
                    <select class="star-select" data-action="set-star" data-char="${esc(charId)}" data-slot="${slot}" data-field="cur" title="当前星级">
                      <option value="-1" ${st.cur === -1 ? 'selected' : ''}>未有</option>
                      ${[0, 1, 2, 3, 4, 5, 6].map((n) => `<option value="${n}" ${st.cur === n ? 'selected' : ''}>★${n}</option>`).join('')}
                    </select>
                    <span class="search-item-meta">→</span>
                    <select class="star-select" data-action="set-star" data-char="${esc(charId)}" data-slot="${slot}" data-field="target" title="目标星级">
                      ${[0, 1, 2, 3, 4, 5, 6].map((n) => `<option value="${n}" ${st.target === n ? 'selected' : ''}>★${n}</option>`).join('')}
                    </select>
                    ${copiesNeeded > 0 ? `<span class="chip chip-warn num">缺${copiesNeeded}</span>` : `<span class="chip chip-ok">满</span>`}
                  `
                  : `<span class="chip ${isOwned ? 'chip-ok' : ''}" style="font-size:10.5px;">${isOwned ? '已毕业' : '待刷'}</span>`;

                return `
                  <div class="slot-row ${isOwned ? 'owned' : ''}">
                    <div class="slot-row-main">
                      <input type="checkbox" class="slot-checkbox" ${isOwned ? 'checked' : ''} data-action="toggle-slot-owned" data-char="${esc(charId)}" data-slot="${slot}" title="勾选标记已毕业/已拥有" />
                      <span class="slot-label">${D.SLOTS[slot].short}</span>
                      <button type="button" class="slot-eq-btn" data-action="inspect-equip" data-eq="${esc(eqId)}" title="点击查看此装备掉落途径与属性">
                        ${eq ? esc(eq.name) : '未指定'}
                        ${eq && eq.element ? renderElChip(eq.element) : ''}
                        ${isCustom ? '<span class="chip" style="font-size:10px;padding:0 3px;">自选</span>' : ''}
                      </button>
                    </div>
                    <div class="slot-row-right">
                      ${starControls}
                      <button type="button" class="btn btn-sm btn-ghost" style="padding:2px 5px;" data-action="open-slot-picker" data-char="${esc(charId)}" data-slot="${slot}" title="自定义替换此部位装备">换</button>
                    </div>
                  </div>
                `;
              }).join('');

              return `
                <div class="demand-char-card">
                  <div class="demand-char-hd">
                    <div class="demand-char-name">
                      <span class="chip chip-r${ch.rarity}">${ch.rarity}★</span>
                      <button type="button" class="slot-eq-btn" style="font-size:13.5px;" data-action="inspect-char" data-char="${esc(charId)}">${esc(ch.name)}</button>
                      ${ch.elements.map(renderElChip).join('')}
                    </div>
                    <div style="display:flex;gap:4px;">
                      <button type="button" class="btn btn-sm btn-ghost" data-action="char-owned-bulk" data-char="${esc(charId)}" data-val="false" title="全部标为待刷">全待刷</button>
                      <button type="button" class="btn btn-sm btn-ghost" data-action="char-owned-bulk" data-char="${esc(charId)}" data-val="true" title="全部标为已毕业">全毕业</button>
                      <button type="button" class="btn btn-sm btn-ghost" style="color:var(--red);" data-action="toggle-select-char" data-char="${esc(charId)}" title="移出待刷清单">×</button>
                    </div>
                  </div>
                  <div class="demand-char-controls">
                    <select class="build-select" data-action="set-char-build" data-char="${esc(charId)}">${buildOpts}</select>
                    <button type="button" class="btn btn-sm" data-action="send-char-to-compare" data-char="${esc(charId)}" title="把该角色待刷装备带去单件比对页">去比对</button>
                  </div>
                  <div class="slot-checklist">${slotRows}</div>
                </div>
              `;
            })
            .join('');

    // 右侧：优化结果区
    let rightBodyHtml = '';

    if (demand.itemList.length === 0) {
      rightBodyHtml = `
        <div class="empty-state">
          <h3>当前待刷目标为空（已全部毕业或未选角色）</h3>
          <p>在左侧勾选需要刷取的角色与具体部位，系统会自动为你求解<strong>最少副本覆盖组合</strong>与<strong>体力/晶钥石双轨最优方案</strong>。</p>
        </div>
      `;
    } else {
      // 1. 预警框
      const warningsHtml = plan.warnings
        .map(
          (w) => `
          <div class="alert-box">
            <strong>低效刷取预警：</strong>${esc(w.message)}
            <button type="button" class="btn btn-sm" style="margin-left:8px;" data-action="go-tab" data-tab="archive" data-subtab="sets">查看锻造铺概率参考</button>
          </div>
        `
        )
        .join('');

      // 2. 子页签内容：集合覆盖 vs 排行榜
      if (state.plannerSubTab === 'ranking') {
        const filteredRankings = plan.allRankings
          .filter((ev) => ui.rankingTypeFilter === 'all' || ev.dungeon.type === ui.rankingTypeFilter)
          .slice()
          .sort((a, b) => {
            if (ui.rankingSort === 'hits') {
              if (b.hitCount !== a.hitCount) return b.hitCount - a.hitCount;
              return b.totalExpectedDrops - a.totalExpectedDrops;
            }
            if (ui.rankingSort === 'chars') {
              if (b.hitCharCount !== a.hitCharCount) return b.hitCharCount - a.hitCharCount;
              return b.totalExpectedDrops - a.totalExpectedDrops;
            }
            if (ui.rankingSort === 'box') {
              if (b.boxByproductCharCount !== a.boxByproductCharCount) return b.boxByproductCharCount - a.boxByproductCharCount;
              return b.totalExpectedDrops - a.totalExpectedDrops;
            }
            return b.weightedScore - a.weightedScore;
          });

        rightBodyHtml = `
          ${warningsHtml}
          <div class="paper-card accent-stripe-gold">
            <div class="paper-card-hd">
              <h2 class="paper-card-title">单副本综合效率排行榜（共命中 ${filteredRankings.length} 个副本）</h2>
              <div class="toolbar">
                <div class="segmented">
                  <button type="button" class="${ui.rankingTypeFilter === 'all' ? 'active' : ''}" data-action="set-ranking-type" data-val="all">全部</button>
                  <button type="button" class="${ui.rankingTypeFilter === 'equip' ? 'active' : ''}" data-action="set-ranking-type" data-val="equip">装备本</button>
                  <button type="button" class="${ui.rankingTypeFilter === 'crisis' ? 'active' : ''}" data-action="set-ranking-type" data-val="crisis">常规危机</button>
                  <button type="button" class="${ui.rankingTypeFilter === 'sudden' ? 'active' : ''}" data-action="set-ranking-type" data-val="sudden">突发危机</button>
                </div>
                <select class="build-select" style="width:auto;" data-action="set-ranking-sort">
                  <option value="score" ${ui.rankingSort === 'score' ? 'selected' : ''}>按单次期望排序</option>
                  <option value="hits" ${ui.rankingSort === 'hits' ? 'selected' : ''}>按命中件数排序</option>
                  <option value="chars" ${ui.rankingSort === 'chars' ? 'selected' : ''}>按覆盖角色数排序</option>
                  <option value="box" ${ui.rankingSort === 'box' ? 'selected' : ''}>按Box副产物排序</option>
                </select>
              </div>
            </div>
            <div class="paper-card-bd">
              <div class="dungeon-plan-grid">
                ${filteredRankings.map((ev) => renderDungeonEvalCard(ev, diff, { showMarkDone: true })).join('')}
              </div>
            </div>
          </div>
        `;
      } else {
        // 默认：最优集合覆盖 + 双轨协同
        const eqCover = plan.equipFullCover;
        const safeIdx = Math.min(ui.plannerSolutionIdx, Math.max(0, eqCover.solutions.length - 1));
        const activeSol = eqCover.solutions[safeIdx];

        const solTabsHtml =
          eqCover.solutions.length > 1
            ? `
              <div class="solution-tabs">
                ${eqCover.solutions
                  .map(
                    (sol, i) => `
                  <button type="button" class="solution-tab ${i === safeIdx ? 'active' : ''}" data-action="set-solution-idx" data-val="${i}">
                    方案 ${i + 1}${i === 0 ? '（综合最优）' : ''} · 均期望 ${E.fmtNum(sol.avgExpected, 3)} · Box副产物 ${sol.boxBonusCharCount}人
                  </button>
                `
                  )
                  .join('')}
              </div>
            `
            : '';

        const solSummaryHtml = activeSol
          ? `
            <div style="margin-bottom:10px;font-size:12.5px;color:var(--body);display:flex;flex-wrap:wrap;gap:10px;align-items:center;">
              <span>精确求解结果：覆盖你全部 <strong>${demand.itemList.length} 件</strong> 待刷装备，最少只需刷 <strong style="color:var(--mark-gold);font-size:15px;">${eqCover.minCount} 个装备副本</strong>（共找到 ${eqCover.totalEquivalentCount} 组最少副本等价组合）。</span>
              ${
                activeSol.overlapItems.length > 0
                  ? `<span class="chip chip-ok">含 ${activeSol.overlapItems.length} 件跨本重叠目标：${activeSol.overlapItems.map(esc).join('、')}</span>`
                  : ''
              }
            </div>
          `
          : '';

        // 双轨协同：体力刚需 + 晶钥石 2.67× 狙击 + 突发危机评估
        const armorSol = plan.armorEquipCover.solutions[0];
        const crisisTargetCover = ui.crisisTrackMode === 'remaining' ? plan.crisisRemainingCover : plan.crisisAllCover;
        const crisisSol = crisisTargetCover.solutions[0];

        const armorTrackHtml = !armorSol
          ? `<div class="search-item-meta">当前待刷清单中没有上装/下装需求，体力可自由分配，饰品与武器优先用右侧「常规危机讨伐」刷取！</div>`
          : `
            <div class="search-item-meta" style="margin-bottom:8px;">
              上装/下装只能从装备本掉落，最少需刷 <strong>${armorSol.count} 个装备本</strong>；它们还会顺带涵盖你所需的
              <strong>${Math.max(0, plan.coveredByArmorPlan.length - plan.armorEquipCover.coverableIds.length)} 件</strong> 武器/饰品。
            </div>
            <div style="display:flex;flex-direction:column;gap:8px;">
              ${armorSol.dungeons
                .map((ev) => {
                  const d = ev.dungeon;
                  return `
                    <div class="hit-item-row">
                      <div class="hit-item-left">
                        <div class="hit-item-top">
                          <strong>${esc(d.name)}</strong>
                          <span class="chip chip-equip">命中 ${ev.hitCount} 件</span>
                          <span class="prob-badge">期望 ${E.fmtNum(ev.totalExpectedDrops, 3)}</span>
                        </div>
                        <div class="hit-owners">
                          ${ev.matchedItems.map((m) => `<span class="hit-owner-tag">${D.SLOTS[m.eq.slot].short}·${esc(m.eq.name)}</span>`).join('')}
                        </div>
                      </div>
                      <button type="button" class="btn btn-sm" data-action="inspect-dungeon" data-dungeon="${esc(d.id)}">详表</button>
                    </div>
                  `;
                })
                .join('')}
            </div>
          `;

        const crisisTrackHtml = !crisisSol
          ? `<div class="search-item-meta">${
              ui.crisisTrackMode === 'remaining'
                ? '你所有的待刷武器/饰品已被左侧必刷的上/下装装备本顺带覆盖！若想用每周晶钥石提速（饰品掉率 2.67×），可切换到「全部饰品/武器」。'
                : '当前待刷清单中没有耳环、戒指或武器需求。'
            }</div>`
          : `
            <div class="search-item-meta" style="margin-bottom:8px;">
              常规危机讨伐不掉上下装，<strong>饰品单件掉率为装备本的 2.67 倍</strong>。最少需刷 <strong>${crisisSol.count} 组常规危机讨伐</strong>：
            </div>
            <div style="display:flex;flex-direction:column;gap:8px;">
              ${crisisSol.dungeons
                .map((ev) => {
                  const d = ev.dungeon;
                  return `
                    <div class="hit-item-row">
                      <div class="hit-item-left">
                        <div class="hit-item-top">
                          <strong>${esc(dungeonDisplayName(d, diff))}</strong>
                          <span class="chip chip-crisis">${esc(d.boss)}</span>
                          <span class="prob-badge">期望 ${E.fmtNum(ev.totalExpectedDrops, 3)}</span>
                        </div>
                        <div class="hit-owners">
                          ${ev.matchedItems.map((m) => `<span class="hit-owner-tag">${D.SLOTS[m.eq.slot].short}·${esc(m.eq.name)} (${E.fmtPct(m.prob.expectedPerRun, 1)})</span>`).join('')}
                        </div>
                      </div>
                      <button type="button" class="btn btn-sm" data-action="inspect-dungeon" data-dungeon="${esc(d.id)}">详表</button>
                    </div>
                  `;
                })
                .join('')}
            </div>
          `;

        const suddenHtml = plan.suddenEvals
          .map((ev, idx) => {
            const isWin = idx === 0 && ev.hitCount > 0;
            const d = ev.dungeon;
            return `
              <div class="sudden-card ${isWin ? 'winner' : ''}">
                <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;margin-bottom:4px;">
                  <strong>${esc(dungeonDisplayName(d, diff))}</strong>
                  ${isWin ? `<span class="chip chip-box">异辉晶钥石首选</span>` : `<span class="chip">大混池</span>`}
                </div>
                <div class="search-item-meta">首领：${esc(d.boss)} · 命中 <strong>${ev.hitCount}</strong> 件目标</div>
                <div style="margin-top:6px;display:flex;gap:12px;font-size:12px;">
                  <span>合计期望 <strong class="num" style="color:var(--mark-gold)">${E.fmtNum(ev.totalExpectedDrops, 3)}</strong></span>
                  <span>单次至少出1件 <strong class="num">${E.fmtPct(ev.atLeastOneHitProb, 1)}</strong></span>
                </div>
                ${
                  ev.hitCount > 0
                    ? `<div class="hit-owners" style="margin-top:6px;">${ev.matchedItems.map((m) => `<span class="hit-owner-tag">${esc(m.eq.name)}</span>`).join('')}</div>`
                    : `<div class="search-item-meta" style="margin-top:4px;">无命中目标</div>`
                }
              </div>
            `;
          })
          .join('');

        rightBodyHtml = `
          ${warningsHtml}

          <!-- 核心卡片 1：装备本精确最小集合覆盖 -->
          <section class="paper-card accent-stripe-gold">
            <div class="paper-card-hd">
              <h2 class="paper-card-title">
                <span>最优集合覆盖 · 最少装备副本组合</span>
                <span class="chip chip-equip">体力 ×40</span>
              </h2>
              <span class="search-item-meta">精确求解跨套装重合，避免多刷冤枉本</span>
            </div>
            <div class="paper-card-bd">
              ${solSummaryHtml}
              ${solTabsHtml}
              <div class="dungeon-plan-grid">
                ${activeSol ? activeSol.dungeons.map((ev) => renderDungeonEvalCard(ev, diff, { showMarkDone: true })).join('') : ''}
              </div>
            </div>
          </section>

          <!-- 核心卡片 2：体力 + 晶钥石 + 异辉晶钥石 三轨协同 -->
          <section class="paper-card accent-stripe-amber">
            <div class="paper-card-hd">
              <h2 class="paper-card-title">
                <span>体力 × 晶钥石 × 异辉晶钥石 · 三轨协同建议</span>
              </h2>
              <div class="segmented">
                <button type="button" class="${ui.crisisTrackMode === 'remaining' ? 'active' : ''}" data-action="set-crisis-mode" data-val="remaining">危机仅补缺口</button>
                <button type="button" class="${ui.crisisTrackMode === 'all' ? 'active' : ''}" data-action="set-crisis-mode" data-val="all">危机涵盖全部饰品/武器</button>
              </div>
            </div>
            <div class="paper-card-bd" style="display:flex;flex-direction:column;gap:14px;">
              <div class="dual-track-grid">
                <div class="track-panel">
                  <h3 class="track-title"><span class="chip chip-equip">体力路线</span> 上/下装必刷装备副本</h3>
                  ${armorTrackHtml}
                </div>
                <div class="track-panel">
                  <h3 class="track-title"><span class="chip chip-crisis">晶钥石路线</span> 2.67× 饰品定向狙击</h3>
                  ${crisisTrackHtml}
                </div>
              </div>

              <div>
                <div class="subsec-label">
                  <span>异辉晶钥石 · 突发危机讨伐收益评估（全 30 件耳环池 vs 全 30 件戒指池）</span>
                  <span>缺口越多越划算</span>
                </div>
                <div class="sudden-compare-grid">${suddenHtml}</div>
              </div>
            </div>
          </section>
        `;
      }
    }

    return `
      <div class="page-header">
        <div class="page-title-block">
          <h1 class="page-title">多角色跨套装刷取规划</h1>
          <p class="page-desc">勾选你想培养的角色与欠缺部位，自动求解最少副本覆盖组合、对比等价方案，并区分体力装备本与 2.67× 饰品掉率的危机讨伐。</p>
        </div>
        <div class="toolbar">
          <label class="toggle-chip ${state.starMode ? 'active' : ''}">
            <input type="checkbox" ${state.starMode ? 'checked' : ''} data-action="toggle-field" data-field="starMode" />
            <span>升星同名缺口模式</span>
          </label>
          <label class="toggle-chip ${state.boxOnlyByproduct ? 'active' : ''}">
            <input type="checkbox" ${state.boxOnlyByproduct ? 'checked' : ''} data-action="toggle-field" data-field="boxOnlyByproduct" />
            <span>副产物仅看我的Box</span>
          </label>
          <label class="toggle-chip ${state.include4StarInByproduct ? 'active' : ''}">
            <input type="checkbox" ${state.include4StarInByproduct ? 'checked' : ''} data-action="toggle-field" data-field="include4StarInByproduct" />
            <span>展开紫装副产物</span>
          </label>
          <label class="toggle-chip ${state.showGraduatedInByproduct ? 'active' : ''}">
            <input type="checkbox" ${state.showGraduatedInByproduct ? 'checked' : ''} data-action="toggle-field" data-field="showGraduatedInByproduct" />
            <span>副产物显示已毕业</span>
          </label>
        </div>
      </div>

      <div class="planner-layout">
        <!-- 左侧：角色与部位勾选清单 -->
        <aside class="planner-left">
          <section class="paper-card accent-stripe-gold">
            <div class="paper-card-hd">
              <h2 class="paper-card-title">选择待刷角色（已选 ${state.selectedChars.length}）</h2>
              <div style="display:flex;gap:4px;">
                <button type="button" class="btn btn-sm" data-action="import-box-to-planner" title="把我在图鉴中标记的 Box 角色全部加入待刷清单">导入Box</button>
                <button type="button" class="btn btn-sm btn-ghost" data-action="clear-selected-chars">清空</button>
              </div>
            </div>
            <div class="paper-card-bd" style="display:flex;flex-direction:column;gap:8px;">
              <div class="segmented" style="align-self:flex-start;">
                <button type="button" class="${ui.plannerCharFilter === 'all' ? 'active' : ''}" data-action="set-planner-char-filter" data-val="all">全部(23)</button>
                <button type="button" class="${ui.plannerCharFilter === 'box' ? 'active' : ''}" data-action="set-planner-char-filter" data-val="box">我的Box(${state.boxChars.length})</button>
                <button type="button" class="${ui.plannerCharFilter === '5' ? 'active' : ''}" data-action="set-planner-char-filter" data-val="5">5★(12)</button>
                <button type="button" class="${ui.plannerCharFilter === '4' ? 'active' : ''}" data-action="set-planner-char-filter" data-val="4">4★(11)</button>
              </div>
              <div class="char-selector-grid">${pickerBtns}</div>
            </div>
          </section>

          <div class="demand-char-list">${selectedCardsHtml}</div>
        </aside>

        <!-- 右侧：实时计算结果与方案视图 -->
        <div class="planner-right">
          <div class="kpi-strip">
            <div class="kpi-box">
              <div class="kpi-label">待刷去重装备</div>
              <div class="kpi-value">${demand.itemList.length} <span style="font-size:12px;font-weight:400;color:var(--muted)">件</span></div>
              <div class="kpi-sub">武${demand.bySlotCount.weapon} · 上${demand.bySlotCount.top} · 下${demand.bySlotCount.bottom} · 耳${demand.bySlotCount.earring} · 戒${demand.bySlotCount.ring}</div>
            </div>
            <div class="kpi-box">
              <div class="kpi-label">最少装备本覆盖</div>
              <div class="kpi-value" style="color:var(--mark-gold)">${plan.equipFullCover.minCount} <span style="font-size:12px;font-weight:400;color:var(--muted)">个副本</span></div>
              <div class="kpi-sub">${plan.equipFullCover.totalEquivalentCount > 1 ? `共 ${plan.equipFullCover.totalEquivalentCount} 组等价最小解` : '唯一最优最小覆盖'}</div>
            </div>
            <div class="kpi-box">
              <div class="kpi-label">晶钥石危机覆盖</div>
              <div class="kpi-value" style="color:var(--mark-amber)">${plan.crisisAllCover.minCount} <span style="font-size:12px;font-weight:400;color:var(--muted)">组首领</span></div>
              <div class="kpi-sub">饰品单件掉率 = 装备本 × 2.67</div>
            </div>
            <div class="kpi-box">
              <div class="kpi-label">${state.starMode ? '升星总同名缺口' : '当前难度金装总产出'}</div>
              <div class="kpi-value">${state.starMode ? demand.totalCopies + ' 件' : diff === 'lv80' ? '1.32/次' : '0.48/次'}</div>
              <div class="kpi-sub">${diff === 'lv80' ? 'Lv.80 满级档 · Slot1 保底金' : 'Lv.70 次级档 · 无保底金'}</div>
            </div>
          </div>

          <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px;">
            <div class="segmented">
              <button type="button" class="${state.plannerSubTab === 'cover' ? 'active' : ''}" data-action="set-field" data-field="plannerSubTab" data-val="cover">最优集合覆盖 &amp; 三轨协同</button>
              <button type="button" class="${state.plannerSubTab === 'ranking' ? 'active' : ''}" data-action="set-field" data-field="plannerSubTab" data-val="ranking">单副本效率排行榜 (${plan.allRankings.length})</button>
            </div>
            <span class="search-item-meta">提示：在副本卡片中点击「✓出货」可直接打勾并重算方案</span>
          </div>

          ${rightBodyHtml}
        </div>
      </div>
    `;
  }

  // =========================================================================
  // 视图 02：单件/多件比对与副产物透视（核心功能 ①）
  // =========================================================================

  function renderCompareView(state) {
    const comp = E.compareItemsAcrossDungeons(state.compareItems, state);
    const diff = state.difficulty;
    const selChar = state.compareCharId ? D.CHAR_MAP[state.compareCharId] : null;
    const selCharOfficial = selChar ? selChar.builds[0] : null;

    const charOptions =
      `<option value="" ${!selChar ? 'selected' : ''}>请选择角色…</option>` +
      D.CHARACTERS.map(
        (ch) => `<option value="${esc(ch.id)}" ${selChar && ch.id === selChar.id ? 'selected' : ''}>${ch.rarity}★ ${esc(ch.name)} (${ch.elements.join('/')})</option>`
      ).join('');

    const charQuickSlotsHtml = selCharOfficial
      ? D.SLOT_ORDER.map((slot) => {
          const eqId = selCharOfficial.slots[slot];
          const active = state.compareItems.includes(eqId);
          return `
            <button type="button" class="char-pick-btn ${active ? 'selected' : ''}" data-action="toggle-compare-item" data-eq="${esc(eqId)}">
              <span>[${D.SLOTS[slot].short}] ${esc(eqId)}</span>
            </button>
          `;
        }).join('')
      : `<span class="search-item-meta">选择一名角色后，可在此快速勾选其 5 件推荐装备。</span>`;

    // 自由装备列表筛选
    const freeEquipList = D.EQUIPMENTS.filter((eq) => {
      if (ui.compareFilterSet !== 'all') {
        if (ui.compareFilterSet === 'weapon' && eq.slot !== 'weapon') return false;
        if (ui.compareFilterSet !== 'weapon' && eq.setId !== ui.compareFilterSet) return false;
      }
      if (ui.compareFilterSlot !== 'all' && eq.slot !== ui.compareFilterSlot) return false;
      if (ui.compareSearch) {
        const q = ui.compareSearch.trim().toLowerCase();
        const setName = eq.setId ? D.SET_MAP[eq.setId].name : '';
        if (!eq.name.toLowerCase().includes(q) && !setName.toLowerCase().includes(q) && !(eq.element || '').includes(q)) return false;
      }
      return true;
    });

    const freeEquipBtns = freeEquipList
      .slice(0, 60)
      .map((eq) => {
        const active = state.compareItems.includes(eq.id);
        return `
          <button type="button" class="char-pick-btn ${active ? 'selected' : ''}" data-action="toggle-compare-item" data-eq="${esc(eq.id)}">
            <span class="star-dot s${eq.rarity}">●</span>
            <span>${esc(eq.name)}</span>
            ${eq.element ? `<small style="opacity:0.8">(${eq.element})</small>` : ''}
          </button>
        `;
      })
      .join('');

    const selectedBarHtml =
      state.compareItems.length === 0
        ? `<span class="search-item-meta">请从左侧点选 1 件或多件目标装备，立即对比全部掉落副本的概率与顺带副产物。</span>`
        : state.compareItems
            .map(
              (eqId) => `
              <span class="chip chip-r${D.EQUIP_MAP[eqId].rarity}" style="padding:3px 8px;gap:6px;">
                <span>[${D.SLOTS[D.EQUIP_MAP[eqId].slot].short}] ${esc(eqId)}</span>
                <button type="button" style="border:none;background:transparent;padding:0;font-weight:700;" data-action="toggle-compare-item" data-eq="${esc(eqId)}">×</button>
              </span>
            `
            )
            .join('') +
          `<button type="button" class="btn btn-sm btn-ghost" data-action="clear-compare-items">清空</button>`;

    const resultCardsHtml =
      comp.results.length === 0
        ? `<div class="empty-state"><h3>尚未选定比对目标</h3><p>例如试着选一把跨副本金色武器（如 <code>旷野烈阳</code>、<code>古木之谕</code>、<code>潮汐圣典</code>、<code>辉光裂痕</code>）或任意一件金色耳环/戒指，看看不同副本的掉率差和副产物差异！</p></div>`
        : `<div class="dungeon-plan-grid">${comp.results
            .map((r) => renderDungeonEvalCard(r, diff, { showMarkDone: false, badges: r.badges, maxByproducts: 10 }))
            .join('')}</div>`;

    return `
      <div class="page-header">
        <div class="page-title-block">
          <h1 class="page-title">单件比对与副产物透视</h1>
          <p class="page-desc">查看同一件（或几件）装备在装备本、常规危机讨伐、突发危机讨伐中的精确掉率对比，并一眼看穿每个副本顺带能出哪些其他角色的推荐装备。</p>
        </div>
        <div class="toolbar">
          <label class="toggle-chip ${state.boxOnlyByproduct ? 'active' : ''}">
            <input type="checkbox" ${state.boxOnlyByproduct ? 'checked' : ''} data-action="toggle-field" data-field="boxOnlyByproduct" />
            <span>副产物仅看我的Box</span>
          </label>
          <label class="toggle-chip ${state.include4StarInByproduct ? 'active' : ''}">
            <input type="checkbox" ${state.include4StarInByproduct ? 'checked' : ''} data-action="toggle-field" data-field="include4StarInByproduct" />
            <span>展开紫装副产物</span>
          </label>
          <label class="toggle-chip ${state.showGraduatedInByproduct ? 'active' : ''}">
            <input type="checkbox" ${state.showGraduatedInByproduct ? 'checked' : ''} data-action="toggle-field" data-field="showGraduatedInByproduct" />
            <span>副产物显示已毕业</span>
          </label>
        </div>
      </div>

      <div class="compare-picker-panel">
        <aside style="display:flex;flex-direction:column;gap:12px;">
          <section class="paper-card accent-stripe-blue">
            <div class="paper-card-hd">
              <h2 class="paper-card-title">按角色快速选件</h2>
            </div>
            <div class="paper-card-bd" style="display:flex;flex-direction:column;gap:8px;">
              <select class="build-select" style="height:30px;" data-action="set-compare-char">${charOptions}</select>
              <div style="display:flex;flex-wrap:wrap;gap:6px;">${charQuickSlotsHtml}</div>
              ${
                selChar
                  ? `<div style="display:flex;gap:6px;">
                      <button type="button" class="btn btn-sm btn-primary" data-action="compare-load-char-all" data-char="${esc(selChar.id)}">全选该角色5件</button>
                      <button type="button" class="btn btn-sm" data-action="compare-load-char-acc" data-char="${esc(selChar.id)}">只选耳环+戒指</button>
                    </div>`
                  : ''
              }
            </div>
          </section>

          <section class="paper-card">
            <div class="paper-card-hd">
              <h2 class="paper-card-title">自由挑选任意装备</h2>
            </div>
            <div class="paper-card-bd" style="display:flex;flex-direction:column;gap:8px;">
              <input type="text" class="search-input" style="padding-left:10px;height:30px;" placeholder="搜装备名 / 套装 / 元素…" value="${esc(ui.compareSearch)}" data-action="compare-search-input" />
              <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;">
                <select class="build-select" data-action="compare-filter-set">
                  <option value="all">全部套装/武器</option>
                  <option value="weapon" ${ui.compareFilterSet === 'weapon' ? 'selected' : ''}>仅武器</option>
                  ${D.SETS.map((s) => `<option value="${s.id}" ${ui.compareFilterSet === s.id ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}
                </select>
                <select class="build-select" data-action="compare-filter-slot">
                  <option value="all">全部部位</option>
                  ${D.SLOT_ORDER.map((sl) => `<option value="${sl}" ${ui.compareFilterSlot === sl ? 'selected' : ''}>${D.SLOTS[sl].name}</option>`).join('')}
                </select>
              </div>
              <div class="char-selector-grid" style="max-height:280px;">${freeEquipBtns}</div>
            </div>
          </section>
        </aside>

        <div>
          <div class="selected-target-bar">
            <strong style="font-size:12px;">当前比对目标 (${state.compareItems.length})：</strong>
            ${selectedBarHtml}
          </div>
          ${resultCardsHtml}
        </div>
      </div>
    `;
  }

  // =========================================================================
  // 视图 03：角色图鉴与配装（基础功能 + Box 管理）
  // =========================================================================

  function renderCharactersView(state) {
    const boxSet = new Set(state.boxChars || []);
    const selectedSet = new Set(state.selectedChars || []);

    const list = D.CHARACTERS.filter((ch) => {
      if (ui.charFilterRarity !== 'all' && String(ch.rarity) !== ui.charFilterRarity) return false;
      if (ui.charFilterRole !== 'all' && ch.role !== ui.charFilterRole) return false;
      if (ui.charFilterElement !== 'all' && !ch.elements.includes(ui.charFilterElement)) return false;
      if (ui.charFilterBoxOnly && !boxSet.has(ch.id)) return false;
      if (ui.charSearch) {
        const q = ui.charSearch.trim().toLowerCase();
        if (!ch.name.toLowerCase().includes(q)) return false;
      }
      return true;
    });

    const cardsHtml = list
      .map((ch) => {
        const inBox = boxSet.has(ch.id);
        const inPlan = selectedSet.has(ch.id);
        const official = ch.builds[0];
        const cs = state.charState[ch.id];
        const ownedCount = cs ? D.SLOT_ORDER.filter((sl) => E.getSlotCopiesNeeded(cs, sl, state.starMode) <= 0).length : 0;

        return `
          <article class="char-card r${ch.rarity}">
            <div class="char-card-hd">
              <div class="char-card-ident">
                ${renderCharAvatar(ch, { clickable: true })}
                <div class="char-card-meta">
                  <div class="char-card-name">
                    <span>${esc(ch.name)}</span>
                    <span class="chip chip-r${ch.rarity}">${ch.rarity}★</span>
                    ${inBox ? `<span class="chip chip-box">Box</span>` : ''}
                  </div>
                  <div class="dungeon-sub char-card-sub">
                    ${ch.elements.map(renderElChip).join('')}
                    <span>${esc(ch.role)}</span>
                  </div>
                </div>
              </div>
              <button type="button" class="chip char-owned-chip char-owned-btn num ${ownedCount === 5 ? 'chip-ok' : ''}" data-action="edit-char-progress" data-char="${esc(ch.id)}" title="点击编辑 ${esc(ch.name)} 已刷好的装备部位">${ownedCount}/5</button>
            </div>

            <div class="char-card-bd">
              <div style="display:flex;align-items:center;justify-content:space-between;font-size:12px;">
                <span style="color:var(--muted)">官方金装：<strong>${esc(official.setNote)}</strong></span>
              </div>
              <div class="char-mini-slots">
                <div class="char-mini-slot-row char-mini-slot-row-single">
                  ${renderEquipPill(official.slots.weapon)}
                </div>
                <div class="char-mini-slot-row char-mini-slot-row-pair">
                  ${renderEquipPill(official.slots.top)}
                  ${renderEquipPill(official.slots.bottom)}
                </div>
                <div class="char-mini-slot-row char-mini-slot-row-pair">
                  ${renderEquipPill(official.slots.earring)}
                  ${renderEquipPill(official.slots.ring)}
                </div>
              </div>
            </div>

            <div class="char-card-ft">
              <div style="display:flex;gap:5px;">
                <button type="button" class="btn btn-sm ${inBox ? 'btn-primary' : ''}" data-action="toggle-box-char" data-char="${esc(ch.id)}">${inBox ? '★ 已在Box' : '☆ 加Box'}</button>
                <button type="button" class="btn btn-sm ${inPlan ? 'btn-ok' : ''}" data-action="toggle-select-char" data-char="${esc(ch.id)}">${inPlan ? '✓ 待刷中' : '+ 待刷'}</button>
              </div>
              <button type="button" class="btn btn-sm" data-action="inspect-char" data-char="${esc(ch.id)}">全部配装 →</button>
            </div>
          </article>
        `;
      })
      .join('');

    return `
      <div class="page-header">
        <div class="page-title-block">
          <h1 class="page-title">公测全角色图鉴与推荐装备（23 名）</h1>
          <p class="page-desc">收录 2026-11-26 公测首发及 12-17 源千代全部已实装角色。标记「我的 Box」后，规划器与比对页的副产物将自动为你高亮这些角色！</p>
        </div>
        <div class="toolbar">
          <input type="text" class="search-input" style="width:180px;padding-left:10px;height:30px;" placeholder="搜索角色名…" value="${esc(ui.charSearch)}" data-action="char-search-input" />
          <div class="segmented">
            <button type="button" class="${ui.charFilterRarity === 'all' ? 'active' : ''}" data-action="set-char-rarity" data-val="all">全部</button>
            <button type="button" class="${ui.charFilterRarity === '5' ? 'active' : ''}" data-action="set-char-rarity" data-val="5">5★</button>
            <button type="button" class="${ui.charFilterRarity === '4' ? 'active' : ''}" data-action="set-char-rarity" data-val="4">4★</button>
          </div>
          <select class="build-select" style="width:auto;height:30px;" data-action="set-char-role">
            <option value="all">全部职业</option>
            ${D.ROLES.map((r) => `<option value="${r}" ${ui.charFilterRole === r ? 'selected' : ''}>${r}</option>`).join('')}
          </select>
          <select class="build-select" style="width:auto;height:30px;" data-action="set-char-el">
            <option value="all">全部元素</option>
            ${Object.keys(D.ELEMENTS).map((el) => `<option value="${el}" ${ui.charFilterElement === el ? 'selected' : ''}>${el}</option>`).join('')}
          </select>
          <label class="toggle-chip ${ui.charFilterBoxOnly ? 'active' : ''}">
            <input type="checkbox" ${ui.charFilterBoxOnly ? 'checked' : ''} data-action="toggle-char-box-only" />
            <span>仅看Box (${state.boxChars.length})</span>
          </label>
        </div>
      </div>

      <div class="char-grid">
        ${cardsHtml || `<div class="empty-state" style="grid-column:1/-1;"><h3>没有符合筛选条件的角色</h3></div>`}
      </div>
    `;
  }

  // =========================================================================
  // 视图 04：副本与装备反查（装备反查 / 副本总表 / 套装与升星锻造速查）
  // =========================================================================

  function renderArchiveView(state) {
    const sub = state.archiveSubTab || 'equip';
    const boxSet = new Set(state.boxChars || []);
    const diff = state.difficulty;
    let bodyHtml = '';

    if (sub === 'equip') {
      const list = D.EQUIPMENTS.filter((eq) => {
        if (ui.archEqRarity !== 'all' && String(eq.rarity) !== ui.archEqRarity) return false;
        if (ui.archEqSlot !== 'all' && eq.slot !== ui.archEqSlot) return false;
        if (ui.archEqSet !== 'all') {
          if (ui.archEqSet === 'none' && eq.setId !== null) return false;
          if (ui.archEqSet !== 'none' && eq.setId !== ui.archEqSet) return false;
        }
        if (ui.archEqEl !== 'all' && eq.element !== ui.archEqEl) return false;
        if (ui.archEqSearch) {
          const q = ui.archEqSearch.trim().toLowerCase();
          const setName = eq.setId ? D.SET_MAP[eq.setId].name : '';
          if (!eq.name.toLowerCase().includes(q) && !setName.toLowerCase().includes(q) && !eq.mainStat.toLowerCase().includes(q)) return false;
        }
        return true;
      });

      const cardsHtml = list
        .map((eq) => {
          const users = E.getEquipUsageWithBox(eq.id, boxSet);
          const dropDungeons = D.DUNGEONS.filter((d) => d.drops[eq.id] && d.type !== 'sudden');
          const setObj = eq.setId ? D.SET_MAP[eq.setId] : null;
          return `
            <article class="equip-card r${eq.rarity}">
              <div class="equip-card-hd">
                ${renderEquipIcon(eq, { clickable: true })}
                <div class="equip-card-head-main">
                  <div class="equip-card-title-row">
                    <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;min-width:0;">
                      <strong style="font-size:14px;">${esc(eq.name)}</strong>
                      <span class="chip chip-r${eq.rarity}">${equipRarityLabel(eq.rarity)} ${D.SLOTS[eq.slot].name}</span>
                      ${eq.element ? renderElChip(eq.element) : ''}
                    </div>
                    ${setObj ? `<span class="chip" style="flex-shrink:0;">${esc(setObj.name)}</span>` : ''}
                  </div>
                  <div class="search-item-meta" style="margin-top:4px;">主属性：${esc(eq.mainStat)}</div>
                </div>
              </div>
              <div style="font-size:12px;">
                <span style="color:var(--muted)">适用角色：</span>
                ${
                  users.length === 0
                    ? `<span class="search-item-meta">暂无收录推荐角色</span>`
                    : users
                        .map(
                          (u) =>
                            `<button type="button" class="user-pill ${u.inBox ? 'in-box' : ''}" style="margin:2px 3px 0 0;" data-action="inspect-char" data-char="${esc(u.charId)}">${u.inBox ? '★' : ''}${esc(u.charName)}<small>·${u.tags.join('/')}</small></button>`
                        )
                        .join('')
                }
              </div>
              <div style="font-size:12px;color:var(--muted);">
                掉落副本：${dropDungeons
                  .map((d) => `<button type="button" class="slot-eq-btn" style="font-size:12px;margin-right:6px;" data-action="inspect-dungeon" data-dungeon="${esc(d.id)}">${esc(dungeonDisplayName(d, diff))}(${d.type === 'equip' ? '体力' : '危机'})</button>`)
                  .join('')}
              </div>
              <div style="display:flex;gap:6px;margin-top:auto;padding-top:4px;">
                <button type="button" class="btn btn-sm" data-action="inspect-equip" data-eq="${esc(eq.id)}">精确掉率详情</button>
                <button type="button" class="btn btn-sm btn-primary" data-action="send-equip-to-compare" data-eq="${esc(eq.id)}">+ 加入比对</button>
              </div>
            </article>
          `;
        })
        .join('');

      bodyHtml = `
        <div class="paper-card" style="margin-bottom:14px;">
          <div class="paper-card-bd toolbar">
            <input type="text" class="search-input" style="width:210px;padding-left:10px;height:30px;" placeholder="搜装备名 / 套装 / 主属性…" value="${esc(ui.archEqSearch)}" data-action="arch-eq-search" />
            <div class="segmented">
              <button type="button" class="${ui.archEqRarity === '5' ? 'active' : ''}" data-action="set-arch-rarity" data-val="5">金色 (96)</button>
              <button type="button" class="${ui.archEqRarity === '4' ? 'active' : ''}" data-action="set-arch-rarity" data-val="4">紫色 (26)</button>
              <button type="button" class="${ui.archEqRarity === 'all' ? 'active' : ''}" data-action="set-arch-rarity" data-val="all">全部 (122)</button>
            </div>
            <select class="build-select" style="width:auto;height:30px;" data-action="set-arch-slot">
              <option value="all">全部部位</option>
              ${D.SLOT_ORDER.map((sl) => `<option value="${sl}" ${ui.archEqSlot === sl ? 'selected' : ''}>${D.SLOTS[sl].name}</option>`).join('')}
            </select>
            <select class="build-select" style="width:auto;height:30px;" data-action="set-arch-set">
              <option value="all">全部套装</option>
              <option value="none" ${ui.archEqSet === 'none' ? 'selected' : ''}>无套装（武器）</option>
              ${D.SETS.map((s) => `<option value="${s.id}" ${ui.archEqSet === s.id ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}
            </select>
            <select class="build-select" style="width:auto;height:30px;" data-action="set-arch-el">
              <option value="all">全部元素</option>
              ${Object.keys(D.ELEMENTS).map((el) => `<option value="${el}" ${ui.archEqEl === el ? 'selected' : ''}>${el}</option>`).join('')}
            </select>
            <span class="search-item-meta">共 ${list.length} 件</span>
          </div>
        </div>
        <div class="equip-grid">${cardsHtml}</div>
      `;
    } else if (sub === 'dungeon') {
      const pairRows = D.BASE_PAIRS.map((p) => {
        const eqD = D.DUNGEON_MAP['eq_' + p.pairId];
        const crD = D.DUNGEON_MAP['cr_' + p.pairId];
        const topSet = D.SET_MAP[D.EQUIP_MAP[p.top5].setId].name;
        const botSet = D.SET_MAP[D.EQUIP_MAP[p.bottom5].setId].name;
        return `
          <tr>
            <td>
              <button type="button" class="slot-eq-btn" style="font-size:13.5px;" data-action="inspect-dungeon" data-dungeon="${eqD.id}">${esc(p.equipName)}</button>
              <div class="search-item-meta">体力 ×40 · 难度Ⅳ/Ⅴ</div>
            </td>
            <td>
              <button type="button" class="slot-eq-btn" style="font-size:13.5px;" data-action="inspect-dungeon" data-dungeon="${crD.id}">${esc(diff === 'lv80' ? p.crisisLv80 : p.crisisLv70)}</button>
              <div class="search-item-meta">首领：${esc(p.boss)} · 晶钥石 ×1（无上下装）</div>
            </td>
            <td>
              <div style="margin-bottom:4px;display:flex;align-items:center;gap:4px;flex-wrap:wrap;"><span class="chip">${esc(topSet)}</span> ${renderEquipPill(p.top5, { showIcon: true })}</div>
              <div style="display:flex;flex-wrap:wrap;gap:4px;">${p.rings5.map((id) => renderEquipPill(id, { showIcon: true })).join('')}</div>
            </td>
            <td>
              <div style="margin-bottom:4px;display:flex;align-items:center;gap:4px;flex-wrap:wrap;"><span class="chip">${esc(botSet)}</span> ${renderEquipPill(p.bottom5, { showIcon: true })}</div>
              <div style="display:flex;flex-wrap:wrap;gap:4px;">${p.earrings5.map((id) => renderEquipPill(id, { showIcon: true })).join('')}</div>
            </td>
            <td>
              <div style="display:flex;flex-wrap:wrap;gap:4px;">${p.weapons5.map((id) => renderEquipPill(id, { showIcon: true })).join('')}</div>
            </td>
          </tr>
        `;
      }).join('');

      bodyHtml = `
        <div class="paper-card accent-stripe-green" style="margin-bottom:16px;">
          <div class="paper-card-hd">
            <h2 class="paper-card-title">10 组装备副本 &amp; 常规危机讨伐对照总表（${diff === 'lv80' ? 'Lv.80 满级档' : 'Lv.70 次级档'}）</h2>
            <span class="search-item-meta">点击副本名查看全部掉落与角色副产物</span>
          </div>
          <div class="data-table-wrap" style="border:none;">
            <table class="data-table">
              <thead>
                <tr>
                  <th>装备副本（体力×40）</th>
                  <th>对应常规危机讨伐（晶钥石×1）</th>
                  <th>金色上装 &amp; 戒指</th>
                  <th>金色下装 &amp; 耳环</th>
                  <th>金色武器（两本同率）</th>
                </tr>
              </thead>
              <tbody>${pairRows}</tbody>
            </table>
          </div>
        </div>

        <div class="paper-card">
          <div class="paper-card-hd">
            <h2 class="paper-card-title">2 组突发危机讨伐（异辉晶钥石 ×1 · 全部位大混池）</h2>
          </div>
          <div class="paper-card-bd sudden-compare-grid">
            ${D.DUNGEONS.filter((d) => d.type === 'sudden')
              .map(
                (d) => `
              <div class="sudden-card">
                <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
                  <strong>${esc(dungeonDisplayName(d, diff))}</strong>
                  <button type="button" class="btn btn-sm" data-action="inspect-dungeon" data-dungeon="${esc(d.id)}">查看完整46件掉落</button>
                </div>
                <div class="search-item-meta">${esc(d.subName)}</div>
                <div class="search-item-meta" style="margin-top:4px;">Lv.80 单件金色饰品期望 <strong>0.0352</strong>（Slot1 2.67%）· 单把金色武器期望 <strong>0.033</strong></div>
              </div>
            `
              )
              .join('')}
          </div>
        </div>
      `;
    } else {
      // 套装图鉴 + 升星同名 + 锻造铺概率参考
      const setsHtml = D.SETS.map((s) => {
        const items5 = D.EQUIPMENTS.filter((e) => e.setId === s.id && e.rarity === 5);
        const items4 = D.EQUIPMENTS.filter((e) => e.setId === s.id && e.rarity === 4);
        return `
          <article class="paper-card">
            <div class="paper-card-hd">
              <h3 class="paper-card-title">
                <span>${esc(s.name)}</span>
                ${s.tags.map((t) => `<span class="chip">${esc(t)}</span>`).join('')}
              </h3>
              ${s.has4Star ? `<span class="chip chip-r4">含紫装过渡版</span>` : `<span class="chip chip-r5">仅金装</span>`}
            </div>
            <div class="paper-card-bd" style="display:flex;flex-direction:column;gap:8px;">
              <div style="font-size:12.5px;"><strong>2件套：</strong>${esc(s.pc2)}</div>
              <div style="font-size:12.5px;"><strong>4件套：</strong>${esc(s.pc4)}</div>
              <div>
                <div class="subsec-label"><span>金色全部件（${items5.length} 件）</span></div>
                <div style="display:flex;flex-wrap:wrap;gap:4px;">${items5.map((e) => renderEquipPill(e.id, { showIcon: true })).join('')}</div>
              </div>
              ${
                items4.length > 0
                  ? `<div><div class="subsec-label"><span>紫色通用过渡件（4 件）</span></div><div style="display:flex;flex-wrap:wrap;gap:4px;">${items4.map((e) => renderEquipPill(e.id, { showIcon: true })).join('')}</div></div>`
                  : ''
              }
            </div>
          </article>
        `;
      }).join('');

      bodyHtml = `
        <div class="sets-grid" style="margin-bottom:18px;">${setsHtml}</div>

        <div class="dual-track-grid">
          <section class="paper-card accent-stripe-gold">
            <div class="paper-card-hd">
              <h2 class="paper-card-title">金色装备升星同名消耗表（满星共需 16 件）</h2>
            </div>
            <div class="data-table-wrap" style="border:none;">
              <table class="data-table">
                <thead>
                  <tr><th>阶段</th><th>本阶需同名</th><th>含本体累计</th><th>本阶尤尼</th><th>累计尤尼</th></tr>
                </thead>
                <tbody>
                  ${D.STAR_UP_COSTS.map(
                    (c) => `
                    <tr>
                      <td><strong>${esc(c.label)}</strong></td>
                      <td class="num">${c.star === 0 ? '1（本体）' : '×' + c.addCopies}</td>
                      <td class="num"><strong>${c.totalCopies} 件</strong></td>
                      <td class="num">${c.addUni.toLocaleString()}</td>
                      <td class="num">${c.totalUni.toLocaleString()}</td>
                    </tr>
                  `
                  ).join('')}
                </tbody>
              </table>
            </div>
          </section>

          <section class="paper-card accent-stripe-amber">
            <div class="paper-card-hd">
              <h2 class="paper-card-title">家园锻造铺「织造图谱」定向锻造品阶概率</h2>
            </div>
            <div class="data-table-wrap" style="border:none;">
              <table class="data-table">
                <thead>
                  <tr><th>派驻奇波评分</th><th>新手</th><th>进阶</th><th>精良</th><th>史诗</th><th>传奇</th></tr>
                </thead>
                <tbody>
                  ${D.FORGE_RATES.map(
                    (f) => `
                    <tr>
                      <td><strong>${esc(f.score)}</strong></td>
                      <td class="num">${f.novice.toFixed(2)}%</td>
                      <td class="num">${f.advanced.toFixed(2)}%</td>
                      <td class="num">${f.fine.toFixed(2)}%</td>
                      <td class="num">${f.epic.toFixed(2)}%</td>
                      <td class="num" style="color:var(--mark-gold);font-weight:700;">${f.legendary.toFixed(2)}%</td>
                    </tr>
                  `
                  ).join('')}
                </tbody>
              </table>
            </div>
            <div style="padding:10px 12px;font-size:12px;color:var(--muted);border-top:1px solid var(--line);">
              普通无图谱随机锻造遵循装备本难度Ⅳ的 16% 出金池：上/下装 4%、武器 1.6%、2件饰品 1.2%、3件饰品 0.8%、4件饰品 0.6%。80 分奇波为高性价比拐点（新手品阶降至 0.09%）。
            </div>
          </section>
        </div>
      `;
    }

    return `
      <div class="page-header">
        <div class="page-title-block">
          <h1 class="page-title">副本与装备双向反查档案</h1>
          <p class="page-desc">刷出某件金装不知道给谁用？在这里反查全部适用角色与精确掉率；或查阅完整 10 组副本总表、套装效果与升星/锻造数据。</p>
        </div>
        <div class="segmented">
          <button type="button" class="${sub === 'equip' ? 'active' : ''}" data-action="set-field" data-field="archiveSubTab" data-val="equip">装备反查（给谁用）</button>
          <button type="button" class="${sub === 'dungeon' ? 'active' : ''}" data-action="set-field" data-field="archiveSubTab" data-val="dungeon">副本掉落总表</button>
          <button type="button" class="${sub === 'sets' ? 'active' : ''}" data-action="set-field" data-field="archiveSubTab" data-val="sets">套装 &amp; 升星/锻造速查</button>
        </div>
      </div>
      ${bodyHtml}
    `;
  }

  // =========================================================================
  // 弹窗系统（角色详情 / 装备反查 / 副本全表 / 自定义选装 / 存档管理）
  // =========================================================================

  let currentModal = null;
  let modalHistory = [];

  function openModal(titleHtml, bodyHtml, entry, opts) {
    const o = opts || {};
    if (o.resetHistory || elModalBackdrop.hidden) {
      modalHistory = [];
    } else if (currentModal && !o.replace && !o.fromBack) {
      const sameTarget =
        entry &&
        currentModal.type === entry.type &&
        JSON.stringify(currentModal.args) === JSON.stringify(entry.args);
      if (!sameTarget) {
        modalHistory.push({
          ...currentModal,
          scrollTop: elModalBody.scrollTop
        });
      }
    }

    const prevScrollTop = o.replace ? elModalBody.scrollTop : o.fromBack ? o.scrollTop || 0 : 0;
    currentModal = entry || null;

    const prev = modalHistory.length > 0 ? modalHistory[modalHistory.length - 1] : null;
    const backBtnHtml = prev
      ? `<button type="button" class="btn btn-sm modal-back-btn" data-action="modal-back" title="返回「${esc(prev.label || '上一页')}」">← 返回${prev.label ? ` · ${esc(prev.label)}` : ''}</button>`
      : '';

    elModalTitleWrap.innerHTML = `<div class="modal-title-row">${backBtnHtml}<div class="modal-title-main">${titleHtml}</div></div>`;
    elModalBody.innerHTML = bodyHtml;
    elModalBackdrop.hidden = false;
    elModalBody.scrollTop = prevScrollTop;
  }

  function closeModal() {
    elModalBackdrop.hidden = true;
    currentModal = null;
    modalHistory = [];
  }

  function goModalBack() {
    if (modalHistory.length === 0) return;
    const prev = modalHistory.pop();
    const opts = { fromBack: true, scrollTop: prev.scrollTop || 0 };
    if (prev.type === 'char') openCharModal(prev.args[0], opts);
    else if (prev.type === 'char-progress') openCharProgressModal(prev.args[0], opts);
    else if (prev.type === 'equip') openEquipModal(prev.args[0], opts);
    else if (prev.type === 'dungeon') openDungeonModal(prev.args[0], opts);
    else if (prev.type === 'slot') openSlotPickerModal(prev.args[0], prev.args[1], opts);
    else if (prev.type === 'save') openSaveModal(opts);
  }

  function openCharModal(charId, opts) {
    const ch = D.CHAR_MAP[charId];
    if (!ch) return;
    const state = S.getState();
    const inBox = state.boxChars.includes(charId);
    const inPlan = state.selectedChars.includes(charId);
    const cs = S.ensureCharState(charId);

    const titleHtml = `
      <div class="char-modal-title">
        ${renderCharAvatar(ch, { size: 'md' })}
        <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;min-width:0;">
          <h2 class="modal-title">${esc(ch.name)}</h2>
          <span class="chip chip-r${ch.rarity}">${ch.rarity}★</span>
          ${ch.elements.map(renderElChip).join('')}
          <span class="chip">${esc(ch.role)}</span>
          <span class="search-item-meta">${esc(ch.release)}</span>
        </div>
      </div>
    `;

    const buildsHtml = ch.builds
      .map((b) => {
        const isCurrent = cs.buildId === b.id;
        return `
          <div class="paper-card" style="${isCurrent ? 'border-color:var(--mark-gold);' : ''}">
            <div class="paper-card-hd">
              <div>
                <strong>${esc(b.label)}</strong>
                <span class="chip" style="margin-left:6px;">${esc(b.source)}</span>
                <div class="search-item-meta">${esc(b.setNote)}</div>
              </div>
              <button type="button" class="btn btn-sm ${isCurrent ? 'btn-ok' : 'btn-primary'}" data-action="modal-apply-build" data-char="${esc(charId)}" data-build="${esc(b.id)}">
                ${isCurrent ? '✓ 当前采用方案' : '在规划器中使用此方案'}
              </button>
            </div>
            <div class="paper-card-bd" style="display:flex;flex-direction:column;gap:6px;">
              ${D.SLOT_ORDER.map((sl) => {
                const eqId = b.slots[sl];
                const eq = D.EQUIP_MAP[eqId];
                const eqDungeons = D.DUNGEONS.filter((d) => d.drops[eqId] && d.type === 'equip');
                const crDungeons = D.DUNGEONS.filter((d) => d.drops[eqId] && d.type === 'crisis');
                return `
                  <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;padding:5px 8px;background:var(--panel-soft);border-radius:3px;">
                    <div style="display:flex;align-items:center;gap:6px;">
                      ${renderEquipPill(eqId, { showSet: true })}
                      <span class="search-item-meta">${eq ? esc(eq.mainStat) : ''}</span>
                    </div>
                    <div style="font-size:11.5px;color:var(--muted);">
                      ${eqDungeons.map((d) => `<span class="chip chip-equip">${esc(d.name)}</span>`).join(' ')}
                      ${crDungeons.map((d) => `<span class="chip chip-crisis">${esc(dungeonDisplayName(d, state.difficulty))}</span>`).join(' ')}
                    </div>
                  </div>
                `;
              }).join('')}
            </div>
          </div>
        `;
      })
      .join('');

    const ownedCount = D.SLOT_ORDER.filter((sl) => E.getSlotCopiesNeeded(cs, sl, state.starMode) <= 0).length;

    const bodyHtml = `
      <div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;justify-content:space-between;">
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <button type="button" class="btn ${inBox ? 'btn-primary' : ''}" data-action="modal-toggle-box" data-char="${esc(charId)}">${inBox ? '★ 已在我的 Box' : '☆ 加入我的 Box'}</button>
          <button type="button" class="btn ${inPlan ? 'btn-ok' : ''}" data-action="modal-toggle-plan" data-char="${esc(charId)}">${inPlan ? '✓ 已在待刷清单' : '+ 加入待刷清单'}</button>
          <button type="button" class="btn" data-action="edit-char-progress" data-char="${esc(charId)}">进度编辑 (${ownedCount}/5)</button>
          <button type="button" class="btn" data-action="send-char-to-compare" data-char="${esc(charId)}">去单件比对查这套掉率 →</button>
        </div>
      </div>
      ${buildsHtml}
    `;

    openModal(titleHtml, bodyHtml, { type: 'char', args: [charId], label: ch.name }, opts);
  }

  function openCharProgressModal(charId, opts) {
    const ch = D.CHAR_MAP[charId];
    if (!ch) return;
    const state = S.getState();
    const cs = (state.charState && state.charState[charId]) || null;
    const curBuildId = (cs && cs.buildId) || 'official';
    const baseBuild = ch.builds.find((b) => b.id === curBuildId) || ch.builds[0];
    const effSlots = E.getEffectiveCharSlots(charId, cs);
    const ownedCount = D.SLOT_ORDER.filter((sl) => E.getSlotCopiesNeeded(cs, sl, state.starMode) <= 0).length;

    const titleHtml = `
      <div class="char-modal-title">
        ${renderCharAvatar(ch, { size: 'md' })}
        <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;min-width:0;">
          <h2 class="modal-title">${esc(ch.name)} · 刷取进度编辑</h2>
          <span class="chip chip-r${ch.rarity}">${ch.rarity}★</span>
          ${ch.elements.map(renderElChip).join('')}
          <span class="chip num ${ownedCount === 5 ? 'chip-ok' : ''}">${ownedCount}/5 已刷好</span>
        </div>
      </div>
    `;

    const buildOpts = ch.builds
      .map((b) => `<option value="${esc(b.id)}" ${curBuildId === b.id ? 'selected' : ''}>${esc(b.label)}</option>`)
      .join('');

    const slotRowsHtml = D.SLOT_ORDER.map((slot) => {
      const eqId = effSlots[slot];
      const eq = D.EQUIP_MAP[eqId];
      const setObj = eq && eq.setId ? D.SET_MAP[eq.setId] : null;
      const baseEqId = baseBuild && baseBuild.slots[slot];
      const isCustom = Boolean(cs && cs.customSlots && cs.customSlots[slot] && cs.customSlots[slot] !== baseEqId);
      const copiesNeeded = E.getSlotCopiesNeeded(cs, slot, state.starMode);
      const isOwned = copiesNeeded <= 0;
      const st = (cs && cs.stars && cs.stars[slot]) || { cur: -1, target: 0 };

      const rightControls = state.starMode
        ? `
          <select class="star-select" data-action="set-star" data-char="${esc(charId)}" data-slot="${slot}" data-field="cur" title="当前星级">
            <option value="-1" ${st.cur === -1 ? 'selected' : ''}>未有</option>
            ${[0, 1, 2, 3, 4, 5, 6].map((n) => `<option value="${n}" ${st.cur === n ? 'selected' : ''}>★${n}</option>`).join('')}
          </select>
          <span class="search-item-meta">→</span>
          <select class="star-select" data-action="set-star" data-char="${esc(charId)}" data-slot="${slot}" data-field="target" title="目标星级">
            ${[0, 1, 2, 3, 4, 5, 6].map((n) => `<option value="${n}" ${st.target === n ? 'selected' : ''}>★${n}</option>`).join('')}
          </select>
          ${copiesNeeded > 0 ? `<span class="chip chip-warn num">缺${copiesNeeded}</span>` : `<span class="chip chip-ok">满</span>`}
        `
        : `
          <button type="button" class="btn btn-sm ${isOwned ? 'btn-ok' : ''}" data-action="toggle-slot-owned-btn" data-char="${esc(charId)}" data-slot="${slot}">
            ${isOwned ? '✓ 已刷好' : '未刷好'}
          </button>
        `;

      return `
        <div class="slot-row progress-slot-row ${isOwned ? 'owned' : ''}">
          <div class="slot-row-main">
            <input type="checkbox" class="slot-checkbox" ${isOwned ? 'checked' : ''} data-action="toggle-slot-owned" data-char="${esc(charId)}" data-slot="${slot}" aria-label="标记 ${esc(ch.name)} 的${D.SLOTS[slot].name}已刷好" />
            <span class="slot-label">${D.SLOTS[slot].short}</span>
            ${eq ? renderEquipIcon(eq, { size: 'sm', clickable: true }) : ''}
            <div class="progress-slot-info">
              <div class="progress-slot-name-row">
                <button type="button" class="slot-eq-btn" data-action="inspect-equip" data-eq="${esc(eqId)}" title="查看 ${eq ? esc(eq.name) : ''} 掉率详情">
                  ${eq ? esc(eq.name) : '未指定'}
                </button>
                ${eq && eq.element ? renderElChip(eq.element) : ''}
                ${setObj ? `<span class="chip" style="font-size:10.5px;padding:0 5px;">${esc(setObj.name)}</span>` : ''}
                ${isCustom ? `<span class="chip" style="font-size:10.5px;padding:0 4px;">自选</span>` : ''}
              </div>
              ${eq ? `<div class="search-item-meta">${esc(eq.mainStat)}</div>` : ''}
            </div>
          </div>
          <div class="slot-row-right">
            ${rightControls}
            <button type="button" class="btn btn-sm btn-ghost" data-action="open-slot-picker" data-char="${esc(charId)}" data-slot="${slot}" title="自定义替换此部位装备">换</button>
          </div>
        </div>
      `;
    }).join('');

    const bodyHtml = `
      <div class="progress-modal-toolbar">
        <div class="progress-modal-build">
          <span class="search-item-meta">当前配装</span>
          <select class="build-select" data-action="set-char-build" data-char="${esc(charId)}">${buildOpts}</select>
        </div>
        <div class="toolbar">
          <label class="toggle-chip ${state.starMode ? 'active' : ''}" title="按升星同名件数精细追踪">
            <input type="checkbox" ${state.starMode ? 'checked' : ''} data-action="toggle-field" data-field="starMode" />
            <span>升星模式</span>
          </label>
          <button type="button" class="btn btn-sm" data-action="char-owned-bulk" data-char="${esc(charId)}" data-val="false">全待刷</button>
          <button type="button" class="btn btn-sm btn-ok" data-action="char-owned-bulk" data-char="${esc(charId)}" data-val="true">全毕业</button>
        </div>
      </div>

      <section class="paper-card">
        <div class="slot-checklist">${slotRowsHtml}</div>
      </section>

      <div class="progress-modal-ft">
        <span class="search-item-meta">勾选即自动保存；未加入待刷清单也会同步更新图鉴进度，并在副产物透视中自动过滤已毕业部位。</span>
        <div style="display:flex;gap:8px;flex-shrink:0;">
          <button type="button" class="btn btn-sm" data-action="inspect-char" data-char="${esc(charId)}">查看全部配装 →</button>
          <button type="button" class="btn btn-sm btn-primary" data-action="close-modal">完成</button>
        </div>
      </div>
    `;

    openModal(titleHtml, bodyHtml, { type: 'char-progress', args: [charId], label: `${ch.name}·进度编辑` }, opts);
  }

  function openEquipModal(eqId, opts) {
    const eq = D.EQUIP_MAP[eqId];
    if (!eq) return;
    const state = S.getState();
    const diff = state.difficulty;
    const boxSet = new Set(state.boxChars || []);
    const setObj = eq.setId ? D.SET_MAP[eq.setId] : null;
    const users = E.getEquipUsageWithBox(eqId, boxSet);
    const dropSources = D.DUNGEONS.filter((d) => Boolean(d.drops[eqId]))
      .map((d) => ({ dungeon: d, prob: E.getDropProb(d, eqId, diff) }))
      .sort((a, b) => b.prob.expectedPerRun - a.prob.expectedPerRun);

    const titleHtml = `
      <div class="char-modal-title">
        ${renderEquipIcon(eq, { size: 'md' })}
        <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;min-width:0;">
          <h2 class="modal-title">${esc(eq.name)}</h2>
          <span class="chip chip-r${eq.rarity}">${equipRarityLabel(eq.rarity)} ${D.SLOTS[eq.slot].name}</span>
          ${eq.element ? renderElChip(eq.element) : ''}
          ${setObj ? `<span class="chip">${esc(setObj.name)}</span>` : `<span class="chip">无套装（武器）</span>`}
        </div>
      </div>
    `;

    const setHtml = setObj
      ? `
        <div class="paper-card">
          <div class="paper-card-bd" style="font-size:12.5px;display:flex;flex-direction:column;gap:4px;">
            <div><strong>所属套装：</strong>${esc(setObj.name)}</div>
            <div><strong>2件套：</strong>${esc(setObj.pc2)}</div>
            <div><strong>4件套：</strong>${esc(setObj.pc4)}</div>
          </div>
        </div>
      `
      : '';

    const usersHtml =
      users.length === 0
        ? `<span class="search-item-meta">当前公测 1.0 官方推荐表中暂未收录使用此件的角色。</span>`
        : users
            .map(
              (u) =>
                `<button type="button" class="user-pill ${u.inBox ? 'in-box' : ''}" style="padding:3px 8px;font-size:12px;" data-action="inspect-char" data-char="${esc(u.charId)}">${u.inBox ? '★ ' : ''}${esc(u.charName)}（${u.tags.join(' / ')}）</button>`
            )
            .join('');

    const dropRowsHtml = dropSources
      .map(
        ({ dungeon: d, prob }) => `
        <tr>
          <td>
            <button type="button" class="slot-eq-btn" data-action="inspect-dungeon" data-dungeon="${esc(d.id)}">${esc(dungeonDisplayName(d, diff))}</button>
            <div class="search-item-meta">${esc(d.subName)}</div>
          </td>
          <td>${dungeonTypeChip(d)}</td>
          <td class="num">${esc(renderSlotProbText(prob, diff))}</td>
          <td class="num" style="color:var(--mark-gold);font-weight:700;">${E.fmtNum(prob.expectedPerRun, 3)} 件/次</td>
          <td class="num">${E.fmtPct(prob.atLeastOneProb, 1)}（均 ${prob.expectedRunsForOne.toFixed(1)} 次）</td>
        </tr>
      `
      )
      .join('');

    const bodyHtml = `
      <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;">
        <div style="font-size:13px;"><strong>主属性：</strong>${esc(eq.mainStat)}</div>
        <button type="button" class="btn btn-primary" data-action="send-equip-to-compare" data-eq="${esc(eq.id)}">+ 加入「单件比对与副产物」</button>
      </div>
      ${setHtml}
      <div>
        <div class="subsec-label"><span>推荐此装备的角色（★ = 我的 Box）</span></div>
        <div style="display:flex;flex-wrap:wrap;gap:6px;">${usersHtml}</div>
      </div>
      <div>
        <div class="subsec-label"><span>全部掉落副本与精确概率（当前档位：${diff === 'lv80' ? 'Lv.80 满级档' : 'Lv.70 次级档'}）</span></div>
        <div class="data-table-wrap">
          <table class="data-table">
            <thead>
              <tr><th>副本</th><th>类型 / 消耗</th><th>各掉落位概率</th><th>单次期望</th><th>至少1件概率</th></tr>
            </thead>
            <tbody>${dropRowsHtml}</tbody>
          </table>
        </div>
      </div>
    `;

    openModal(titleHtml, bodyHtml, { type: 'equip', args: [eqId], label: eq.name }, opts);
  }

  function openDungeonModal(dungeonId, opts) {
    const d = D.DUNGEON_MAP[dungeonId];
    if (!d) return;
    const state = S.getState();
    const diff = state.difficulty;
    const boxSet = new Set(state.boxChars || []);
    const displayName = dungeonDisplayName(d, diff);

    const titleHtml = `
      <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
        <h2 class="modal-title">${esc(displayName)}</h2>
        ${dungeonTypeChip(d)}
      </div>
    `;

    const allDrops = Object.keys(d.drops)
      .map((eqId) => ({ eq: D.EQUIP_MAP[eqId], prob: E.getDropProb(d, eqId, diff), users: E.getEquipUsageWithBox(eqId, boxSet) }))
      .sort((a, b) => {
        if (b.eq.rarity !== a.eq.rarity) return b.eq.rarity - a.eq.rarity;
        return D.SLOTS[a.eq.slot].order - D.SLOTS[b.eq.slot].order;
      });

    const non5Count = allDrops.filter((item) => item.eq.rarity !== 5).length;
    const visibleDrops = ui.dungeonModalShowNon5 ? allDrops : allDrops.filter((item) => item.eq.rarity === 5);

    const rows = visibleDrops
      .map(
        ({ eq, prob, users }) => `
        <tr>
          <td class="col-drop-equip">${renderEquipPill(eq.id, { showSet: true, showIcon: true })}</td>
          <td class="num">${E.fmtNum(prob.expectedPerRun, 3)}</td>
          <td class="num" style="font-size:11.5px;color:var(--muted);">${esc(renderSlotProbText(prob, diff))}</td>
          <td>
            <div style="display:flex;flex-wrap:wrap;gap:4px;">
              ${
                users.length > 0
                  ? users
                      .map((u) => `<button type="button" class="user-pill ${u.inBox ? 'in-box' : ''}" data-action="inspect-char" data-char="${esc(u.charId)}">${u.inBox ? '★' : ''}${esc(u.charName)}</button>`)
                      .join('')
                  : '<span class="search-item-meta">-</span>'
              }
            </div>
          </td>
        </tr>
      `
      )
      .join('');

    const bodyHtml = `
      <div class="dungeon-modal-bar">
        <div class="search-item-meta">
          ${esc(d.subName)}${d.pairedName ? ` · 对应${d.type === 'equip' ? '常规危机讨伐' : '装备副本'}：<strong>${esc(d.pairedName)}</strong>` : ''}
          · 当前显示 <strong>${visibleDrops.length}</strong> / ${allDrops.length} 件
        </div>
        ${
          non5Count > 0
            ? `<label class="toggle-chip ${ui.dungeonModalShowNon5 ? 'active' : ''}">
                <input type="checkbox" ${ui.dungeonModalShowNon5 ? 'checked' : ''} data-action="toggle-dungeon-modal-non5" data-dungeon="${esc(d.id)}" />
                <span>显示非金色（${non5Count} 件）</span>
              </label>`
            : `<span class="chip">仅含金色掉落</span>`
        }
      </div>
      <div class="data-table-wrap">
        <table class="data-table dungeon-drop-table">
          <thead>
            <tr><th class="col-drop-equip">掉落装备</th><th>单次期望</th><th>各掉落位概率</th><th>适用角色（★ = 我的 Box）</th></tr>
          </thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
    `;

    openModal(titleHtml, bodyHtml, { type: 'dungeon', args: [dungeonId], label: displayName }, opts);
  }

  function openSlotPickerModal(charId, slot, opts) {
    const ch = D.CHAR_MAP[charId];
    if (!ch) return;
    const cs = S.ensureCharState(charId);
    const curEff = E.getEffectiveCharSlots(charId, cs)[slot];
    const candidates = D.EQUIPMENTS.filter((e) => e.slot === slot).sort((a, b) => b.rarity - a.rarity);

    const titleHtml = `<h2 class="modal-title">自定义替换 · ${esc(ch.name)} 的【${D.SLOTS[slot].name}】</h2>`;
    const bodyHtml = `
      <div style="display:flex;justify-content:space-between;align-items:center;">
        <span class="search-item-meta">当前选用：<strong>${esc(curEff)}</strong></span>
        <button type="button" class="btn btn-sm" data-action="clear-custom-slot" data-char="${esc(charId)}" data-slot="${slot}">恢复预设推荐</button>
      </div>
      <div class="equip-grid" style="grid-template-columns:repeat(auto-fill,minmax(220px,1fr));">
        ${candidates
          .map((eq) => {
            const setObj = eq.setId ? D.SET_MAP[eq.setId] : null;
            const active = eq.id === curEff;
            return `
              <button type="button" class="equip-card r${eq.rarity}" style="text-align:left;${active ? 'outline:2px solid var(--focus);' : ''}" data-action="pick-custom-slot" data-char="${esc(charId)}" data-slot="${slot}" data-eq="${esc(eq.id)}">
                <div style="display:flex;justify-content:space-between;gap:4px;">
                  <strong>${esc(eq.name)}</strong>
                  ${eq.element ? renderElChip(eq.element) : ''}
                </div>
                <div class="search-item-meta">${setObj ? esc(setObj.name) : '武器'} · ${esc(eq.mainStat)}</div>
              </button>
            `;
          })
          .join('')}
      </div>
    `;
    openModal(titleHtml, bodyHtml, { type: 'slot', args: [charId, slot], label: `${ch.name}·${D.SLOTS[slot].name}` }, opts);
  }

  function fmtBackupTime(ts) {
    if (!ts) return '从未备份';
    const d = new Date(ts);
    const pad = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
  }

  function updateSaveStatusUI(sync) {
    const info = sync || S.getSyncStatus();
    if (!elSaveModalBtn || !elSaveStatusDot || !elSaveStatusTag) return;

    elSaveModalBtn.classList.remove('is-synced', 'is-dirty', 'is-syncing', 'is-warn');
    elSaveStatusDot.className = 'save-status-dot';
    elSaveStatusDot.hidden = true;
    elSaveStatusTag.hidden = true;
    elSaveStatusTag.textContent = '';
    if (elSaveUnboundBadge) {
      elSaveUnboundBadge.hidden = Boolean(info.bound);
    }

    if (info.status === 'syncing') {
      elSaveModalBtn.classList.add('is-syncing');
      elSaveStatusDot.classList.add('dot-syncing');
      elSaveStatusDot.hidden = false;
      elSaveStatusTag.textContent = '同步中';
      elSaveStatusTag.hidden = false;
      elSaveModalBtn.title = `正在写入本地存档文件 ${info.fileName}…`;
    } else if (info.bound && info.status === 'synced' && !info.dirty) {
      elSaveModalBtn.classList.add('is-synced');
      elSaveStatusDot.classList.add('dot-ok');
      elSaveStatusDot.hidden = false;
      elSaveStatusTag.textContent = '已同步';
      elSaveStatusTag.hidden = false;
      elSaveModalBtn.title = `已自动同步至本地文件：${info.fileName}（上次同步：${fmtBackupTime(info.lastBackupAt)}）`;
    } else if (info.bound && info.status === 'need-permission') {
      elSaveModalBtn.classList.add('is-warn');
      elSaveStatusDot.classList.add('dot-warn');
      elSaveStatusDot.hidden = false;
      elSaveStatusTag.textContent = info.dirty ? '待同步' : '待续联';
      elSaveStatusTag.hidden = false;
      elSaveModalBtn.title = info.dirty
        ? `有未写入的存档改动，点击授权继续自动同步至 ${info.fileName}`
        : `已记住本地存档文件 ${info.fileName}，点击授权恢复自动同步`;
    } else if (info.bound && info.status === 'error') {
      elSaveModalBtn.classList.add('is-warn');
      elSaveStatusDot.classList.add('dot-err');
      elSaveStatusDot.hidden = false;
      elSaveStatusTag.textContent = '同步失败';
      elSaveStatusTag.hidden = false;
      elSaveModalBtn.title = `写入 ${info.fileName} 失败：${info.lastError || '请重新绑定或手动导出'}`;
    } else if (info.dirty) {
      elSaveModalBtn.classList.add('is-dirty');
      elSaveStatusDot.classList.add('dot-warn');
      elSaveStatusDot.hidden = false;
      elSaveStatusTag.textContent = '未备份';
      elSaveStatusTag.hidden = false;
      elSaveModalBtn.title = '有未备份的存档改动，点击备份或绑定本地自动同步文件';
    } else {
      elSaveModalBtn.title = !info.bound
        ? '尚未绑定本地存档文件，点击绑定以防清理浏览器记录时丢失'
        : info.lastBackupAt
          ? `本地存档管理（上次备份：${fmtBackupTime(info.lastBackupAt)}）`
          : '本地存档管理与自动同步';
    }
  }

  function buildSaveSyncPanelHtml(info) {
    const backupNote = info.lastBackupAt
      ? `上次备份：<strong>${esc(fmtBackupTime(info.lastBackupAt))}</strong>${info.dirty ? ' · <span style="color:var(--warn);font-weight:700;">此后有新改动未备份</span>' : ' · <span style="color:var(--ok);font-weight:700;">已是最新</span>'}`
      : info.dirty
        ? `<span style="color:var(--warn);font-weight:700;">当前有尚未备份的存档数据</span>，建议绑定本地文件或下载 .json 备份，避免清理浏览器记录时丢失。`
        : `尚未进行过本地文件备份（当前无待备份的新改动）。`;

    if (!info.supported) {
      return `
        <section class="paper-card save-sync-card">
          <div class="paper-card-hd">
            <h3 class="paper-card-title">本地文件自动同步</h3>
            <span class="chip">当前环境仅支持手动导出</span>
          </div>
          <div class="paper-card-bd" style="display:flex;flex-direction:column;gap:6px;font-size:12.5px;">
            <div>${backupNote}</div>
            <div class="search-item-meta">
              自动写入本地文件需要桌面端 <strong>Chrome / Edge</strong> 通过 <strong>HTTPS（如 GitHub Pages）或本地服务</strong>打开；双击本地 <code>file://</code> 或手机/Safari 浏览器请使用下方的「下载 .json 备份文件」手动存档（顶部「存档」按钮仍会为你提示未备份改动）。
            </div>
          </div>
        </section>
      `;
    }

    let badgeHtml = `<span class="chip">未绑定本地文件</span>`;
    let stripeClass = 'accent-stripe-amber';
    let detailHtml = `
      ${info.lastError ? `<div style="color:var(--red);font-size:12px;font-weight:600;">⚠ ${esc(info.lastError)}</div>` : ''}
      <div class="search-item-meta">
        选择电脑上任意一个 <code>.json</code> 文件（也可放在 OneDrive / 坚果云目录）完成一次性绑定。绑定后每次增删 Box、待刷或勾选出货，都会<strong>自动静默写入该本地文件</strong>，清理浏览器历史记录也不会丢。
      </div>
      <div class="save-sync-actions">
        <button type="button" class="btn btn-primary" id="btnBindNewFile">绑定并保存到本地文件</button>
        <button type="button" class="btn" id="btnBindExistingFile">打开已有本地存档并绑定</button>
      </div>
    `;

    if (info.bound) {
      if (info.status === 'synced') {
        badgeHtml = `<span class="chip chip-ok">● 自动同步已开启</span>`;
        stripeClass = 'accent-stripe-green';
      } else if (info.status === 'syncing') {
        badgeHtml = `<span class="chip">正在写入…</span>`;
        stripeClass = 'accent-stripe-blue';
      } else if (info.status === 'need-permission') {
        badgeHtml = `<span class="chip chip-warn">需要授权续联</span>`;
        stripeClass = 'accent-stripe-amber';
      } else if (info.status === 'error') {
        badgeHtml = `<span class="chip chip-warn">同步异常</span>`;
        stripeClass = 'accent-stripe-amber';
      }

      detailHtml = `
        <div class="save-sync-file-row">
          <span>已绑定文件：<code>${esc(info.fileName)}</code></span>
          ${info.lastError ? `<span style="color:var(--red);font-size:12px;">${esc(info.lastError)}</span>` : ''}
        </div>
        ${
          info.status === 'need-permission'
            ? `<div class="search-item-meta">出于浏览器安全策略，重新打开网页后需点击一次下方按钮重新授权，之后本页内的所有改动都会自动静默写入。</div>`
            : `<div class="search-item-meta">此后每次改动都会自动静默覆写该文件；若在其他设备更新了此文件，可点「从本地文件重新读取」。</div>`
        }
        <div class="save-sync-actions">
          ${
            info.status === 'need-permission'
              ? `<button type="button" class="btn btn-primary" id="btnReauthFile">授权继续自动同步</button>`
              : `<button type="button" class="btn btn-ok" id="btnSyncNowFile">立即写入一次</button>`
          }
          <button type="button" class="btn" id="btnLoadBoundFile">从本地文件重新读取</button>
          <button type="button" class="btn" id="btnBindNewFile">更换绑定文件</button>
          <button type="button" class="btn btn-ghost" id="btnUnbindFile">解除绑定</button>
        </div>
      `;
    }

    return `
      <section class="paper-card save-sync-card ${stripeClass}">
        <div class="paper-card-hd">
          <h3 class="paper-card-title">本地文件自动同步（防清浏览器丢失）</h3>
          ${badgeHtml}
        </div>
        <div class="paper-card-bd" style="display:flex;flex-direction:column;gap:8px;font-size:12.5px;">
          <div>${backupNote}</div>
          ${detailHtml}
        </div>
      </section>
    `;
  }

  function wireSaveSyncPanelEvents() {
    const refreshPanelAndTextarea = () => {
      const panel = document.getElementById('saveSyncPanel');
      if (panel) {
        panel.innerHTML = buildSaveSyncPanelHtml(S.getSyncStatus());
        wireSaveSyncPanelEvents();
      }
      const ta = document.getElementById('saveJsonTextarea');
      if (ta && document.activeElement !== ta) {
        ta.value = S.exportJSON();
      }
      const summary = document.getElementById('saveSummaryMeta');
      if (summary) {
        const st = S.getState();
        summary.innerHTML = `当前存档包含：<strong>${st.boxChars.length} 名</strong> Box 角色、<strong>${st.selectedChars.length} 名</strong> 待刷清单角色及所有部位进度。`;
      }
    };

    const btnBindNew = document.getElementById('btnBindNewFile');
    if (btnBindNew) {
      btnBindNew.onclick = async () => {
        try {
          const st = await S.bindNewLocalFile();
          refreshPanelAndTextarea();
          showToast(`已绑定并写入本地文件「${st.fileName}」`);
        } catch (err) {
          if (err && err.name === 'AbortError') return;
          showToast((err && err.message) || '绑定本地文件失败');
        }
      };
    }

    const btnBindExisting = document.getElementById('btnBindExistingFile');
    if (btnBindExisting) {
      btnBindExisting.onclick = async () => {
        try {
          const res = await S.bindExistingLocalFile();
          if (!res) return;
          refreshPanelAndTextarea();
          showToast(
            res.loadedFromFile
              ? res.migrated
                ? `已加载并自动升级「${res.status.fileName}」为新版格式，后续改动将自动同步`
                : `已加载并绑定「${res.status.fileName}」，后续改动将自动同步`
              : `已绑定「${res.status.fileName}」`
          );
        } catch (err) {
          if (err && err.name === 'AbortError') return;
          showToast((err && err.message) || '打开本地存档文件失败');
        }
      };
    }

    const btnReauth = document.getElementById('btnReauthFile');
    if (btnReauth) {
      btnReauth.onclick = async () => {
        try {
          const res = await S.reauthorizeLocalFile();
          refreshPanelAndTextarea();
          if (res.action === 'restored') {
            showToast(
              res.migrated
                ? `已从「${res.status.fileName}」恢复并自动升级为新版格式`
                : `已从本地文件「${res.status.fileName}」恢复存档并开启自动同步`
            );
          } else if (res.action === 'written') {
            showToast(
              res.migrated
                ? `已授权并将「${res.status.fileName}」更新为新版存档格式`
                : `已授权并将最新改动同步至「${res.status.fileName}」`
            );
          } else {
            showToast(`已恢复自动同步至「${res.status.fileName}」`);
          }
        } catch (err) {
          if (err && err.name === 'AbortError') return;
          showToast((err && err.message) || '授权失败');
        }
      };
    }

    const btnSyncNow = document.getElementById('btnSyncNowFile');
    if (btnSyncNow) {
      btnSyncNow.onclick = async () => {
        try {
          const st = await S.syncNowToBoundFile();
          refreshPanelAndTextarea();
          showToast(`已立即写入「${st.fileName}」`);
        } catch (err) {
          if (err && err.name === 'AbortError') return;
          showToast((err && err.message) || '写入失败');
        }
      };
    }

    const btnLoadBound = document.getElementById('btnLoadBoundFile');
    if (btnLoadBound) {
      btnLoadBound.onclick = async () => {
        try {
          const st = await S.loadFromBoundFile();
          refreshPanelAndTextarea();
          showToast(
            st.migrated
              ? `已从「${st.fileName}」读取并自动更新为新版存档格式`
              : `已从「${st.fileName}」重新读取存档`
          );
        } catch (err) {
          if (err && err.name === 'AbortError') return;
          showToast((err && err.message) || '读取本地文件失败');
        }
      };
    }

    const btnUnbind = document.getElementById('btnUnbindFile');
    if (btnUnbind) {
      btnUnbind.onclick = async () => {
        await S.unbindLocalFile();
        refreshPanelAndTextarea();
        showToast('已解除本地文件绑定（本地磁盘文件不会被删除）');
      };
    }
  }

  function openSaveModal(opts) {
    const jsonStr = S.exportJSON();
    const state = S.getState();
    const sync = S.getSyncStatus();
    const titleHtml = `<h2 class="modal-title">本地存档管理与自动同步</h2>`;
    const manualOpenAttr = sync.supported ? '' : 'open';
    const bodyHtml = `
      <div class="search-item-meta" id="saveSummaryMeta">
        当前存档包含：<strong>${state.boxChars.length} 名</strong> Box 角色、<strong>${state.selectedChars.length} 名</strong> 待刷清单角色及所有部位进度。
      </div>
      <div id="saveSyncPanel">${buildSaveSyncPanelHtml(sync)}</div>
      <details class="save-manual-details" ${manualOpenAttr}>
        <summary class="save-manual-summary">
          <span>手动导出 / 导入 JSON（换设备或不支持自动同步时使用）</span>
        </summary>
        <div class="save-manual-body">
          <div style="display:flex;flex-wrap:wrap;gap:8px;">
            <button type="button" class="btn btn-primary" id="btnDownloadJson">下载 .json 备份文件</button>
            <button type="button" class="btn" id="btnCopyJson">复制存档 JSON</button>
            <label class="btn" style="cursor:pointer;">
              导入 .json 文件
              <input type="file" accept=".json,application/json" id="fileImportJson" hidden />
            </label>
          </div>
          <div>
            <div class="subsec-label"><span>存档 JSON 内容（也可直接粘贴后点下方「导入」）</span></div>
            <textarea id="saveJsonTextarea" rows="8" style="width:100%;font-family:var(--f-mono);font-size:11.5px;padding:8px;background:var(--panel-soft);border:1px solid var(--line-strong);border-radius:3px;">${esc(jsonStr)}</textarea>
          </div>
          <div>
            <button type="button" class="btn btn-ok" id="btnApplyImportJson">从文本框导入存档</button>
          </div>
        </div>
      </details>
      <div style="display:flex;justify-content:flex-end;flex-wrap:wrap;gap:8px;padding-top:4px;border-top:1px solid var(--line);">
        <button type="button" class="btn btn-danger" id="btnResetProgress">清空待刷与进度</button>
        <button type="button" class="btn btn-danger" id="btnResetAll">恢复初始默认</button>
      </div>
    `;
    openModal(titleHtml, bodyHtml, { type: 'save', args: [], label: '存档管理' }, Object.assign({ resetHistory: true }, opts));

    wireSaveSyncPanelEvents();

    document.getElementById('btnCopyJson').onclick = () => {
      navigator.clipboard?.writeText(S.exportJSON()).then(
        () => {
          S.markBackedUp('copy');
          showToast('存档 JSON 已复制到剪贴板');
        },
        () => showToast('请手动选中文本框内容复制')
      );
    };
    document.getElementById('btnDownloadJson').onclick = () => {
      const blob = new Blob([S.exportJSON()], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `ap-gear-archive-backup-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      S.markBackedUp('download');
      showToast('已下载 .json 备份文件');
    };
    document.getElementById('fileImportJson').onchange = (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const res = S.importJSON(String(reader.result));
          const migrated = Boolean(res && res.migrated);
          if (!S.getSyncStatus().bound && !migrated) S.markBackedUp('import');
          closeModal();
          showToast(migrated ? '存档导入成功，已自动升级为新版格式（可下载新备份）' : '存档导入成功！');
        } catch (err) {
          showToast('导入失败：JSON 格式无效');
        }
      };
      reader.readAsText(file);
    };
    document.getElementById('btnApplyImportJson').onclick = () => {
      try {
        const res = S.importJSON(document.getElementById('saveJsonTextarea').value);
        const migrated = Boolean(res && res.migrated);
        if (!S.getSyncStatus().bound && !migrated) S.markBackedUp('import');
        closeModal();
        showToast(migrated ? '存档导入成功，已自动升级为新版格式（可下载新备份）' : '存档导入成功！');
      } catch (err) {
        showToast('导入失败：请检查 JSON 格式');
      }
    };
    document.getElementById('btnResetProgress').onclick = () => {
      S.resetProgressOnly();
      closeModal();
      showToast('已清空待刷清单与部位打勾进度（保留 Box）');
    };
    document.getElementById('btnResetAll').onclick = () => {
      S.resetAll();
      closeModal();
      showToast('已恢复初始默认配置');
    };
  }

  // =========================================================================
  // 全站实时搜索下拉
  // =========================================================================

  function renderGlobalSearch(query) {
    const q = query.trim().toLowerCase();
    elSearchClear.hidden = !q;
    if (!q) {
      elSearchDropdown.hidden = true;
      return;
    }

    const chars = D.CHARACTERS.filter((c) => c.name.toLowerCase().includes(q) || c.elements.some((e) => e.includes(q))).slice(0, 6);
    const equips = D.EQUIPMENTS.filter((e) => e.name.toLowerCase().includes(q) || (e.setId && D.SET_MAP[e.setId].name.toLowerCase().includes(q))).slice(0, 8);
    const dungeons = D.DUNGEONS.filter(
      (d) =>
        d.name.toLowerCase().includes(q) ||
        (d.lv70Name && d.lv70Name.toLowerCase().includes(q)) ||
        (d.boss && d.boss.toLowerCase().includes(q))
    ).slice(0, 6);

    let html = '';
    if (chars.length) {
      html += `<div class="search-group-title">角色</div>`;
      html += chars
        .map(
          (c) => `
          <button type="button" class="search-item" data-search-type="char" data-id="${esc(c.id)}">
            <span><strong>${esc(c.name)}</strong> <span class="chip chip-r${c.rarity}">${c.rarity}★</span></span>
            <span class="search-item-meta">${c.elements.join('/')} · ${c.role}</span>
          </button>
        `
        )
        .join('');
    }
    if (equips.length) {
      html += `<div class="search-group-title">装备</div>`;
      html += equips
        .map(
          (e) => `
          <button type="button" class="search-item" data-search-type="equip" data-id="${esc(e.id)}">
            <span><strong>${esc(e.name)}</strong> <span class="chip chip-r${e.rarity}">${D.SLOTS[e.slot].name}</span></span>
            <span class="search-item-meta">${e.setId ? D.SET_MAP[e.setId].name : '武器'}${e.element ? ' · ' + e.element : ''}</span>
          </button>
        `
        )
        .join('');
    }
    if (dungeons.length) {
      html += `<div class="search-group-title">副本 / 首领</div>`;
      html += dungeons
        .map(
          (d) => `
          <button type="button" class="search-item" data-search-type="dungeon" data-id="${esc(d.id)}">
            <span><strong>${esc(d.name)}</strong></span>
            <span class="search-item-meta">${esc(d.typeLabel)}${d.boss ? ' · ' + esc(d.boss) : ''}</span>
          </button>
        `
        )
        .join('');
    }

    if (!html) {
      html = `<div style="padding:14px;text-align:center;color:var(--muted);font-size:12.5px;">未找到与 “${esc(query)}” 相关的角色、装备或副本</div>`;
    }

    elSearchDropdown.innerHTML = html;
    elSearchDropdown.hidden = false;
  }

  // =========================================================================
  // 主渲染入口 & 事件委托
  // =========================================================================

  function render() {
    const state = S.getState();

    // 同步主题与顶部控件状态
    document.documentElement.setAttribute('data-theme', state.theme || 'light');
    elThemeLabel.textContent = state.theme === 'dark' ? '浅色' : '深色';

    document.querySelectorAll('.diff-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.diff === state.difficulty);
    });

    document.querySelectorAll('.nav-tab').forEach((tab) => {
      tab.classList.toggle('active', tab.dataset.tab === state.activeTab);
    });

    const demand = E.collectDemand(state);
    elNavDemandBadge.textContent = String(demand.itemList.length);
    elNavDemandBadge.classList.toggle('zero', demand.itemList.length === 0);
    elNavBoxBadge.textContent = `Box ${state.boxChars.length}`;

    if (state.activeTab === 'planner') {
      elMain.innerHTML = renderPlannerView(state);
    } else if (state.activeTab === 'compare') {
      elMain.innerHTML = renderCompareView(state);
    } else if (state.activeTab === 'characters') {
      elMain.innerHTML = renderCharactersView(state);
    } else {
      elMain.innerHTML = renderArchiveView(state);
    }

    if (!elModalBackdrop.hidden && currentModal && currentModal.type === 'char-progress') {
      openCharProgressModal(currentModal.args[0], { replace: true });
    }
  }

  // 全局点击委托
  document.addEventListener('click', (e) => {
    const target = e.target.closest('[data-action], [data-tab], [data-diff], [data-search-type]');
    if (!target) {
      if (!e.target.closest('#globalSearchWrap')) {
        elSearchDropdown.hidden = true;
      }
      return;
    }

    // 顶部难度切换
    if (target.dataset.diff) {
      S.setField('difficulty', target.dataset.diff);
      showToast(`已切换为 ${target.dataset.diff === 'lv80' ? 'Lv.80 满级档（Slot1 100%出金）' : 'Lv.70 次级档（无保底金位）'}`);
      return;
    }

    // 主模块切换
    if (target.classList.contains('nav-tab') && target.dataset.tab) {
      S.setField('activeTab', target.dataset.tab);
      return;
    }

    // 搜索下拉点击
    if (target.dataset.searchType) {
      const t = target.dataset.searchType;
      const id = target.dataset.id;
      elSearchDropdown.hidden = true;
      if (t === 'char') openCharModal(id);
      else if (t === 'equip') openEquipModal(id);
      else if (t === 'dungeon') openDungeonModal(id);
      return;
    }

    const act = target.dataset.action;
    if (!act) return;

    switch (act) {
      case 'toggle-select-char':
        ui.plannerSolutionIdx = 0;
        S.toggleSelectedChar(target.dataset.char);
        break;
      case 'toggle-box-char':
        S.toggleBoxChar(target.dataset.char);
        break;
      case 'import-box-to-planner': {
        const box = S.getState().boxChars;
        if (!box.length) {
          showToast('你的 Box 还是空的，请先在「03 角色图鉴」标记拥有角色');
        } else {
          ui.plannerSolutionIdx = 0;
          S.setSelectedChars([...S.getState().selectedChars, ...box]);
          showToast(`已将 Box 中的 ${box.length} 名角色导入待刷清单`);
        }
        break;
      }
      case 'clear-selected-chars':
        ui.plannerSolutionIdx = 0;
        S.setSelectedChars([]);
        break;
      case 'set-planner-char-filter':
        ui.plannerCharFilter = target.dataset.val;
        render();
        break;
      case 'char-owned-bulk':
        S.setSlotOwnedBulk(target.dataset.char, target.dataset.val === 'true');
        break;
      case 'toggle-slot-owned-btn':
        S.toggleSlotOwned(target.dataset.char, target.dataset.slot);
        break;
      case 'edit-char-progress':
        openCharProgressModal(target.dataset.char);
        break;
      case 'close-modal':
        closeModal();
        break;
      case 'mark-obtained':
        S.markEquipObtained(target.dataset.char, target.dataset.slot);
        showToast('已标记出货并实时重算最优副本！');
        break;
      case 'set-solution-idx':
        ui.plannerSolutionIdx = Number(target.dataset.val) || 0;
        render();
        break;
      case 'set-crisis-mode':
        ui.crisisTrackMode = target.dataset.val;
        render();
        break;
      case 'set-ranking-type':
        ui.rankingTypeFilter = target.dataset.val;
        render();
        break;
      case 'set-field':
        S.setField(target.dataset.field, target.dataset.val);
        break;
      case 'go-tab':
        if (target.dataset.subtab) S.setField('archiveSubTab', target.dataset.subtab);
        S.setField('activeTab', target.dataset.tab);
        break;
      case 'modal-back':
        goModalBack();
        break;
      case 'inspect-char':
        openCharModal(target.dataset.char);
        break;
      case 'inspect-equip':
        openEquipModal(target.dataset.eq);
        break;
      case 'inspect-dungeon':
        openDungeonModal(target.dataset.dungeon);
        break;
      case 'open-slot-picker':
        openSlotPickerModal(target.dataset.char, target.dataset.slot);
        break;
      case 'pick-custom-slot': {
        const isCustom = S.setCustomSlot(target.dataset.char, target.dataset.slot, target.dataset.eq);
        if (modalHistory.length > 0) goModalBack();
        else closeModal();
        showToast(isCustom ? `已自定义替换为「${target.dataset.eq}」` : `已恢复为当前预设推荐「${target.dataset.eq}」`);
        break;
      }
      case 'clear-custom-slot':
        S.clearCustomSlot(target.dataset.char, target.dataset.slot);
        if (modalHistory.length > 0) goModalBack();
        else closeModal();
        showToast('已恢复为当前预设推荐装备');
        break;
      case 'modal-apply-build':
        S.setCharBuild(target.dataset.char, target.dataset.build);
        if (!S.getState().selectedChars.includes(target.dataset.char)) {
          S.toggleSelectedChar(target.dataset.char);
        }
        openCharModal(target.dataset.char, { replace: true });
        showToast('已应用该配装方案到规划器');
        break;
      case 'modal-toggle-box':
        S.toggleBoxChar(target.dataset.char);
        openCharModal(target.dataset.char, { replace: true });
        break;
      case 'modal-toggle-plan':
        S.toggleSelectedChar(target.dataset.char);
        openCharModal(target.dataset.char, { replace: true });
        break;
      case 'toggle-compare-item':
        S.toggleCompareItem(target.dataset.eq);
        break;
      case 'clear-compare-items':
        S.setCompareItems([]);
        break;
      case 'compare-load-char-all': {
        const ch = D.CHAR_MAP[target.dataset.char];
        if (ch) {
          S.setCompareItems(D.SLOT_ORDER.map((sl) => ch.builds[0].slots[sl]));
        }
        break;
      }
      case 'compare-load-char-acc': {
        const ch = D.CHAR_MAP[target.dataset.char];
        if (ch) {
          S.setCompareItems([ch.builds[0].slots.earring, ch.builds[0].slots.ring]);
        }
        break;
      }
      case 'send-char-to-compare': {
        const charId = target.dataset.char;
        const cs = S.ensureCharState(charId);
        const effSlots = E.getEffectiveCharSlots(charId, cs);
        const unowned = D.SLOT_ORDER.filter((sl) => !(cs.owned && cs.owned[sl])).map((sl) => effSlots[sl]);
        const items = unowned.length > 0 ? unowned : D.SLOT_ORDER.map((sl) => effSlots[sl]);
        closeModal();
        S.setField('compareCharId', charId);
        S.setCompareItems(items);
        S.setField('activeTab', 'compare');
        break;
      }
      case 'send-equip-to-compare': {
        const eqId = target.dataset.eq;
        closeModal();
        const cur = S.getState().compareItems;
        if (!cur.includes(eqId)) S.setCompareItems([...cur, eqId]);
        S.setField('activeTab', 'compare');
        showToast(`已将「${eqId}」加入单件比对`);
        break;
      }
      case 'set-char-rarity':
        ui.charFilterRarity = target.dataset.val;
        render();
        break;
      case 'set-arch-rarity':
        ui.archEqRarity = target.dataset.val;
        render();
        break;
    }
  });

  // 表单 change / input 委托
  document.addEventListener('change', (e) => {
    const t = e.target;
    const act = t.dataset.action;
    if (!act) return;

    if (act === 'toggle-field') {
      S.setField(t.dataset.field, t.checked);
    } else if (act === 'toggle-slot-owned') {
      S.toggleSlotOwned(t.dataset.char, t.dataset.slot);
    } else if (act === 'set-char-build') {
      S.setCharBuild(t.dataset.char, t.value);
    } else if (act === 'set-star') {
      S.setSlotStar(t.dataset.char, t.dataset.slot, t.dataset.field, t.value);
    } else if (act === 'set-ranking-sort') {
      ui.rankingSort = t.value;
      render();
    } else if (act === 'set-compare-char') {
      S.setField('compareCharId', t.value);
    } else if (act === 'compare-filter-set') {
      ui.compareFilterSet = t.value;
      render();
    } else if (act === 'compare-filter-slot') {
      ui.compareFilterSlot = t.value;
      render();
    } else if (act === 'set-char-role') {
      ui.charFilterRole = t.value;
      render();
    } else if (act === 'set-char-el') {
      ui.charFilterElement = t.value;
      render();
    } else if (act === 'toggle-char-box-only') {
      ui.charFilterBoxOnly = t.checked;
      render();
    } else if (act === 'set-arch-slot') {
      ui.archEqSlot = t.value;
      render();
    } else if (act === 'set-arch-set') {
      ui.archEqSet = t.value;
      render();
    } else if (act === 'set-arch-el') {
      ui.archEqEl = t.value;
      render();
    } else if (act === 'toggle-dungeon-modal-non5') {
      ui.dungeonModalShowNon5 = t.checked;
      openDungeonModal(t.dataset.dungeon, { replace: true });
    }
  });

  document.addEventListener('input', (e) => {
    const t = e.target;
    const act = t.dataset.action;
    if (act === 'compare-search-input') {
      ui.compareSearch = t.value;
      render();
      const input = document.querySelector('[data-action="compare-search-input"]');
      if (input) {
        input.focus();
        input.setSelectionRange(t.value.length, t.value.length);
      }
    } else if (act === 'char-search-input') {
      ui.charSearch = t.value;
      render();
      const input = document.querySelector('[data-action="char-search-input"]');
      if (input) {
        input.focus();
        input.setSelectionRange(t.value.length, t.value.length);
      }
    } else if (act === 'arch-eq-search') {
      ui.archEqSearch = t.value;
      render();
      const input = document.querySelector('[data-action="arch-eq-search"]');
      if (input) {
        input.focus();
        input.setSelectionRange(t.value.length, t.value.length);
      }
    }
  });

  // 顶部静态控件绑定
  document.getElementById('themeToggleBtn').addEventListener('click', () => {
    const cur = S.getState().theme;
    S.setField('theme', cur === 'dark' ? 'light' : 'dark');
  });

  document.getElementById('openSaveModalBtn').addEventListener('click', () => openSaveModal({ resetHistory: true }));
  document.getElementById('brandHome').addEventListener('click', (e) => {
    e.preventDefault();
    S.setField('activeTab', 'planner');
  });

  const elModalCloseBtn = document.getElementById('modalCloseBtn');
  elModalCloseBtn.addEventListener('click', closeModal);
  elModalBackdrop.addEventListener('click', (e) => {
    if (e.target === elModalBackdrop) closeModal();
  });

  // 全局搜索框
  elSearchInput.addEventListener('input', () => renderGlobalSearch(elSearchInput.value));
  elSearchInput.addEventListener('focus', () => {
    if (elSearchInput.value.trim()) renderGlobalSearch(elSearchInput.value);
  });
  elSearchClear.addEventListener('click', () => {
    elSearchInput.value = '';
    renderGlobalSearch('');
    elSearchInput.focus();
  });

  // 键盘快捷键（Ctrl+K 搜索，Esc 关闭弹窗）
  document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      elSearchInput.focus();
      elSearchInput.select();
    } else if (e.key === 'Escape') {
      if (!elModalBackdrop.hidden) closeModal();
      else elSearchDropdown.hidden = true;
    }
  });

  // 订阅状态变更与本地同步状态，首次渲染
  let lastNotifiedMissingErr = '';
  S.subscribe(render);
  S.subscribeSync((info) => {
    updateSaveStatusUI(info);
    if (!info.bound && info.lastError && info.lastError !== lastNotifiedMissingErr) {
      lastNotifiedMissingErr = info.lastError;
      if (elModalBackdrop.hidden || !currentModal || currentModal.type !== 'save') {
        showToast(info.lastError);
      }
    } else if (info.bound) {
      lastNotifiedMissingErr = '';
    }
    if (!elModalBackdrop.hidden && currentModal && currentModal.type === 'save') {
      const panel = document.getElementById('saveSyncPanel');
      if (panel) {
        panel.innerHTML = buildSaveSyncPanelHtml(info);
        wireSaveSyncPanelEvents();
      }
    }
  });
  render();
  updateSaveStatusUI();
})();
