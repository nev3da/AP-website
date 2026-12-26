/**
 * 《蓝色星原：旅谣》蓝色星原装备刷取规划器 - UI 渲染与交互控制器
 */

(async function () {
  const D = window.AP_DATA;
  const S = window.AP_STORE;
  const E = window.AP_ENGINE;
  window.AP_SAVE.onBlocked = () => {
    document.getElementById('appMain').textContent = '存档库正在升级，请关闭其他旧版规划器标签页。';
  };
  document.getElementById('appMain').textContent = '正在读取本地存档…';
  await S.ready;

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

  function pairedDungeonDisplayName(d, diff) {
    if (!d) return '';
    if (d.pairedDungeonId && D.DUNGEON_MAP[d.pairedDungeonId]) {
      return dungeonDisplayName(D.DUNGEON_MAP[d.pairedDungeonId], diff);
    }
    return d.pairedName || '';
  }

  function getCharBuildMeta(charId, cs) {
    const ch = D.CHAR_MAP[charId];
    if (!ch) return { baseBuild: null, effSlots: {}, hasCustom: false };
    const buildId = (cs && cs.buildId) || 'official';
    const baseBuild = ch.builds.find((b) => b.id === buildId) || ch.builds[0];
    const effSlots = E.getEffectiveCharSlots(charId, cs);
    const hasCustom = Boolean(
      cs &&
      cs.customSlots &&
      D.SLOT_ORDER.some((sl) => cs.customSlots[sl] && cs.customSlots[sl] !== baseBuild.slots[sl])
    );
    return { baseBuild, effSlots, hasCustom };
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

  function dungeonDetailAttrs(ev) {
    const hasPurpleTarget = ev.matchedItems.some((m) => m.eq.rarity === 4);
    return `data-action="inspect-dungeon" data-dungeon="${esc(ev.dungeon.id)}"${hasPurpleTarget ? ' data-show-non5' : ''}`;
  }

  function renderDungeonEvalCard(ev, diff, options) {
    const opts = Object.assign({ showMarkDone: false, badges: [], maxByproducts: 6 }, options);
    const d = ev.dungeon;
    const dName = dungeonDisplayName(d, diff);
    const detailAttrs = dungeonDetailAttrs(ev);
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
            const doneBtn = opts.showMarkDone
              ? `<button type="button" class="btn btn-sm btn-ok" style="padding:1px 5px;margin-left:3px;" data-action="mark-graduated" data-char="${esc(o.charId)}" data-slot="${esc(o.slot)}" data-eq="${esc(m.eqId)}" title="标记 ${esc(o.charName)} 的此部位已毕业">✓毕业</button>`
              : '';
            return `<span class="hit-owner-tag"><button type="button" class="slot-eq-btn" style="font-size:11px;" data-action="inspect-char" data-char="${esc(o.charId)}">${esc(o.charName)}</button>${doneBtn}</span>`;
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
                      .map((u) => {
                        const cls = u.isGraduated ? 'user-pill graduated' : `user-pill ${u.inBox ? 'in-box' : ''}`;
                        const tip = `${u.inBox ? '★ 我的Box · ' : ''}${u.tags.join('/')}${u.isGraduated ? ' · 该装备已毕业' : ''}`;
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
                    <span class="search-item-meta num" title="单次至少获得一件的概率">${E.fmtPct(bp.prob.atLeastOneProb, 1)}</span>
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
              <button type="button" class="dungeon-title-btn" ${detailAttrs} title="查看本副本全部 ${Object.keys(d.drops).length} 件掉落与对应角色">${esc(dName)}</button>
              ${dungeonTypeChip(d)}
            </div>
            <div class="dungeon-sub">
              ${esc(d.subName)}
              ${d.pairedName ? ` · 对应${d.type === 'equip' ? '危机讨伐' : '装备本'}：<strong>${esc(pairedDungeonDisplayName(d, diff))}</strong>` : ''}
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
                ? `<div style="margin-top:6px;"><button type="button" class="btn btn-sm btn-ghost" ${detailAttrs}>查看本副本全部 ${Object.keys(d.drops).length} 件掉落与对应角色 →</button></div>`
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

  function renderTrackItem(m, showProbability = false) {
    const { eq, owners } = m;
    const multiple = owners.length > 1;
    const names = owners.map((o) => o.charName).join('、');
    const probability = showProbability ? `<small>(${E.fmtPct(m.prob.atLeastOneProb, 1)})</small>` : '';
    const action = multiple
      ? 'data-action="pick-track-owner" aria-haspopup="dialog" aria-expanded="false"'
      : `data-action="graduate-track" data-char="${esc(owners[0].charId)}"`;
    return `
      <span class="track-piece">
        <button type="button" class="eq-pill r${eq.rarity}" data-action="inspect-equip" data-eq="${esc(eq.id)}" title="查看${esc(eq.name)}的属性、适用角色与掉落途径">
          <span class="slot-tag">[${D.SLOTS[eq.slot].short}]</span>
          <b class="eq-pill-name">${esc(eq.name)}</b>${probability}
        </button>
        <button type="button" class="track-done" ${action} data-eq="${esc(eq.id)}" title="待刷：${esc(names)}"
          aria-label="${esc(eq.name)} · ${multiple ? '选择毕业角色' : '标记 ' + esc(names) + ' 毕业'}">
          ✓毕业${multiple ? `<span>· ${owners.length}人 ▾</span>` : ''}
        </button>
      </span>
    `;
  }

  function closeTrackPicker(restoreFocus = false) {
    const picker = document.getElementById('trackOwnerPicker');
    if (!picker) return;
    const trigger = picker.previousElementSibling;
    trigger.setAttribute('aria-expanded', 'false');
    picker.remove();
    if (restoreFocus) trigger.focus({ preventScroll: true });
  }

  function toggleTrackPicker(trigger) {
    const open = trigger.getAttribute('aria-expanded') === 'true';
    closeTrackPicker();
    if (open) return;
    const item = E.collectDemand(S.getState()).itemsMap[trigger.dataset.eq];
    if (!item) return;
    const picker = document.createElement('span');
    picker.id = 'trackOwnerPicker';
    picker.setAttribute('role', 'dialog');
    picker.setAttribute('aria-label', `${item.eq.name} · 选择毕业角色`);
    picker.innerHTML = `
      <span class="track-picker-head">${esc(item.eq.name)} · 选择毕业角色
        <button type="button" data-action="close-track-picker" aria-label="关闭">×</button>
      </span>
      ${item.owners.map((o) => `
        <button type="button" class="track-owner" data-action="graduate-track" data-char="${esc(o.charId)}" data-eq="${esc(item.eqId)}">
          ${esc(o.charName)}<span>✓毕业</span>
        </button>`).join('')}
    `;
    trigger.after(picker);
    trigger.setAttribute('aria-expanded', 'true');
    const rect = trigger.getBoundingClientRect();
    if (rect.right < picker.offsetWidth + 8) picker.style.right = `${rect.right - picker.offsetWidth - 8}px`;
    if (window.innerHeight - rect.bottom < picker.offsetHeight + 8 && rect.top > window.innerHeight - rect.bottom) {
      picker.classList.add('above');
    }
    picker.querySelector('.track-owner').focus({ preventScroll: true });
  }

  // 规划结果共用撤销记录，切换覆盖方案与排行榜时保留，其他存档变更时清空。
  const graduationHistory = [];
  let keepGraduationHistory = false;
  function withGraduationHistory(update) {
    keepGraduationHistory = true;
    try {
      update();
    } finally {
      keepGraduationHistory = false;
    }
  }

  function renderPlannerView(state, demand) {
    const plan = E.buildFullPlan(state, demand, ui.plannerSolutionIdx);
    const demandSummary = `${demand.itemList.length} 种，共 ${demand.totalCount} 件`;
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
              const cs = state.charState[charId] || { buildId: 'official' };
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
                const isOwned = E.isEquipGraduated(cs, eqId);
                const statusChip = `<span class="chip ${isOwned ? 'chip-ok' : ''}" style="font-size:10.5px;">${isOwned ? '已毕业' : '待刷'}</span>`;

                return `
                  <div class="slot-row ${isOwned ? 'owned' : ''}">
                    <div class="slot-row-main">
                      <input type="checkbox" class="slot-checkbox" ${isOwned ? 'checked' : ''} data-action="toggle-slot-owned" data-char="${esc(charId)}" data-slot="${slot}" title="勾选标记为已毕业" />
                      <span class="slot-label">${D.SLOTS[slot].short}</span>
                      <button type="button" class="slot-eq-btn" data-action="inspect-equip" data-eq="${esc(eqId)}" title="点击查看此装备掉落途径与属性">
                        ${eq ? esc(eq.name) : '未指定'}
                        ${eq && eq.element ? renderElChip(eq.element) : ''}
                        ${isCustom ? '<span class="chip" style="font-size:10px;padding:0 3px;">自选</span>' : ''}
                      </button>
                    </div>
                    <div class="slot-row-right">
                      ${statusChip}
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
          <p>在左侧添加角色，或取消已毕业部位的勾选，即可重新生成刷取方案。</p>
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
            return b.totalExpectedDrops - a.totalExpectedDrops;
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
        const activeSol = plan.activeSolution;

        const solTabsHtml =
          eqCover.solutions.length > 1
            ? `
              <div class="solution-tabs">
                ${eqCover.solutions
                  .map(
                    (sol, i) => `
                  <button type="button" class="solution-tab ${sol === activeSol ? 'active' : ''}" data-action="set-solution-idx" data-val="${i}">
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
              <span><strong>待刷装备：${demandSummary}</strong>。覆盖全部种类最少只需刷 <strong style="color:var(--mark-gold);font-size:15px;">${eqCover.minCount} 个装备副本</strong>（共找到 ${eqCover.totalEquivalentCount} 组最少副本等价组合）。</span>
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
                          <strong><button type="button" class="dungeon-title-btn" ${dungeonDetailAttrs(ev)}>${esc(d.name)}</button></strong>
                          <span class="chip chip-equip">命中 ${ev.hitCount} 件</span>
                          <span class="prob-badge">期望 ${E.fmtNum(ev.totalExpectedDrops, 3)}</span>
                        </div>
                        <div class="hit-owners">
                          ${ev.matchedItems.map((m) => renderTrackItem(m)).join('')}
                        </div>
                      </div>
                      <button type="button" class="btn btn-sm" ${dungeonDetailAttrs(ev)}>详表</button>
                    </div>
                  `;
                })
                .join('')}
            </div>
          `;

        const crisisTrackHtml = !crisisSol
          ? `<div class="search-item-meta">${
              ui.crisisTrackMode === 'remaining'
                ? '你所有的待刷武器/饰品已被左侧必刷的上/下装装备本顺带覆盖！若想用每周晶钥石提速（饰品单次期望 2.67×），可切换到「全部饰品/武器」。'
                : '当前待刷清单中没有耳环、戒指或武器需求。'
            }</div>`
          : `
            <div class="search-item-meta" style="margin-bottom:8px;">
              常规危机讨伐不掉上下装，<strong>饰品单次期望为装备本的 2.67 倍</strong>。最少需刷 <strong>${crisisSol.count} 组常规危机讨伐</strong>，括号内为单次至少获得一件的概率：
            </div>
            <div style="display:flex;flex-direction:column;gap:8px;">
              ${crisisSol.dungeons
                .map((ev) => {
                  const d = ev.dungeon;
                  return `
                    <div class="hit-item-row">
                      <div class="hit-item-left">
                        <div class="hit-item-top">
                          <strong><button type="button" class="dungeon-title-btn" ${dungeonDetailAttrs(ev)}>${esc(dungeonDisplayName(d, diff))}</button></strong>
                          <span class="chip chip-crisis">${esc(d.boss)}</span>
                          <span class="prob-badge">期望 ${E.fmtNum(ev.totalExpectedDrops, 3)}</span>
                        </div>
                        <div class="hit-owners">
                          ${ev.matchedItems.map((m) => renderTrackItem(m, true)).join('')}
                        </div>
                      </div>
                      <button type="button" class="btn btn-sm" ${dungeonDetailAttrs(ev)}>详表</button>
                    </div>
                  `;
                })
                .join('')}
            </div>
          `;

        const bestSuddenExpected = plan.suddenEvals.length > 0 ? plan.suddenEvals[0].totalExpectedDrops : 0;
        const isSuddenTie =
          plan.suddenEvals.length > 1 &&
          bestSuddenExpected > 0 &&
          Math.abs(plan.suddenEvals[0].totalExpectedDrops - plan.suddenEvals[1].totalExpectedDrops) <= 1e-6;

        const suddenHtml = plan.suddenEvals
          .map((ev, idx) => {
            const isTop = bestSuddenExpected > 0 && Math.abs(ev.totalExpectedDrops - bestSuddenExpected) <= 1e-6;
            const isWin = isTop && (isSuddenTie || idx === 0);
            const badgeText = isWin ? (isSuddenTie ? '单次期望持平' : '异辉晶钥石首选') : '大混池';
            const d = ev.dungeon;
            return `
              <div class="sudden-card ${isWin ? 'winner' : ''}">
                <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;margin-bottom:4px;">
                  <strong><button type="button" class="dungeon-title-btn" ${dungeonDetailAttrs(ev)}>${esc(dungeonDisplayName(d, diff))}</button></strong>
                  <span class="chip ${isWin ? 'chip-box' : ''}">${badgeText}</span>
                </div>
                <div class="search-item-meta">首领：${esc(d.boss)} · 命中 <strong>${ev.hitCount}</strong> 件目标</div>
                <div style="margin-top:6px;display:flex;gap:12px;font-size:12px;">
                  <span>合计期望 <strong class="num" style="color:var(--mark-gold)">${E.fmtNum(ev.totalExpectedDrops, 3)}</strong></span>
                  <span>单次至少出1件 <strong class="num">${E.fmtPct(ev.atLeastOneHitProb, 1)}</strong></span>
                </div>
                ${
                  ev.hitCount > 0
                    ? `<div class="hit-owners" style="margin-top:6px;">${ev.matchedItems.map((m) => renderTrackItem(m)).join('')}</div>`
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
          <section class="paper-card accent-stripe-amber track-advice">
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
                  <h3 class="track-title"><span class="chip chip-crisis">晶钥石路线</span> 饰品单次期望 ×2.67</h3>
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

    const last = graduationHistory[graduationHistory.length - 1];
    if (last) {
      rightBodyHtml += `
        <div class="track-feedback" role="status">
          ✓ ${esc(D.CHAR_MAP[last.char].name)} · ${esc(D.EQUIP_MAP[last.eq].name)} 已毕业
          <button type="button" data-action="undo-track">撤销</button>
        </div>`;
    }

    return `
      <div class="page-header">
        <div class="page-title-block">
          <h1 class="page-title">多角色跨套装刷取规划</h1>
          <p class="page-desc">选择角色，勾选已毕业的部位。系统会为剩余部位计算最少副本组合，并对比装备本与危机讨伐的收益。</p>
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
              <div class="char-selector-grid" id="plannerCharGrid">${pickerBtns}</div>
            </div>
          </section>

          <div class="demand-char-list">${selectedCardsHtml}</div>
        </aside>

        <!-- 右侧：实时计算结果与方案视图 -->
        <div class="planner-right">
          <div class="kpi-strip">
            <div class="kpi-box">
              <div class="kpi-label">待刷装备</div>
              <div class="kpi-value" style="font-size:16px;">${demandSummary}</div>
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
              <div class="kpi-sub">饰品单次期望 = 装备本 × 2.67</div>
            </div>
            <div class="kpi-box">
              <div class="kpi-label">当前难度金装单次期望</div>
              <div class="kpi-value">${diff === 'lv80' ? '1.32/次' : '0.48/次'}</div>
              <div class="kpi-sub">${diff === 'lv80' ? 'Lv.80 满级档 · Slot1 保底金' : 'Lv.70 次级档 · 无保底金'}</div>
            </div>
          </div>

          <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px;">
            <div class="segmented">
              <button type="button" class="${state.plannerSubTab === 'cover' ? 'active' : ''}" data-action="set-field" data-field="plannerSubTab" data-val="cover">最优集合覆盖 &amp; 三轨协同</button>
              <button type="button" class="${state.plannerSubTab === 'ranking' ? 'active' : ''}" data-action="set-field" data-field="plannerSubTab" data-val="ranking">单副本效率排行榜 (${plan.allRankings.length})</button>
            </div>
            <span class="search-item-meta">提示：在副本卡片中点击「✓毕业」可直接打勾并重算方案</span>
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
    const selCharMeta = selChar ? getCharBuildMeta(selChar.id, state.charState[selChar.id]) : null;
    const selCharSlots = selCharMeta ? selCharMeta.effSlots : null;

    const charOptions =
      `<option value="" ${!selChar ? 'selected' : ''}>请选择角色…</option>` +
      D.CHARACTERS.map(
        (ch) => `<option value="${esc(ch.id)}" ${selChar && ch.id === selChar.id ? 'selected' : ''}>${ch.rarity}★ ${esc(ch.name)} (${ch.elements.join('/')})</option>`
      ).join('');

    const charQuickSlotsHtml = selCharSlots
      ? D.SLOT_ORDER.map((slot) => {
          const eqId = selCharSlots[slot];
          const active = state.compareItems.includes(eqId);
          return `
            <button type="button" class="char-pick-btn ${active ? 'selected' : ''}" data-action="toggle-compare-item" data-eq="${esc(eqId)}">
              <span>[${D.SLOTS[slot].short}] ${esc(eqId)}</span>
            </button>
          `;
        }).join('')
      : `<span class="search-item-meta">选择一名角色后，可在此快速勾选其当前配装的 5 件装备。</span>`;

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
              ${
                selCharMeta && (selCharMeta.baseBuild.id !== 'official' || selCharMeta.hasCustom)
                  ? `<div class="search-item-meta">当前生效配装：<strong>${esc(selCharMeta.baseBuild.label)}</strong>${selCharMeta.hasCustom ? ' · 含自选替换' : ''}</div>`
                  : ''
              }
              <div style="display:flex;flex-wrap:wrap;gap:6px;">${charQuickSlotsHtml}</div>
              ${
                selChar
                  ? `<div style="display:flex;flex-wrap:wrap;gap:6px;">
                      <button type="button" class="btn btn-sm btn-primary" data-action="compare-load-char-all" data-char="${esc(selChar.id)}">全选</button>
                      <button type="button" class="btn btn-sm" data-action="compare-load-char-acc" data-char="${esc(selChar.id)}">添加耳环+戒指</button>
                      <button type="button" class="btn btn-sm btn-ghost" data-action="clear-compare-items">清空</button>
                    </div>`
                  : ''
              }
            </div>
          </section>

          <section class="paper-card">
            <div class="paper-card-hd">
              <h2 class="paper-card-title">自由挑选任意装备</h2>
              <span class="search-item-meta num">共 ${freeEquipList.length} 件</span>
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
              <div class="char-selector-grid" id="compareEquipGrid" style="max-height:280px;">${freeEquipBtns || '<span class="search-item-meta">没有符合条件的装备</span>'}</div>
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

  function countGraduated(slots, cs) {
    return D.SLOT_ORDER.filter((slot) => E.isEquipGraduated(cs, slots[slot])).length;
  }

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
        const cs = state.charState[ch.id];
        const { baseBuild, effSlots, hasCustom } = getCharBuildMeta(ch.id, cs);
        const ownedCount = cs ? countGraduated(effSlots, cs) : 0;
        const buildPrefix = baseBuild.id === 'official' ? '官方金装' : baseBuild.label;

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
              <button type="button" class="chip char-owned-chip char-owned-btn num ${ownedCount === 5 ? 'chip-ok' : ''}" data-action="edit-char-progress" data-char="${esc(ch.id)}" title="点击编辑 ${esc(ch.name)} 已毕业的装备部位">${ownedCount}/5</button>
            </div>

            <div class="char-card-bd">
              <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;font-size:12px;">
                <span style="color:var(--muted)">${esc(buildPrefix)}：<strong>${esc(baseBuild.setNote)}</strong></span>
                ${hasCustom ? `<span class="chip" style="font-size:10.5px;padding:0 5px;">含自选</span>` : ''}
              </div>
              <div class="char-mini-slots">
                <div class="char-mini-slot-row char-mini-slot-row-single">
                  ${renderEquipPill(effSlots.weapon)}
                </div>
                <div class="char-mini-slot-row char-mini-slot-row-pair">
                  ${renderEquipPill(effSlots.top)}
                  ${renderEquipPill(effSlots.bottom)}
                </div>
                <div class="char-mini-slot-row char-mini-slot-row-pair">
                  ${renderEquipPill(effSlots.earring)}
                  ${renderEquipPill(effSlots.ring)}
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
  // 视图 04：副本与装备反查（装备反查 / 副本总表 / 套装与锻造速查）
  // =========================================================================

  function renderSuddenDropSummary(dungeon, diff) {
    // 同一突发危机池内，金色饰品之间、金色武器之间分别同率。
    const goldIds = Object.keys(dungeon.drops).filter((id) => dungeon.drops[id].rarity === 5);
    const accessory = E.getDropProb(dungeon, goldIds.find((id) => dungeon.drops[id].category !== 'weapon'), diff);
    const weapon = E.getDropProb(dungeon, goldIds.find((id) => dungeon.drops[id].category === 'weapon'), diff);
    const slotRateText = diff === 'lv70' ? `3位各 ${E.fmtPct(accessory.slot1, 2)}` : `Slot1 ${E.fmtPct(accessory.slot1, 2)}`;
    return `${diff === 'lv70' ? 'Lv.70' : 'Lv.80'} 单件金色饰品期望 <strong>${E.fmtNum(accessory.expectedPerRun, 4)}</strong>（${slotRateText}）· 单把金色武器期望 <strong>${E.fmtNum(weapon.expectedPerRun, 3)}</strong>`;
  }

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
                <div class="search-item-meta" style="margin-top:4px;">${renderSuddenDropSummary(d, diff)}</div>
              </div>
            `
              )
              .join('')}
          </div>
        </div>
      `;
    } else {
      // 套装图鉴 + 锻造铺概率参考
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
      `;
    }

    return `
      <div class="page-header">
        <div class="page-title-block">
          <h1 class="page-title">副本与装备双向反查档案</h1>
          <p class="page-desc">刷出某件金装不知道给谁用？在这里反查全部适用角色与精确掉率；或查阅完整 10 组副本总表、套装效果与锻造数据。</p>
        </div>
        <div class="segmented">
          <button type="button" class="${sub === 'equip' ? 'active' : ''}" data-action="set-field" data-field="archiveSubTab" data-val="equip">装备反查（给谁用）</button>
          <button type="button" class="${sub === 'dungeon' ? 'active' : ''}" data-action="set-field" data-field="archiveSubTab" data-val="dungeon">副本掉落总表</button>
          <button type="button" class="${sub === 'sets' ? 'active' : ''}" data-action="set-field" data-field="archiveSubTab" data-val="sets">套装 &amp; 锻造速查</button>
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
    else if (prev.type === 'dungeon') openDungeonModal(prev.args[0], { ...opts, showNon5: prev.showNon5 });
    else if (prev.type === 'slot') openSlotPickerModal(prev.args[0], prev.args[1], opts);
    else if (prev.type === 'save') openSaveModal(opts);
  }

  function openCharModal(charId, opts) {
    const ch = D.CHAR_MAP[charId];
    if (!ch) return;
    const state = S.getState();
    const inBox = state.boxChars.includes(charId);
    const inPlan = state.selectedChars.includes(charId);
    const cs = state.charState[charId] || null;
    const { baseBuild: curBuild, hasCustom } = getCharBuildMeta(charId, cs);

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
        const isBaseMatch = curBuild && curBuild.id === b.id;
        const isActiveExact = inPlan && isBaseMatch && !hasCustom;
        const isBaseWithCustom = isBaseMatch && hasCustom;
        const btnClass = isActiveExact ? 'btn-ok' : isBaseWithCustom ? '' : 'btn-primary';
        const btnLabel = isActiveExact
          ? '✓ 规划器当前方案'
          : isBaseWithCustom
            ? inPlan
              ? '恢复此预设（清空自选）'
              : '加入待刷并恢复此预设'
            : inPlan
              ? '切换为此方案'
              : '加入待刷并使用此方案';
        return `
          <div class="paper-card" style="${isActiveExact ? 'border-color:var(--mark-gold);' : ''}">
            <div class="paper-card-hd">
              <div>
                <strong>${esc(b.label)}</strong>
                <span class="chip" style="margin-left:6px;">${esc(b.source)}</span>
                ${isBaseWithCustom ? `<span class="chip" style="margin-left:4px;">当前含自选替换</span>` : ''}
                <div class="search-item-meta">${esc(b.setNote)}</div>
              </div>
              <button type="button" class="btn btn-sm ${btnClass}" data-action="modal-apply-build" data-char="${esc(charId)}" data-build="${esc(b.id)}">
                ${btnLabel}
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

    const ownedCount = countGraduated(E.getEffectiveCharSlots(charId, cs), cs);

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
    const ownedCount = countGraduated(effSlots, cs);

    const titleHtml = `
      <div class="char-modal-title">
        ${renderCharAvatar(ch, { size: 'md' })}
        <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;min-width:0;">
          <h2 class="modal-title">${esc(ch.name)} · 刷取进度编辑</h2>
          <span class="chip chip-r${ch.rarity}">${ch.rarity}★</span>
          ${ch.elements.map(renderElChip).join('')}
          <span class="chip num ${ownedCount === 5 ? 'chip-ok' : ''}">${ownedCount}/5 已毕业</span>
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
      const isOwned = E.isEquipGraduated(cs, eqId);
      const rightControls = `
          <button type="button" class="btn btn-sm ${isOwned ? 'btn-ok' : ''}" data-action="toggle-slot-owned-btn" data-char="${esc(charId)}" data-slot="${slot}">
            ${isOwned ? '✓ 已毕业' : '待刷'}
          </button>
        `;

      return `
        <div class="slot-row progress-slot-row ${isOwned ? 'owned' : ''}">
          <div class="slot-row-main">
            <input type="checkbox" class="slot-checkbox" ${isOwned ? 'checked' : ''} data-action="toggle-slot-owned" data-char="${esc(charId)}" data-slot="${slot}" aria-label="标记 ${esc(ch.name)} 的${D.SLOTS[slot].name}已毕业" />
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
          <button type="button" class="btn btn-sm" data-action="char-owned-bulk" data-char="${esc(charId)}" data-val="false">全待刷</button>
          <button type="button" class="btn btn-sm btn-ok" data-action="char-owned-bulk" data-char="${esc(charId)}" data-val="true">全毕业</button>
        </div>
      </div>

      <section class="paper-card">
        <div class="slot-checklist">${slotRowsHtml}</div>
      </section>

      <div class="progress-modal-ft">
        <span class="search-item-meta">毕业进度按角色和装备分别保存。换回原装备时会恢复原进度，批量操作只影响当前配装。</span>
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
    // 命中紫装时只展开本次详情，保留用户手动设置的显示偏好。
    const showNon5 = opts?.showNon5 ?? ui.dungeonModalShowNon5;
    const visibleDrops = showNon5 ? allDrops : allDrops.filter((item) => item.eq.rarity === 5);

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
          ${esc(d.subName)}${d.pairedName ? ` · 对应${d.type === 'equip' ? '常规危机讨伐' : '装备副本'}：<strong>${esc(pairedDungeonDisplayName(d, diff))}</strong>` : ''}
          · 当前显示 <strong>${visibleDrops.length}</strong> / ${allDrops.length} 件
        </div>
        ${
          non5Count > 0
            ? `<label class="toggle-chip ${showNon5 ? 'active' : ''}">
                <input type="checkbox" ${showNon5 ? 'checked' : ''} data-action="toggle-dungeon-modal-non5" data-dungeon="${esc(d.id)}" />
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

    openModal(titleHtml, bodyHtml, { type: 'dungeon', args: [dungeonId], label: displayName, showNon5 }, opts);
  }

  function openSlotPickerModal(charId, slot, opts) {
    const ch = D.CHAR_MAP[charId];
    if (!ch) return;
    const cs = S.getState().charState[charId];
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

    if (info.localSaveError) {
      elSaveModalBtn.classList.add('is-warn');
      elSaveStatusDot.classList.add('dot-err');
      elSaveStatusDot.hidden = false;
      elSaveStatusTag.textContent = '浏览器存档异常';
      elSaveStatusTag.hidden = false;
      elSaveModalBtn.title = info.localSaveError;
    } else if (info.status === 'syncing') {
      elSaveModalBtn.classList.add('is-syncing');
      elSaveStatusDot.classList.add('dot-syncing');
      elSaveStatusDot.hidden = false;
      elSaveStatusTag.textContent = '同步中';
      elSaveStatusTag.hidden = false;
      elSaveModalBtn.title = `正在同步本地存档文件 ${info.fileName}…`;
    } else if (info.bound && info.status === 'synced' && !info.dirty) {
      elSaveModalBtn.classList.add('is-synced');
      elSaveStatusDot.classList.add('dot-ok');
      elSaveStatusDot.hidden = false;
      elSaveStatusTag.textContent = '已同步';
      elSaveStatusTag.hidden = false;
      elSaveModalBtn.title = `已自动同步至本地文件：${info.fileName}（上次同步：${fmtBackupTime(info.lastBackupAt)}）`;
    } else if (info.status === 'review') {
      elSaveModalBtn.classList.add('is-dirty');
      elSaveStatusDot.classList.add('dot-warn');
      elSaveStatusDot.hidden = false;
      elSaveStatusTag.textContent = '待确认';
      elSaveStatusTag.hidden = false;
      elSaveModalBtn.title = '当前进度已保存在浏览器，请确认是否更新绑定文件';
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
      elSaveStatusTag.textContent = info.conflict ? '同步冲突' : '同步暂停';
      elSaveStatusTag.hidden = false;
      elSaveModalBtn.title = info.lastError || '请重新绑定或手动导出';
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

  function describeProgress(state) {
    const count = Object.values(state.charState).reduce((n, cs) => n + cs.graduatedEquips.length, 0);
    return `Box ${state.boxChars.length} 人 · 待刷 ${state.selectedChars.length} 人 · 毕业 ${count} 件`;
  }

  function buildSaveSyncPanelHtml(info) {
    const backupNote = info.localSaveError
      ? `<strong style="color:var(--red)">${esc(info.localSaveError)}</strong>`
      : info.status === 'review' ? '当前进度已保存在浏览器，文件自动同步已暂停。'
      : info.lastError && info.bound ? '自动同步已暂停，当前进度可手动导出。'
      : info.lastBackupAt
        ? `上次备份：<strong>${esc(fmtBackupTime(info.lastBackupAt))}</strong>${info.dirty ? ' · <span style="color:var(--warn);font-weight:700;">此后有新改动未备份</span>' : ' · <span style="color:var(--ok);font-weight:700;">已是最新</span>'}`
        : info.dirty
          ? `<span style="color:var(--warn);font-weight:700;">当前有尚未备份的存档数据</span>，建议绑定本地文件或导出存档，避免清理浏览器记录时丢失。`
          : `尚未进行过本地文件备份（当前无待备份的新改动）。`;

    if (!info.supported) {
      return `
        <section class="paper-card save-sync-card">
          <div class="paper-card-hd">
            <h3 class="paper-card-title">本地文件自动同步</h3>
            <span class="chip">当前环境支持手动备份</span>
          </div>
          <div class="paper-card-bd" style="display:flex;flex-direction:column;gap:6px;font-size:12.5px;">
            <div>${backupNote}</div>
            <div class="search-item-meta">
              当前浏览器无法自动同步本地文件。可用下方的「导出存档」保存 JSON，换设备后选择「导入存档」。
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
        选择电脑上任意一个 <code>.json</code> 文件（也可放在 OneDrive / 坚果云目录）完成一次性绑定。绑定后每次增删 Box、待刷或勾选毕业，都会<strong>自动静默写入该本地文件</strong>，遇到冲突会暂停并保留双方进度。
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
        badgeHtml = `<span class="chip">正在同步…</span>`;
        stripeClass = 'accent-stripe-blue';
      } else if (info.status === 'review') {
        badgeHtml = '<span class="chip chip-warn">待确认</span>';
      } else if (info.status === 'need-permission') {
        badgeHtml = `<span class="chip chip-warn">需要授权续联</span>`;
        stripeClass = 'accent-stripe-amber';
      } else if (info.status === 'error') {
        badgeHtml = `<span class="chip chip-warn">同步暂停</span>`;
        stripeClass = 'accent-stripe-amber';
      }

      detailHtml = `
        <div class="save-sync-file-row">
          <span>已绑定文件：<code>${esc(info.fileName)}</code></span>
          ${info.lastError ? `<span style="color:var(--red);font-size:12px;">${esc(info.lastError)}</span>` : ''}
        </div>
        ${
          info.status === 'review'
            ? `<div><strong>${info.review === 'restore' ? '已恢复历史版本。' : info.review === 'import' ? '已导入存档。' : ''}</strong>是否用当前进度更新绑定文件？</div>`
            : info.status === 'need-permission'
            ? `<div class="search-item-meta">出于浏览器安全策略，重新打开网页后需点击一次下方按钮重新授权，之后本页内的所有改动都会自动静默写入。</div>`
              : info.status === 'error'
                ? ''
                : `<div class="search-item-meta">每次写入前会先检查文件。其他设备更新后，可点「检查并同步」读取变化。</div>`
        }
        ${info.conflict ? `<div class="search-item-meta">
          浏览器 · ${describeProgress(S.getState())}<br>
          文件 · ${describeProgress(JSON.parse(info.conflict.remote))}<br>
          可从下方「历史版本」下载两份存档进行对比。
        </div>` : ''}
        <div class="save-sync-actions">
          ${info.conflict ? '<button type="button" class="btn btn-primary" id="btnKeepBrowser">保留浏览器进度</button>' : ''}
          ${
            info.status === 'review'
              ? `<button type="button" class="btn btn-primary" id="btnUpdateReviewedFile">更新本地文件</button>
                 <button type="button" class="btn" id="btnDeferFile">暂不同步</button>`
              : info.status === 'need-permission'
              ? `<button type="button" class="btn btn-primary" id="btnReauthFile">授权继续自动同步</button>`
              : `<button type="button" class="btn btn-ok" id="btnSyncNowFile" ${info.localSaveError ? 'disabled' : ''}>检查并同步</button>`
          }
          ${info.status === 'error' ? `<button type="button" class="btn" id="btnLoadBoundFile">${info.conflict ? '使用文件进度' : '从本地文件重新读取'}</button>` : ''}
          <button type="button" class="btn" id="btnBindNewFile">更换绑定文件</button>
          <button type="button" class="btn btn-ghost" id="btnUnbindFile">解除绑定</button>
        </div>
      `;
    }

    return `
      <section class="paper-card save-sync-card ${stripeClass}">
        <div class="paper-card-hd">
          <h3 class="paper-card-title">本地文件自动同步</h3>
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
    const update = document.getElementById('btnUpdateReviewedFile');
    if (update) update.onclick = async () => {
      try {
        const st = await S.updateReviewedFile();
        showToast(`已更新「${st.fileName}」并恢复自动同步`);
      } catch (err) { showToast(err.message); }
    };
    const defer = document.getElementById('btnDeferFile');
    if (defer) defer.onclick = () => {
      closeModal();
      showToast('已保留浏览器进度，可稍后在存档管理中更新文件');
    };

    const keep = document.getElementById('btnKeepBrowser');
    if (keep) keep.onclick = async () => {
      try {
        const result = await S.keepBrowserVersion((name) =>
          window.confirm(`确定用浏览器进度覆盖「${name}」？两份进度均已保留在历史版本中。`));
        if (!result) return;
        showToast('已保留浏览器进度并同步文件');
      } catch (err) { showToast(err.message); }
    };

    const btnBindNew = document.getElementById('btnBindNewFile');
    if (btnBindNew) {
      btnBindNew.onclick = async () => {
        try {
          const st = await S.bindNewLocalFile();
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
          const res = await S.bindExistingLocalFile((name) =>
            window.confirm(`确定使用「${name}」替换当前进度并绑定？原进度会保留在历史版本中。`));
          if (!res) return;
          if (res.status.permission !== 'granted') return showToast('已读取文件，需要授权才能自动同步');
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
          showToast(`已与「${st.fileName}」同步`);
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
          const st = await S.loadFromBoundFile((name) =>
            window.confirm(`确定用「${name}」中的最新进度替换浏览器进度？原进度会保留在历史版本中。`));
          if (!st) return;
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
        try { await S.unbindLocalFile(); }
        catch (err) { showToast(err.message); return; }
        showToast('已解除本地文件绑定（本地磁盘文件不会被删除）');
      };
    }
  }

  function downloadSave(json, label) {
    const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `ap-gear-archive-${label}-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function refreshHistory() {
    const panel = document.getElementById('saveHistory');
    if (!panel?.open) return;
    const list = panel.querySelector('#saveHistoryList');
    try {
      const records = await S.listHistory();
      list.innerHTML = records.map((item) => `
        <div class="save-sync-file-row">
          <span>#${item.id} · ${esc(fmtBackupTime(item.at))} · ${esc(item.reason)}</span>
          <div class="save-sync-actions">
            <button class="btn" data-download-save="${item.id}">下载</button>
            <button class="btn" data-restore-save="${item.id}">恢复</button>
          </div>
        </div>`).join('') || '还没有历史版本';
    } catch (err) { list.textContent = err.message; }
  }

  function finishSave(message) {
    const status = S.getSyncStatus();
    if (status.localSaveError || status.notice) return showToast(status.localSaveError || status.notice);
    if (status.status === 'review' && status.supported) {
      const historyPanel = document.getElementById('saveHistory');
      if (historyPanel) historyPanel.open = false;
      elModalBody.scrollTop = 0;
    } else {
      closeModal();
    }
    showToast(message);
  }

  function wireHistory() {
    const panel = document.getElementById('saveHistory');
    panel.ontoggle = refreshHistory;
    panel.onclick = async (event) => {
      const { downloadSave: download, restoreSave: restore } = event.target.dataset;
      try {
        if (download) downloadSave((await S.getHistory(Number(download))).json, 'history-' + download);
        if (restore && window.confirm('确定恢复此版本？会保留恢复前的进度并暂停文件自动写入。')) {
          await S.restoreHistory(Number(restore));
          finishSave('已恢复历史版本');
        }
      } catch (err) { showToast(err.message); }
    };
  }

  function openSaveModal(opts) {
    const state = S.getState();
    const sync = S.getSyncStatus();
    const titleHtml = `<h2 class="modal-title">存档管理</h2>`;
    const bodyHtml = `
      <div class="search-item-meta" id="saveSummaryMeta">
        当前存档包含：<strong>${state.boxChars.length} 名</strong> Box 角色、<strong>${state.selectedChars.length} 名</strong> 待刷清单角色及所有部位进度。
      </div>
      <div id="saveSyncPanel">${buildSaveSyncPanelHtml(sync)}</div>
      <details class="save-manual-details" id="saveHistory">
        <summary class="save-manual-summary">历史版本与恢复</summary>
        <div class="save-manual-body">
          <div class="search-item-meta">进度有变化时每 5 分钟最多保存一次自动快照，保留最近 50 份。清空、导入、恢复或冲突时另存快照。清除网站数据会删除历史，请另存 JSON。</div>
          <div id="saveHistoryList" style="max-height:16rem;overflow:auto"></div>
        </div>
      </details>
      <section class="save-sync-file-row" aria-label="手动备份与迁移">
        <div>
          <strong>手动备份与迁移</strong>
          <div class="search-item-meta">支持导入旧版 JSON 存档</div>
        </div>
        <div class="save-sync-actions">
          <button type="button" class="btn btn-primary" id="btnDownloadJson">导出存档</button>
          <button type="button" class="btn" id="btnImportJson">导入存档</button>
          <input type="file" accept=".json,application/json" id="fileImportJson" hidden />
        </div>
      </section>
      <div style="display:flex;justify-content:flex-end;flex-wrap:wrap;gap:8px;padding-top:4px;border-top:1px solid var(--line);">
        <button type="button" class="btn btn-danger" id="btnResetProgress" ${sync.canResetProgress ? '' : 'disabled'}>清空待刷与进度</button>
        <button type="button" class="btn btn-danger" id="btnResetAll">恢复初始默认</button>
      </div>
    `;
    openModal(titleHtml, bodyHtml, { type: 'save', args: [], label: '存档管理' }, Object.assign({ resetHistory: true }, opts));

    wireSaveSyncPanelEvents();
    wireHistory();

    document.getElementById('btnDownloadJson').onclick = () => {
      downloadSave(S.exportJSON(), 'backup');
      S.markBackedUp('download');
      showToast('已发起下载，请确认文件已保存');
    };

    const fileInput = document.getElementById('fileImportJson');
    document.getElementById('btnImportJson').onclick = () => fileInput.click();
    fileInput.onchange = async () => {
      const file = fileInput.files[0];
      if (!file) return;
      fileInput.value = '';
      try {
        const text = await file.text();
        const bound = S.getSyncStatus().bound;
        const warning = bound ? '绑定文件将暂停自动写入。' : '';
        if (!window.confirm(`确定导入「${file.name}」并替换当前进度？原进度会保留在历史版本中。${warning}`)) return;
        const { migrated } = S.importJSON(text);
        await S.whenIdle();
        finishSave(migrated ? '已导入并升级为新版格式' : '存档导入成功');
      } catch (err) {
        showToast(err instanceof SyntaxError ? '导入失败：JSON 格式无效' : err.message);
      }
    };
    document.getElementById('btnResetProgress').onclick = async () => {
      const sync = S.getSyncStatus();
      const fileWarn =
        sync.bound
          ? `\n\n注意：下次同步时也会更新绑定文件「${sync.fileName}」。`
          : '';
      if (!window.confirm(`确定要清空待刷清单和所有装备的毕业进度吗？将保留「我的 Box」、配装方案和自选装备。${fileWarn}`)) return;
      if (!S.resetProgressOnly()) return showToast('浏览器存档异常，请先导出进度并恢复存档。');
      await S.whenIdle();
      finishSave('已清空待刷清单和毕业进度，保留 Box 和配装');
    };
    document.getElementById('btnResetAll').onclick = async () => {
      const sync = S.getSyncStatus();
      const fileWarn =
        sync.bound
          ? `\n\n注意：下次同步时也会清空绑定文件「${sync.fileName}」。`
          : '';
      if (!window.confirm(`确定要恢复初始默认配置吗？这会清空「我的 Box」、待刷清单、全部配装与毕业进度。${fileWarn}`)) return;
      S.resetAll();
      await S.whenIdle();
      finishSave('已恢复初始默认配置');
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
      const diff = S.getState().difficulty;
      html += `<div class="search-group-title">副本 / 首领</div>`;
      html += dungeons
        .map((d) => {
          const displayName = dungeonDisplayName(d, diff);
          const altName = diff === 'lv70' ? d.name : d.lv70Name;
          const altSuffix =
            altName && altName !== displayName && altName.toLowerCase().includes(q)
              ? ` · ${diff === 'lv70' ? 'Lv.80' : 'Lv.70'}：${altName}`
              : '';
          return `
          <button type="button" class="search-item" data-search-type="dungeon" data-id="${esc(d.id)}">
            <span><strong>${esc(displayName)}</strong></span>
            <span class="search-item-meta">${esc(d.typeLabel)}${d.boss ? ' · ' + esc(d.boss) : ''}${esc(altSuffix)}</span>
          </button>
        `;
        })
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

  let lastRenderedTab = null;

  function render() {
    const state = S.getState();
    const preservedScrolls = {};
    if (lastRenderedTab === state.activeTab) {
      for (const id of ['plannerCharGrid', 'compareEquipGrid']) {
        const el = document.getElementById(id);
        if (el) preservedScrolls[id] = el.scrollTop;
      }
    }

    // 同步主题与顶部控件状态
    document.documentElement.setAttribute('data-theme', state.theme || 'light');
    elThemeLabel.textContent = state.theme === 'dark' ? '浅色' : '深色';

    document.querySelectorAll('.diff-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.diff === state.difficulty);
    });
    if (!elSearchDropdown.hidden) renderGlobalSearch(elSearchInput.value);

    document.querySelectorAll('.nav-tab').forEach((tab) => {
      tab.classList.toggle('active', tab.dataset.tab === state.activeTab);
    });

    const demand = E.collectDemand(state);
    elNavDemandBadge.textContent = String(demand.totalCount);
    elNavDemandBadge.classList.toggle('zero', demand.totalCount === 0);
    elNavDemandBadge.title = `待刷装备：${demand.itemList.length} 种，共 ${demand.totalCount} 件`;
    elNavBoxBadge.textContent = `Box ${state.boxChars.length}`;

    if (state.activeTab === 'planner') {
      elMain.innerHTML = renderPlannerView(state, demand);
    } else if (state.activeTab === 'compare') {
      elMain.innerHTML = renderCompareView(state);
    } else if (state.activeTab === 'characters') {
      elMain.innerHTML = renderCharactersView(state);
    } else {
      elMain.innerHTML = renderArchiveView(state);
    }

    lastRenderedTab = state.activeTab;
    for (const [id, top] of Object.entries(preservedScrolls)) {
      const el = document.getElementById(id);
      if (el) el.scrollTop = top;
    }

    if (!elModalBackdrop.hidden && currentModal && currentModal.type === 'char-progress') {
      openCharProgressModal(currentModal.args[0], { replace: true });
    }
  }

  // 全局点击委托
  document.addEventListener('click', (e) => {
    const target = e.target.closest('[data-action], [data-tab], [data-diff], [data-search-type]');
    if (!e.target.closest('#trackOwnerPicker, [data-action="pick-track-owner"]')) closeTrackPicker();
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
      case 'pick-track-owner':
        toggleTrackPicker(target);
        break;
      case 'close-track-picker':
        closeTrackPicker(true);
        break;
      case 'graduate-track':
      case 'mark-graduated': {
        const { char, eq } = target.dataset;
        graduationHistory.push({ char, eq });
        withGraduationHistory(() => S.markSlotGraduated(char, D.EQUIP_MAP[eq].slot));
        break;
      }
      case 'undo-track': {
        const last = graduationHistory.pop();
        if (last) withGraduationHistory(() => S.toggleSlotOwned(last.char, D.EQUIP_MAP[last.eq].slot));
        break;
      }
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
      case 'set-field': {
        const { field, val } = target.dataset;
        if (field === 'plannerSubTab') withGraduationHistory(() => S.setField(field, val));
        else S.setField(field, val);
        break;
      }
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
        openDungeonModal(target.dataset.dungeon, { showNon5: target.hasAttribute('data-show-non5') || ui.dungeonModalShowNon5 });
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
      case 'modal-apply-build': {
        const charId = target.dataset.char;
        const buildId = target.dataset.build;
        const st = S.getState();
        const inPlan = st.selectedChars.includes(charId);
        const { baseBuild, hasCustom } = getCharBuildMeta(charId, st.charState[charId]);
        const isBaseMatch = baseBuild && baseBuild.id === buildId;

        if (inPlan && isBaseMatch && !hasCustom) {
          showToast('当前规划器已采用此方案');
          break;
        }
        if (hasCustom || !isBaseMatch) {
          S.setCharBuild(charId, buildId);
        }
        if (!inPlan) {
          S.toggleSelectedChar(charId);
        }
        openCharModal(charId, { replace: true });
        showToast(isBaseMatch && hasCustom ? '已恢复该预设方案并清空自选部位' : '已应用该配装方案到规划器');
        break;
      }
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
      case 'compare-load-char-all':
      case 'compare-load-char-acc': {
        const charId = target.dataset.char;
        if (D.CHAR_MAP[charId]) {
          const st = S.getState();
          const effSlots = E.getEffectiveCharSlots(charId, st.charState[charId]);
          const slots = act === 'compare-load-char-acc' ? ['earring', 'ring'] : D.SLOT_ORDER;
          S.setCompareItems([...st.compareItems, ...slots.map((sl) => effSlots[sl])]);
        }
        break;
      }
      case 'send-char-to-compare': {
        const charId = target.dataset.char;
        const cs = S.getState().charState[charId];
        const effSlots = E.getEffectiveCharSlots(charId, cs);
        const unowned = D.SLOT_ORDER.filter((sl) => !E.isEquipGraduated(cs, effSlots[sl])).map((sl) => effSlots[sl]);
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

  const searchFields = {
    'compare-search-input': 'compareSearch',
    'char-search-input': 'charSearch',
    'arch-eq-search': 'archEqSearch'
  };

  function updateSearch(input) {
    const action = input.dataset.action;
    const field = searchFields[action];
    if (!field || ui[field] === input.value) return;

    const { selectionStart, selectionEnd } = input;
    ui[field] = input.value;
    render();
    const next = elMain.querySelector(`[data-action="${action}"]`);
    if (next) {
      next.focus({ preventScroll: true });
      next.setSelectionRange(selectionStart, selectionEnd);
    }
  }

  // render() 会替换输入框，输入法选词期间须保留原节点。
  let composingInput = null;
  elMain.addEventListener('compositionstart', (e) => {
    composingInput = e.target;
  });
  elMain.addEventListener('compositionend', (e) => {
    composingInput = null;
    updateSearch(e.target);
  });
  elMain.addEventListener('input', (e) => {
    if (e.isComposing || e.target === composingInput) return;
    updateSearch(e.target);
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
      if (document.getElementById('trackOwnerPicker')) closeTrackPicker(true);
      else if (!elModalBackdrop.hidden) closeModal();
      else elSearchDropdown.hidden = true;
    }
  });

  // 订阅状态变更与本地同步状态，首次渲染
  let lastNotifiedMissingErr = '';
  S.subscribe(() => {
    if (!keepGraduationHistory) graduationHistory.length = 0;
    render();
    const summary = document.getElementById('saveSummaryMeta');
    if (summary) summary.textContent = describeProgress(S.getState());
  });
  let lastNotice = '';
  S.subscribeSync((info) => {
    updateSaveStatusUI(info);
    if (info.notice && info.notice !== lastNotice) showToast(info.notice);
    lastNotice = info.notice;
    refreshHistory();
    if (!info.bound && info.lastError && info.lastError !== lastNotifiedMissingErr) {
      lastNotifiedMissingErr = info.lastError;
      if (elModalBackdrop.hidden || !currentModal || currentModal.type !== 'save') {
        showToast(info.lastError);
      }
    } else if (info.bound) {
      lastNotifiedMissingErr = '';
    }
    if (!elModalBackdrop.hidden && currentModal && currentModal.type === 'save') {
      const reset = document.getElementById('btnResetProgress');
      if (reset) reset.disabled = !info.canResetProgress;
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
