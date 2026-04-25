/* ============================================
 * knowledge.js —— 药品知识库（命名空间：window.Knowledge）
 *
 * 纯静态本地库，用于：
 *   1) 药品间相互作用 / 冲突检测（基于关键词匹配药名）
 *   2) 单药饮食禁忌提示
 *   3) 周期性体检建议（糖化血红蛋白、血脂、肝肾功能等）
 *
 * 本库信息仅作科普与用药安全提示，不能替代医生处方。
 * ============================================ */
(function () {
  'use strict';

  /** 药品关键词组：用于把用户录入的药名归类到"标准药物" */
  const DRUG_KEYWORDS = {
    warfarin:       ['华法林', '华发林', 'warfarin'],
    aspirin:        ['阿司匹林', '拜阿司匹灵', 'aspirin'],
    ibuprofen:      ['布洛芬', 'ibuprofen'],
    metformin:      ['二甲双胍', 'metformin'],
    statins:        ['他汀', 'atorvastatin', 'simvastatin', 'rosuvastatin', '立普妥', '舒降之', '可定'],
    amlodipine:     ['氨氯地平', '络活喜', '施慧达', 'amlodipine'],
    nifedipine:     ['硝苯地平', '拜新同', 'nifedipine'],
    acei:           ['普利', '依那普利', '贝那普利', '培哚普利', '卡托普利', 'enalapril', 'benazepril', 'perindopril', 'captopril'],
    arb:            ['沙坦', '缬沙坦', '氯沙坦', '厄贝沙坦', '替米沙坦', 'valsartan', 'losartan', 'irbesartan'],
    beta_blocker:   ['美托洛尔', '比索洛尔', '倍他乐克', '康可', 'metoprolol', 'bisoprolol'],
    diuretic:       ['氢氯噻嗪', '呋塞米', '速尿', 'furosemide', 'hydrochlorothiazide'],
    insulin:        ['胰岛素', '诺和灵', '来得时', 'insulin'],
    sulfonylurea:   ['格列', '格列美脲', '格列齐特', '格列本脲', 'glimepiride', 'gliclazide'],
    digoxin:        ['地高辛', 'digoxin'],
    levothyroxine:  ['左甲状腺素', '优甲乐', '雷替斯', 'levothyroxine'],
    ppi:            ['拉唑', '奥美拉唑', '泮托拉唑', '雷贝拉唑', '埃索美拉唑', 'omeprazole', 'pantoprazole'],
    ssri:           ['舍曲林', '帕罗西汀', '氟西汀', 'sertraline', 'paroxetine', 'fluoxetine'],
    clopidogrel:    ['氯吡格雷', '波立维', 'clopidogrel'],
    calcium:        ['钙片', '碳酸钙', '钙尔奇', 'calcium'],
    iron:           ['铁剂', '硫酸亚铁', '琥珀酸亚铁', '多糖铁', 'ferrous'],
  };

  /** 已知的高风险药物相互作用（双向） */
  const INTERACTIONS = [
    {
      a: 'warfarin', b: 'aspirin',
      level: 'danger',
      title: '华法林 × 阿司匹林：出血风险显著升高',
      desc: '两者均抑制凝血，联用会明显增加消化道和脑出血风险。务必遵医嘱，定期监测 INR。',
    },
    {
      a: 'warfarin', b: 'ibuprofen',
      level: 'danger',
      title: '华法林 × 布洛芬：出血风险升高',
      desc: '非甾体抗炎药会增强华法林的抗凝作用并损伤胃黏膜。需要止痛应与医生商量换药。',
    },
    {
      a: 'aspirin', b: 'ibuprofen',
      level: 'warn',
      title: '阿司匹林 × 布洛芬：心血管保护作用减弱',
      desc: '布洛芬会竞争阿司匹林的作用位点，削弱其抗血小板效果。如需联用，阿司匹林应提前 2 小时服用。',
    },
    {
      a: 'aspirin', b: 'clopidogrel',
      level: 'warn',
      title: '阿司匹林 × 氯吡格雷：出血风险升高',
      desc: '双抗治疗常见，但需严格按医嘱剂量服用，出现牙龈出血、黑便等应及时就诊。',
    },
    {
      a: 'acei', b: 'arb',
      level: 'danger',
      title: 'ACEI × ARB 联用：不推荐',
      desc: '两类降压药作用机制相似，联用显著增加高钾血症、急性肾损伤风险。请与医生确认是否必要。',
    },
    {
      a: 'statins', b: 'amlodipine',
      level: 'warn',
      title: '他汀 × 氨氯地平：肌肉损伤风险',
      desc: '氨氯地平可能升高他汀血药浓度，增加肌痛、肌炎风险。如出现肌肉酸痛、乏力需告知医生。',
    },
    {
      a: 'metformin', b: 'insulin',
      level: 'warn',
      title: '二甲双胍 × 胰岛素：低血糖警惕',
      desc: '联用降糖作用增强，需规律监测血糖，随身携带糖果应急。',
    },
    {
      a: 'metformin', b: 'sulfonylurea',
      level: 'warn',
      title: '二甲双胍 × 磺脲类：低血糖警惕',
      desc: '同样会增加低血糖风险，尤其老年人进食不规律时更需注意。',
    },
    {
      a: 'digoxin', b: 'diuretic',
      level: 'warn',
      title: '地高辛 × 利尿剂：洋地黄中毒风险',
      desc: '利尿剂排钾可能诱发地高辛中毒，表现为恶心、视物黄绿、心律失常，需监测血钾。',
    },
    {
      a: 'levothyroxine', b: 'calcium',
      level: 'warn',
      title: '左甲状腺素 × 钙片：吸收降低',
      desc: '钙片影响甲状腺素吸收，两者应间隔 4 小时以上服用。',
    },
    {
      a: 'levothyroxine', b: 'iron',
      level: 'warn',
      title: '左甲状腺素 × 铁剂：吸收降低',
      desc: '同样会影响吸收效果，建议错开 4 小时。',
    },
    {
      a: 'ssri', b: 'aspirin',
      level: 'warn',
      title: 'SSRI × 阿司匹林：消化道出血风险',
      desc: 'SSRI 类抗抑郁药联用抗血小板药物会增加消化道出血风险。',
    },
  ];

  /** 单药饮食禁忌 */
  const DIET_TIPS = {
    warfarin: [
      '⚠️ 忌大量食用深绿叶蔬菜（菠菜、羽衣甘蓝、西兰花），维生素 K 会削弱药效',
      '忌突然改变饮食习惯，需保持蔬菜摄入量相对稳定',
      '忌大量饮酒和西柚汁',
    ],
    amlodipine: [
      '⚠️ 忌西柚、西柚汁：会显著升高血药浓度',
      '服药期间避免剧烈运动后立即站立（预防体位性低血压）',
    ],
    nifedipine: [
      '⚠️ 忌西柚、西柚汁',
      '建议餐后服用以减少面部潮红等不适',
    ],
    statins: [
      '⚠️ 忌西柚、西柚汁（尤其辛伐他汀、阿托伐他汀）',
      '忌大量饮酒，会增加肝损伤风险',
    ],
    metformin: [
      '忌空腹服用，建议随餐或餐后服用以减轻胃肠反应',
      '⚠️ 忌饮酒：可能诱发乳酸性酸中毒',
    ],
    aspirin: [
      '⚠️ 建议餐后服用，减少胃黏膜刺激',
      '忌大量饮酒',
      '肠溶片需整片吞服，不可嚼碎',
    ],
    ibuprofen: [
      '⚠️ 建议餐后服用',
      '忌长期大量服用，会损伤胃黏膜和肾脏',
    ],
    levothyroxine: [
      '⚠️ 晨起空腹服用，服药后 30-60 分钟再进食',
      '忌与钙片、铁剂、豆浆同服（间隔 4 小时以上）',
    ],
    insulin: [
      '⚠️ 注射后按时进餐，预防低血糖',
      '随身携带糖果、饼干应急',
    ],
    sulfonylurea: [
      '⚠️ 按时进餐，预防低血糖',
      '忌空腹饮酒',
    ],
    ppi: [
      '建议餐前 30 分钟服用',
      '长期使用需关注钙、镁、维生素 B12 水平',
    ],
    digoxin: [
      '忌与含钙量大的食物同服',
      '定期监测心率、血钾',
    ],
  };

  /** 周期性检查建议（基于慢性病） */
  const PERIODIC_CHECKS = {
    '高血压': [
      { name: '血压日常监测', cycle: '每天',  note: '建议晨起和睡前各测一次' },
      { name: '血脂四项',     cycle: '每 6 月', note: '总胆固醇、低密度脂蛋白等' },
      { name: '肾功能 + 电解质', cycle: '每 6 月', note: '长期服药需关注' },
      { name: '心电图',       cycle: '每年',  note: '评估心脏情况' },
      { name: '眼底检查',     cycle: '每年',  note: '高血压视网膜病变筛查' },
    ],
    '2型糖尿病': [
      { name: '糖化血红蛋白 HbA1c', cycle: '每 3 月', note: '反映近 3 个月平均血糖' },
      { name: '空腹 + 餐后血糖', cycle: '每周',  note: '家用血糖仪自测' },
      { name: '尿微量白蛋白',    cycle: '每年',  note: '糖尿病肾病早期筛查' },
      { name: '眼底检查',       cycle: '每年',  note: '糖尿病视网膜病变筛查' },
      { name: '足部检查',       cycle: '每年',  note: '糖尿病足风险评估' },
    ],
    '糖尿病': [
      { name: '糖化血红蛋白 HbA1c', cycle: '每 3 月', note: '反映近 3 个月平均血糖' },
      { name: '空腹 + 餐后血糖', cycle: '每周',  note: '家用血糖仪自测' },
      { name: '尿微量白蛋白',    cycle: '每年',  note: '糖尿病肾病早期筛查' },
      { name: '眼底检查',       cycle: '每年',  note: '糖尿病视网膜病变筛查' },
    ],
    '冠心病': [
      { name: '血脂四项', cycle: '每 3 月', note: '监测 LDL 达标情况' },
      { name: '心电图', cycle: '每 3 月', note: '评估心肌供血' },
      { name: '心脏彩超', cycle: '每年', note: '评估心脏结构与功能' },
    ],
    '高血脂': [
      { name: '血脂四项', cycle: '每 3 月', note: '监测达标情况' },
      { name: '肝功能',   cycle: '每 6 月', note: '他汀类用药需关注转氨酶' },
    ],
    '房颤': [
      { name: 'INR 国际标准化比值', cycle: '每月',  note: '华法林用药需严格监测' },
      { name: '心电图',           cycle: '每 3 月', note: '评估心律' },
    ],
  };

  /* ================ 解析 ================ */

  /** 根据药名匹配一个或多个标准药物 key */
  function classify(name) {
    if (!name) return [];
    const lower = String(name).toLowerCase();
    const hits = [];
    for (const [key, kws] of Object.entries(DRUG_KEYWORDS)) {
      if (kws.some(kw => lower.includes(kw.toLowerCase()))) hits.push(key);
    }
    return hits;
  }

  /** 药品列表 -> 相互作用警告数组 */
  function detectInteractions(medicines) {
    const tagged = (medicines || []).map(m => ({ m, keys: classify(m.name) }));
    const alerts = [];
    const seen = new Set();
    for (let i = 0; i < tagged.length; i++) {
      for (let j = i + 1; j < tagged.length; j++) {
        const A = tagged[i], B = tagged[j];
        if (!A.keys.length || !B.keys.length) continue;
        for (const ka of A.keys) {
          for (const kb of B.keys) {
            const rule = INTERACTIONS.find(r =>
              (r.a === ka && r.b === kb) || (r.a === kb && r.b === ka)
            );
            if (rule) {
              const sig = [rule.title, A.m.id, B.m.id].join('|');
              if (seen.has(sig)) continue;
              seen.add(sig);
              alerts.push({
                level: rule.level,
                title: rule.title,
                desc: rule.desc,
                medA: A.m.name,
                medB: B.m.name,
              });
            }
          }
        }
      }
    }
    return alerts;
  }

  /** 单药饮食禁忌 */
  function detectDietTips(medicine) {
    const keys = classify(medicine && medicine.name);
    const tips = [];
    keys.forEach(k => { if (DIET_TIPS[k]) tips.push(...DIET_TIPS[k]); });
    return Array.from(new Set(tips));
  }

  /** 所有药品的饮食禁忌汇总，按药品分组返回 */
  function detectAllDietTips(medicines) {
    const out = [];
    (medicines || []).forEach(m => {
      const tips = detectDietTips(m);
      if (tips.length) out.push({ medicine: m, tips });
    });
    return out;
  }

  /** 根据慢性病返回推荐检查列表 */
  function periodicChecks(diseases) {
    const names = (diseases || []).map(d => d.name);
    const seen = new Set();
    const out = [];
    names.forEach(n => {
      const key = Object.keys(PERIODIC_CHECKS).find(k => n && n.includes(k));
      if (!key) return;
      PERIODIC_CHECKS[key].forEach(c => {
        const sig = c.name;
        if (seen.has(sig)) return;
        seen.add(sig);
        out.push({ disease: key, ...c });
      });
    });
    return out;
  }

  window.Knowledge = {
    classify,
    detectInteractions,
    detectDietTips,
    detectAllDietTips,
    periodicChecks,
  };
})();
