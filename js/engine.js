/**
 * 《蓝色星原：旅谣》刷取优化与概率计算引擎
 * - 精确计算 Lv.80 / Lv.70 各掉落位概率、单次期望、单次至少命中一件概率
 * - 精确求解多目标最小副本集合覆盖（支持列出所有等价最优组合并按期望与副产物排序）
 * - 体力（装备本）+ 晶钥石（常规危机）+ 异辉晶钥石（突发危机）三轨协同规划
 * - 低效孤立单件预警 & 副产物角色透视
 */

window.AP_ENGINE = (function () {
  const D = window.AP_DATA;

  /**
   * 计算角色当前生效的 5 部位配装（结合预设方案 + 自定义替换）
   */
  function getEffectiveCharSlots(charId, charState) {
    const ch = D.CHAR_MAP[charId];
    if (!ch) return {};
    const buildId = (charState && charState.buildId) || 'official';
    const baseBuild = ch.builds.find((b) => b.id === buildId) || ch.builds[0];
    const custom = (charState && charState.customSlots) || {};
    const slots = {};
    D.SLOT_ORDER.forEach((slot) => {
      slots[slot] = custom[slot] || (baseBuild && baseBuild.slots[slot]) || null;
    });
    return slots;
  }

  /**
   * 计算某部位在当前模式下的剩余需求件数（普通模式 0 或 1；追星模式按同名消耗表计算）
   */
  function getSlotCopiesNeeded(charState, slot, starMode) {
    if (!charState) return 1;
    if (!starMode) {
      return charState.owned && charState.owned[slot] ? 0 : 1;
    }
    const st = (charState.stars && charState.stars[slot]) || { cur: -1, target: 0 };
    const curTotal = st.cur < 0 ? 0 : D.STAR_UP_COSTS[Math.min(6, st.cur)].totalCopies;
    const targetTotal = D.STAR_UP_COSTS[Math.max(0, Math.min(6, st.target))].totalCopies;
    return Math.max(0, targetTotal - curTotal);
  }

  /**
   * 汇总当前选中的所有角色的待刷目标清单
   * 返回 { itemsMap, itemList, bySlotCount, totalCopies, charSummaries }
   */
  function collectDemand(state) {
    const itemsMap = {};
    const bySlotCount = { weapon: 0, top: 0, bottom: 0, earring: 0, ring: 0 };
    let totalCopies = 0;
    const charSummaries = [];

    (state.selectedChars || []).forEach((charId) => {
      const ch = D.CHAR_MAP[charId];
      if (!ch) return;
      const cs = (state.charState && state.charState[charId]) || null;
      const slots = getEffectiveCharSlots(charId, cs);
      let charRemainingSlots = 0;
      let charRemainingCopies = 0;

      D.SLOT_ORDER.forEach((slot) => {
        const eqId = slots[slot];
        if (!eqId || !D.EQUIP_MAP[eqId]) return;
        const copies = getSlotCopiesNeeded(cs, slot, state.starMode);
        if (copies <= 0) return;

        charRemainingSlots += 1;
        charRemainingCopies += copies;
        bySlotCount[slot] += 1;
        totalCopies += copies;

        if (!itemsMap[eqId]) {
          itemsMap[eqId] = {
            eqId,
            eq: D.EQUIP_MAP[eqId],
            owners: [],
            totalCopiesNeeded: 0
          };
        }
        itemsMap[eqId].owners.push({
          charId,
          charName: ch.name,
          charRarity: ch.rarity,
          slot,
          copiesNeeded: copies
        });
        itemsMap[eqId].totalCopiesNeeded += copies;
      });

      charSummaries.push({
        charId,
        charName: ch.name,
        remainingSlots: charRemainingSlots,
        remainingCopies: charRemainingCopies
      });
    });

    const itemList = Object.values(itemsMap).sort((a, b) => {
      const slotDiff = D.SLOTS[a.eq.slot].order - D.SLOTS[b.eq.slot].order;
      if (slotDiff !== 0) return slotDiff;
      return b.eq.rarity - a.eq.rarity;
    });

    return { itemsMap, itemList, bySlotCount, totalCopies, charSummaries };
  }

  /**
   * 计算单件装备在某副本、某难度下的精确掉落位概率与期望
   */
  function getDropProb(dungeon, eqId, difficulty) {
    const drop = dungeon.drops && dungeon.drops[eqId];
    if (!drop) return null;

    const isLv80 = difficulty !== 'lv70';
    let s1 = 0;
    let s2 = 0;
    let s3 = 0;

    if (drop.rarity === 5) {
      const w = drop.weight5;
      if (isLv80) {
        s1 = w;
        s2 = w * 0.16;
        s3 = w * 0.16;
      } else {
        s1 = w * 0.16;
        s2 = w * 0.16;
        s3 = w * 0.16;
      }
    } else if (drop.rarity === 4) {
      const w4 = drop.weight4;
      if (isLv80) {
        s1 = 0;
        s2 = w4 * 0.84;
        s3 = w4 * 0.84;
      } else {
        s1 = w4 * 0.84;
        s2 = w4 * 0.84;
        s3 = w4 * 0.84;
      }
    }

    const expectedPerRun = s1 + s2 + s3;
    const atLeastOneProb = 1 - (1 - s1) * (1 - s2) * (1 - s3);
    const expectedRunsForOne = atLeastOneProb > 0 ? 1 / atLeastOneProb : Infinity;

    return {
      eqId,
      rarity: drop.rarity,
      poolSize: drop.poolSize || null,
      slot1: s1,
      slot2: s2,
      slot3: s3,
      expectedPerRun,
      atLeastOneProb,
      expectedRunsForOne
    };
  }

  /**
   * 获取某件装备的所有角色推荐用途（可标注是否属于我的 Box）
   */
  function getEquipUsageWithBox(eqId, boxSet, includeGuide) {
    const u = D.EQUIP_USAGE[eqId] || { official: [], guide: [], mid4: [] };
    const map = new Map();

    u.official.forEach((entry) => {
      map.set(entry.charId, {
        charId: entry.charId,
        charName: entry.charName,
        rarity: entry.rarity,
        inBox: boxSet.has(entry.charId),
        isOfficial: true,
        isGuide: false,
        isMid4: false,
        tags: ['官方']
      });
    });

    if (includeGuide) {
      u.guide.forEach((entry) => {
        if (!map.has(entry.charId)) {
          map.set(entry.charId, {
            charId: entry.charId,
            charName: entry.charName,
            rarity: entry.rarity,
            inBox: boxSet.has(entry.charId),
            isOfficial: false,
            isGuide: true,
            isMid4: false,
            tags: ['社区']
          });
        } else {
          const existing = map.get(entry.charId);
          existing.isGuide = true;
          if (!existing.tags.includes('社区')) existing.tags.push('社区');
        }
      });
    }

    // 紫色装备展示过渡推荐角色
    if (D.EQUIP_MAP[eqId] && D.EQUIP_MAP[eqId].rarity === 4) {
      u.mid4.forEach((entry) => {
        if (!map.has(entry.charId)) {
          map.set(entry.charId, {
            charId: entry.charId,
            charName: entry.charName,
            rarity: entry.rarity,
            inBox: boxSet.has(entry.charId),
            isOfficial: false,
            isGuide: false,
            isMid4: true,
            tags: ['紫装过渡']
          });
        }
      });
    }

    return Array.from(map.values()).sort((a, b) => {
      if (a.inBox !== b.inBox) return a.inBox ? -1 : 1;
      if (a.isOfficial !== b.isOfficial) return a.isOfficial ? -1 : 1;
      return b.rarity - a.rarity;
    });
  }

  /**
   * 判断某角色对指定装备所在部位是否已毕业（当前模式下不再需要刷取）
   */
  function isCharSlotGraduated(charId, eqId, charStateMap, starMode) {
    const cs = charStateMap && charStateMap[charId];
    if (!cs) return false;
    const eq = D.EQUIP_MAP[eqId];
    if (!eq) return false;
    return getSlotCopiesNeeded(cs, eq.slot, Boolean(starMode)) <= 0;
  }

  /**
   * 评估单个副本对当前目标清单的命中统计与副产物角色透视
   */
  function evaluateDungeon(dungeon, targetItemsMap, difficulty, boxSet, opts) {
    const options = Object.assign(
      {
        starMode: false,
        includeGuide: true,
        include4StarByproduct: false,
        boxOnlyByproduct: false,
        showGraduatedByproduct: false,
        charState: null
      },
      opts
    );

    const matchedItems = [];
    const hitCharSet = new Set();
    let s1HitSum = 0;
    let s2HitSum = 0;
    let s3HitSum = 0;
    let totalExpectedDrops = 0;
    let weightedScore = 0;

    const byproducts = [];
    const boxByproductCharSet = new Set();
    const allByproductCharSet = new Set();

    Object.keys(dungeon.drops).forEach((eqId) => {
      const prob = getDropProb(dungeon, eqId, difficulty);
      const eq = D.EQUIP_MAP[eqId];
      if (!prob || !eq) return;

      if (targetItemsMap[eqId]) {
        const target = targetItemsMap[eqId];
        matchedItems.push({
          eqId,
          eq,
          prob,
          owners: target.owners,
          totalCopiesNeeded: target.totalCopiesNeeded
        });
        target.owners.forEach((o) => hitCharSet.add(o.charId));
        s1HitSum += prob.slot1;
        s2HitSum += prob.slot2;
        s3HitSum += prob.slot3;
        totalExpectedDrops += prob.expectedPerRun;
        const weightFactor = options.starMode ? Math.sqrt(Math.max(1, target.totalCopiesNeeded)) : 1;
        weightedScore += prob.expectedPerRun * weightFactor;
      } else {
        // 副产物处理
        if (eq.rarity === 4 && !options.include4StarByproduct) return;
        let allUsers = getEquipUsageWithBox(eqId, boxSet, options.includeGuide).map((u) => ({
          ...u,
          isGraduated: isCharSlotGraduated(u.charId, eqId, options.charState, options.starMode)
        }));
        if (options.boxOnlyByproduct) {
          allUsers = allUsers.filter((u) => u.inBox);
        }

        // 已毕业角色始终不计入“顺带 Box 角色”人数与副本副产物加分
        const activeBoxUsers = allUsers.filter((u) => u.inBox && !u.isGraduated);
        activeBoxUsers.forEach((u) => boxByproductCharSet.add(u.charId));
        allUsers.filter((u) => !u.isGraduated).forEach((u) => allByproductCharSet.add(u.charId));

        const graduatedCount = allUsers.filter((u) => u.isGraduated).length;
        let users = options.showGraduatedByproduct
          ? allUsers.slice().sort((a, b) => {
              if (a.isGraduated !== b.isGraduated) return a.isGraduated ? 1 : -1;
              if (a.inBox !== b.inBox) return a.inBox ? -1 : 1;
              if (a.isOfficial !== b.isOfficial) return a.isOfficial ? -1 : 1;
              return b.rarity - a.rarity;
            })
          : allUsers.filter((u) => !u.isGraduated);

        if (users.length > 0 || !options.boxOnlyByproduct) {
          byproducts.push({
            eqId,
            eq,
            prob,
            users,
            boxUserCount: activeBoxUsers.length,
            hiddenGraduatedCount: options.showGraduatedByproduct ? 0 : graduatedCount
          });
        }
      }
    });

    // 同一掉落位内各装备互斥，故每掉落位命中目标概率为各目标概率之和（封顶 1）
    const p1 = Math.min(1, s1HitSum);
    const p2 = Math.min(1, s2HitSum);
    const p3 = Math.min(1, s3HitSum);
    const atLeastOneHitProb = 1 - (1 - p1) * (1 - p2) * (1 - p3);

    matchedItems.sort((a, b) => b.prob.expectedPerRun - a.prob.expectedPerRun);
    byproducts.sort((a, b) => {
      if (a.eq.rarity !== b.eq.rarity) return b.eq.rarity - a.eq.rarity;
      if (a.boxUserCount !== b.boxUserCount) return b.boxUserCount - a.boxUserCount;
      if (a.users.length !== b.users.length) return b.users.length - a.users.length;
      return b.prob.expectedPerRun - a.prob.expectedPerRun;
    });

    return {
      dungeon,
      matchedItems,
      hitCount: matchedItems.length,
      hitCharIds: Array.from(hitCharSet),
      hitCharCount: hitCharSet.size,
      totalExpectedDrops,
      atLeastOneHitProb,
      weightedScore,
      byproducts,
      boxByproductCharCount: boxByproductCharSet.size,
      boxByproductCharIds: Array.from(boxByproductCharSet),
      allByproductCharCount: allByproductCharSet.size
    };
  }

  /**
   * 精确集合覆盖求解器（针对 ≤10 个候选副本，穷举保证 100% 全局最优）
   * 解决痛点 ②：当存在多种最少副本组合（如 2+6 vs 3+4）时，全部找出并按单次综合期望与 Box 副产物排序。
   */
  function solveMinimumSetCover(candidateDungeons, targetItemIds, targetItemsMap, difficulty, boxSet, opts) {
    const evalMap = {};
    const dungeonMasks = [];
    const coverableSet = new Set();

    // 先过滤掉与目标完全无关的副本，并计算每个副本命中的目标集合
    const activeEvals = [];
    candidateDungeons.forEach((d) => {
      const ev = evaluateDungeon(d, targetItemsMap, difficulty, boxSet, opts);
      evalMap[d.id] = ev;
      const hits = targetItemIds.filter((id) => Boolean(d.drops[id]));
      if (hits.length > 0) {
        hits.forEach((id) => coverableSet.add(id));
        activeEvals.push({ dungeon: d, eval: ev, hits });
      }
    });

    const coverableIds = targetItemIds.filter((id) => coverableSet.has(id));
    const uncoverableIds = targetItemIds.filter((id) => !coverableSet.has(id));

    if (coverableIds.length === 0) {
      return {
        minCount: 0,
        coverableIds: [],
        uncoverableIds,
        solutions: []
      };
    }

    // 用 BigInt 位掩码支持任意数量的目标装备（最多 122 件）
    const idToBit = {};
    coverableIds.forEach((id, idx) => {
      idToBit[id] = 1n << BigInt(idx);
    });
    const fullMask = (1n << BigInt(coverableIds.length)) - 1n;

    activeEvals.forEach((ae) => {
      let mask = 0n;
      ae.hits.forEach((id) => {
        if (idToBit[id] !== undefined) mask |= idToBit[id];
      });
      dungeonMasks.push({ ...ae, mask });
    });

    // N <= 10 时总子集最多 1024，直接按子集大小从小到大枚举即可得到所有精确最小解
    const n = dungeonMasks.length;
    let minCount = Infinity;
    const minSubsets = [];

    for (let k = 1; k <= n; k++) {
      if (k > minCount) break;
      const combo = [];
      function dfs(start, curMask) {
        if (combo.length === k) {
          if (curMask === fullMask) {
            minCount = k;
            minSubsets.push(combo.slice());
          }
          return;
        }
        // 剪枝：剩余可选数量不足
        if (n - start < k - combo.length) return;
        for (let i = start; i < n; i++) {
          combo.push(dungeonMasks[i]);
          dfs(i + 1, curMask | dungeonMasks[i].mask);
          combo.pop();
        }
      }
      dfs(0, 0n);
    }

    // 对所有最少副本数的等价方案进行评分与排序
    const solutions = minSubsets.map((subset) => {
      const sortedSubset = subset.slice().sort((a, b) => {
        if (b.eval.hitCount !== a.eval.hitCount) return b.eval.hitCount - a.eval.hitCount;
        return b.eval.totalExpectedDrops - a.eval.totalExpectedDrops;
      });

      const sumExpected = sortedSubset.reduce((acc, s) => acc + s.eval.totalExpectedDrops, 0);
      const avgExpected = sumExpected / sortedSubset.length;
      const sumHitProb = sortedSubset.reduce((acc, s) => acc + s.eval.atLeastOneHitProb, 0);
      const avgHitProb = sumHitProb / sortedSubset.length;
      const sumWeighted = sortedSubset.reduce((acc, s) => acc + s.eval.weightedScore, 0);

      // 计算去重后的副产物覆盖 Box 角色数 + 目标装备在方案内的重叠度
      const boxBonusChars = new Set();
      const itemCoverageCount = {};
      sortedSubset.forEach((s) => {
        s.eval.boxByproductCharIds.forEach((cid) => boxBonusChars.add(cid));
        s.hits.forEach((id) => {
          itemCoverageCount[id] = (itemCoverageCount[id] || 0) + 1;
        });
      });

      const overlapItems = Object.keys(itemCoverageCount).filter((id) => itemCoverageCount[id] > 1);
      // 方案内总命中项次（越高代表单本同时覆盖越多目标）
      const totalHitsAcrossDungeons = sortedSubset.reduce((acc, s) => acc + s.hits.length, 0);

      return {
        dungeons: sortedSubset.map((s) => s.eval),
        count: sortedSubset.length,
        avgExpected,
        sumExpected,
        avgHitProb,
        sumWeighted,
        totalHitsAcrossDungeons,
        overlapItems,
        boxBonusCharCount: boxBonusChars.size,
        boxBonusCharIds: Array.from(boxBonusChars)
      };
    });

    solutions.sort((a, b) => {
      if (Math.abs(b.sumWeighted - a.sumWeighted) > 1e-6) return b.sumWeighted - a.sumWeighted;
      if (Math.abs(b.avgExpected - a.avgExpected) > 1e-6) return b.avgExpected - a.avgExpected;
      if (b.boxBonusCharCount !== a.boxBonusCharCount) return b.boxBonusCharCount - a.boxBonusCharCount;
      return b.totalHitsAcrossDungeons - a.totalHitsAcrossDungeons;
    });

    return {
      minCount: minCount === Infinity ? 0 : minCount,
      coverableIds,
      uncoverableIds,
      totalEquivalentCount: solutions.length,
      solutions: solutions.slice(0, 6)
    };
  }

  /**
   * 构建三轨协同刷取规划（体力装备本 + 晶钥石常规危机 + 异辉晶钥石突发危机 + 低效预警）
   */
  function buildFullPlan(state) {
    const demand = collectDemand(state);
    const boxSet = new Set(state.boxChars || []);
    const difficulty = state.difficulty || 'lv80';
    const opts = {
      starMode: Boolean(state.starMode),
      includeGuide: state.includeGuideInByproduct !== false,
      include4StarByproduct: Boolean(state.include4StarInByproduct),
      boxOnlyByproduct: Boolean(state.boxOnlyByproduct),
      showGraduatedByproduct: Boolean(state.showGraduatedInByproduct),
      charState: state.charState || {}
    };

    const allTargetIds = demand.itemList.map((x) => x.eqId);
    const equipDungeons = D.DUNGEONS.filter((d) => d.type === 'equip');
    const crisisDungeons = D.DUNGEONS.filter((d) => d.type === 'crisis');
    const suddenDungeons = D.DUNGEONS.filter((d) => d.type === 'sudden');

    // 1. 全量目标在「10 个装备副本（体力本）」中的精确最小集合覆盖
    const equipFullCover = solveMinimumSetCover(equipDungeons, allTargetIds, demand.itemsMap, difficulty, boxSet, opts);

    // 2. 双轨协同：
    //    - 体力刚需：所有上装、下装（只能装备本出）
    const armorTargetIds = demand.itemList
      .filter((x) => x.eq.slot === 'top' || x.eq.slot === 'bottom')
      .map((x) => x.eqId);
    const armorEquipCover = solveMinimumSetCover(equipDungeons, armorTargetIds, demand.itemsMap, difficulty, boxSet, opts);

    // 查看体力刚需的最优组合顺带已经覆盖了哪些武器/饰品
    const coveredByArmorPlan = new Set();
    if (armorEquipCover.solutions.length > 0) {
      armorEquipCover.solutions[0].dungeons.forEach((ev) => {
        ev.matchedItems.forEach((m) => coveredByArmorPlan.add(m.eqId));
      });
    }

    // 剩余未被上/下装体力本顺带覆盖的武器/耳环/戒指
    const accessoryAndWeaponIds = demand.itemList
      .filter((x) => x.eq.slot === 'earring' || x.eq.slot === 'ring' || x.eq.slot === 'weapon')
      .map((x) => x.eqId);
    const uncoveredAccWepIds = accessoryAndWeaponIds.filter((id) => !coveredByArmorPlan.has(id));

    // 晶钥石常规危机讨伐：分别给出「针对全部饰品/武器」与「仅针对体力本未顺带覆盖部分」的最小覆盖
    const crisisAllCover = solveMinimumSetCover(crisisDungeons, accessoryAndWeaponIds, demand.itemsMap, difficulty, boxSet, opts);
    const crisisRemainingCover = solveMinimumSetCover(crisisDungeons, uncoveredAccWepIds, demand.itemsMap, difficulty, boxSet, opts);

    // 3. 异辉晶钥石（突发危机讨伐：耳环专池 vs 戒指专池）收益对比
    const suddenEvals = suddenDungeons
      .map((d) => evaluateDungeon(d, demand.itemsMap, difficulty, boxSet, opts))
      .sort((a, b) => b.totalExpectedDrops - a.totalExpectedDrops);

    // 4. 全部 22 个副本的效率排行榜
    const allRankings = D.DUNGEONS.map((d) => evaluateDungeon(d, demand.itemsMap, difficulty, boxSet, opts))
      .filter((ev) => ev.hitCount > 0)
      .sort((a, b) => {
        if (Math.abs(b.weightedScore - a.weightedScore) > 1e-6) return b.weightedScore - a.weightedScore;
        if (b.hitCount !== a.hitCount) return b.hitCount - a.hitCount;
        return b.boxByproductCharCount - a.boxByproductCharCount;
      });

    // 5. 低效刷取 & 织造图谱定向锻造预警
    const warnings = [];
    if (equipFullCover.solutions.length > 0) {
      equipFullCover.solutions[0].dungeons.forEach((ev) => {
        // 如果某个装备副本仅仅为了 1 件饰品而刷（且没有上装/下装/武器需求），掉率极低！
        const onlyAccessories = ev.matchedItems.every((m) => m.eq.slot === 'earring' || m.eq.slot === 'ring');
        if (onlyAccessories && ev.totalExpectedDrops < (difficulty === 'lv80' ? 0.11 : 0.045)) {
          const pairedCrisis = D.DUNGEON_MAP[ev.dungeon.pairedDungeonId];
          warnings.push({
            type: 'dilution',
            dungeonName: ev.dungeon.name,
            items: ev.matchedItems.map((m) => m.eq.name),
            expectedPerRun: ev.totalExpectedDrops,
            pairedCrisisName: pairedCrisis ? (difficulty === 'lv80' ? pairedCrisis.name : pairedCrisis.lv70Name) : '',
            pairedBoss: pairedCrisis ? pairedCrisis.boss : '',
            message: `「${ev.dungeon.name}」在你的目标中仅命中 ${ev.matchedItems.length} 件饰品（装备本单次期望仅 ${(ev.totalExpectedDrops * 100).toFixed(2)}%）。建议不要单用体力死磕，优先用晶钥石刷对应常规危机讨伐「${pairedCrisis ? pairedCrisis.name : ''}」（饰品掉率高 2.67 倍），或用「织造图谱」定向锻造！`
          });
        }
      });
    }

    return {
      demand,
      difficulty,
      equipFullCover,
      armorEquipCover,
      coveredByArmorPlan: Array.from(coveredByArmorPlan),
      uncoveredAccWepIds,
      crisisAllCover,
      crisisRemainingCover,
      suddenEvals,
      allRankings,
      warnings
    };
  }

  /**
   * 痛点 ①：单件或指定几件装备的跨副本精确比对 + 副产物角色透视
   */
  function compareItemsAcrossDungeons(itemIds, state) {
    const boxSet = new Set(state.boxChars || []);
    const difficulty = state.difficulty || 'lv80';
    const opts = {
      starMode: Boolean(state.starMode),
      includeGuide: state.includeGuideInByproduct !== false,
      include4StarByproduct: Boolean(state.include4StarInByproduct),
      boxOnlyByproduct: Boolean(state.boxOnlyByproduct),
      showGraduatedByproduct: Boolean(state.showGraduatedInByproduct),
      charState: state.charState || {}
    };

    const validIds = (itemIds || []).filter((id) => Boolean(D.EQUIP_MAP[id]));
    const targetItemsMap = {};
    validIds.forEach((eqId) => {
      const users = getEquipUsageWithBox(eqId, boxSet, opts.includeGuide);
      targetItemsMap[eqId] = {
        eqId,
        eq: D.EQUIP_MAP[eqId],
        owners: users.slice(0, 6).map((u) => ({
          charId: u.charId,
          charName: u.charName,
          slot: D.EQUIP_MAP[eqId].slot,
          copiesNeeded: 1
        })),
        totalCopiesNeeded: 1
      };
    });

    const results = D.DUNGEONS.map((d) => evaluateDungeon(d, targetItemsMap, difficulty, boxSet, opts))
      .filter((ev) => ev.hitCount > 0)
      .sort((a, b) => {
        if (b.hitCount !== a.hitCount) return b.hitCount - a.hitCount;
        if (Math.abs(b.totalExpectedDrops - a.totalExpectedDrops) > 1e-6) {
          return b.totalExpectedDrops - a.totalExpectedDrops;
        }
        return b.boxByproductCharCount - a.boxByproductCharCount;
      });

    // 标记最佳掉率 & 最佳 Box 副产物
    const maxExpected = results.length > 0 ? Math.max(...results.map((r) => r.totalExpectedDrops)) : 0;
    const maxBoxByproduct = results.length > 0 ? Math.max(...results.map((r) => r.boxByproductCharCount)) : 0;

    // 给出每个目标装备在不同副本间的最高掉率，用来计算倍率差（如 2.67×）
    const minEquipExpectedByItem = {};
    validIds.forEach((eqId) => {
      const eqDungeon = results.find((r) => r.dungeon.type === 'equip' && r.dungeon.drops[eqId]);
      if (eqDungeon) {
        const p = getDropProb(eqDungeon.dungeon, eqId, difficulty);
        if (p) minEquipExpectedByItem[eqId] = p.expectedPerRun;
      }
    });

    const enriched = results.map((r) => {
      const badges = [];
      if (r.totalExpectedDrops >= maxExpected - 1e-6 && maxExpected > 0) {
        badges.push({ type: 'best-rate', text: '最高单次掉率' });
      }
      if (r.boxByproductCharCount === maxBoxByproduct && maxBoxByproduct > 0) {
        badges.push({ type: 'best-box', text: `顺带 Box 角色最多 (${r.boxByproductCharCount})` });
      }
      if (r.dungeon.type === 'crisis') {
        const hasAcc = r.matchedItems.some((m) => m.eq.slot === 'earring' || m.eq.slot === 'ring');
        if (hasAcc) badges.push({ type: 'multiplier', text: '饰品掉率 2.67× 装备本' });
      }
      if (r.dungeon.type === 'equip') {
        const hasArmor = r.matchedItems.some((m) => m.eq.slot === 'top' || m.eq.slot === 'bottom');
        if (hasArmor) badges.push({ type: 'unique', text: '上/下装唯一产出途径' });
      }
      return { ...r, badges };
    });

    return {
      validIds,
      difficulty,
      results: enriched
    };
  }

  /**
   * 格式化百分比辅助函数
   */
  function fmtPct(val, digits) {
    const d = digits !== undefined ? digits : 2;
    return (val * 100).toFixed(d) + '%';
  }

  function fmtNum(val, digits) {
    const d = digits !== undefined ? digits : 3;
    return Number(val).toFixed(d);
  }

  return {
    getEffectiveCharSlots,
    getSlotCopiesNeeded,
    collectDemand,
    getDropProb,
    getEquipUsageWithBox,
    evaluateDungeon,
    solveMinimumSetCover,
    buildFullPlan,
    compareItemsAcrossDungeons,
    fmtPct,
    fmtNum
  };
})();
