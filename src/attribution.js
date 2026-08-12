'use strict';

const DIMENSIONS = ['流量', '转化率', '客单价'];
const FACTOR_KEYS = ['traffic', 'cvr', 'aov'];

const ALIASES = {
    sku: ['商品编码', 'SKU', 'SKU ID', 'sku_id'],
    name: ['商品名称', '商品长标题', 'SKU名称'],
    gmv: ['本期GMV', 'GMV', 'Net GMV'],
    gmvPrev: ['上期GMV', 'GMV_上期', '上期Net GMV'],
    traffic: ['本期流量', '流量', '本期总UV', '总UV'],
    trafficPrev: ['上期流量', '流量_上期', '上期总UV'],
    searchUv: ['本期搜索曝光UV', '搜索曝光UV'],
    searchUvPrev: ['上期搜索曝光UV', '上期搜索UV'],
    recommendUv: ['本期推荐曝光UV', '推荐曝光UV'],
    recommendUvPrev: ['上期推荐曝光UV', '上期推荐UV'],
    cvr: ['本期转化率', '转化率', '本期CVR'],
    cvrPrev: ['上期转化率', '转化率_上期', '上期CVR'],
    aov: ['本期客单价', '客单价', '成交ARPU', '本期成交ARPU'],
    aovPrev: ['上期客单价', '客单价_上期', '上期成交ARPU'],
    cpo: ['本期CPO', 'CPO', '咨询率'],
    cpoPrev: ['上期CPO', '上期咨询率'],
    qcr: ['本期QCR', 'QCR'],
    qcrPrev: ['上期QCR'],
    badReview: ['本期前台差评率', '前台差评率', '差评率'],
    badReviewPrev: ['上期前台差评率', '上期差评率'],
    dwell: ['本期商详平均停留时长', '商详平均停留时长'],
    dwellPrev: ['上期商详平均停留时长'],
    priceStar: ['本期价格星级', '价格星级'],
    priceStarPrev: ['上期价格星级'],
    infoScore: ['本期商品信息分', '商品信息分'],
    infoScorePrev: ['上期商品信息分'],
    adRate: ['本期广告费率', '广告费率', '商家账户广告费率'],
    adRatePrev: ['上期广告费率', '上期商家账户广告费率'],
    inventory: ['本期可用库存', '可用库存数量', '可用库存'],
    inventoryPrev: ['上期可用库存', '上期可用库存数量'],
    shelfStatus: ['上下柜状态', '商品状态'],
};

function firstValue(row, key) {
    for (const column of ALIASES[key] || []) {
        if (Object.hasOwn(row, column) && row[column] !== '' && row[column] !== null && row[column] !== undefined) return row[column];
    }
    return undefined;
}

function numeric(row, key) {
    const value = firstValue(row, key);
    if (value === undefined) return null;
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
}

function safeRate(current, previous) {
    if (!Number.isFinite(current) || !Number.isFinite(previous) || previous === 0) return null;
    return (current - previous) / Math.abs(previous);
}

function product(values) {
    return values.traffic * values.cvr * values.aov;
}

function permutations(items) {
    if (items.length <= 1) return [items];
    const result = [];
    items.forEach((item, index) => {
        const rest = [...items.slice(0, index), ...items.slice(index + 1)];
        for (const permutation of permutations(rest)) result.push([item, ...permutation]);
    });
    return result;
}

/** Exact Shapley decomposition of traffic × CVR × AOV. */
function shapleyDecompose(previous, current) {
    const contributions = { traffic: 0, cvr: 0, aov: 0 };
    const orders = permutations(FACTOR_KEYS);
    for (const order of orders) {
        const state = { ...previous };
        let before = product(state);
        for (const factor of order) {
            state[factor] = current[factor];
            const after = product(state);
            contributions[factor] += after - before;
            before = after;
        }
    }
    for (const factor of FACTOR_KEYS) contributions[factor] /= orders.length;
    return {
        ...contributions,
        previousModelGMV: product(previous),
        currentModelGMV: product(current),
        modelDelta: product(current) - product(previous),
    };
}

function normalizeRow(row) {
    const gmv = numeric(row, 'gmv');
    const gmvPrev = numeric(row, 'gmvPrev');
    const aov = numeric(row, 'aov');
    const aovPrev = numeric(row, 'aovPrev');
    const searchUv = numeric(row, 'searchUv');
    const searchUvPrev = numeric(row, 'searchUvPrev');
    const recommendUv = numeric(row, 'recommendUv');
    const recommendUvPrev = numeric(row, 'recommendUvPrev');
    const traffic = numeric(row, 'traffic') ?? ((searchUv ?? 0) + (recommendUv ?? 0));
    const trafficPrev = numeric(row, 'trafficPrev') ?? ((searchUvPrev ?? 0) + (recommendUvPrev ?? 0));
    const cvr = numeric(row, 'cvr') ?? (traffic > 0 && aov > 0 ? gmv / aov / traffic : null);
    const cvrPrev = numeric(row, 'cvrPrev') ?? (trafficPrev > 0 && aovPrev > 0 ? gmvPrev / aovPrev / trafficPrev : null);
    return {
        sku: String(firstValue(row, 'sku') ?? '').trim(),
        name: String(firstValue(row, 'name') ?? '').trim(),
        gmv, gmvPrev, traffic, trafficPrev, cvr, cvrPrev, aov, aovPrev,
        searchUv, searchUvPrev, recommendUv, recommendUvPrev,
        cpo: numeric(row, 'cpo'), cpoPrev: numeric(row, 'cpoPrev'),
        qcr: numeric(row, 'qcr'), qcrPrev: numeric(row, 'qcrPrev'),
        badReview: numeric(row, 'badReview'), badReviewPrev: numeric(row, 'badReviewPrev'),
        dwell: numeric(row, 'dwell'), dwellPrev: numeric(row, 'dwellPrev'),
        priceStar: numeric(row, 'priceStar'), priceStarPrev: numeric(row, 'priceStarPrev'),
        infoScore: numeric(row, 'infoScore'), infoScorePrev: numeric(row, 'infoScorePrev'),
        adRate: numeric(row, 'adRate'), adRatePrev: numeric(row, 'adRatePrev'),
        inventory: numeric(row, 'inventory'), inventoryPrev: numeric(row, 'inventoryPrev'),
        shelfStatus: String(firstValue(row, 'shelfStatus') ?? '').trim(),
    };
}

function cause(dimension, label, priority, evidence, action) {
    return { dimension, label, priority, evidence, action };
}

function diagnoseCauses(d, cfg) {
    const causes = [];
    const searchChange = safeRate(d.searchUv, d.searchUvPrev);
    const recommendChange = safeRate(d.recommendUv, d.recommendUvPrev);
    const cpoChange = Number.isFinite(d.cpo) && Number.isFinite(d.cpoPrev) ? d.cpo - d.cpoPrev : null;
    const adPointChange = Number.isFinite(d.adRate) && Number.isFinite(d.adRatePrev) ? d.adRate - d.adRatePrev : null;
    const aovChange = safeRate(d.aov, d.aovPrev);

    if (searchChange !== null && searchChange < cfg.trafficWarningDrop) {
        causes.push(cause('流量', '搜索流量下滑', searchChange < cfg.trafficCriticalDrop ? 'P0' : 'P1', `搜索UV环比${(searchChange * 100).toFixed(1)}%`, '检查关键词排名、搜索权重与主图点击表现'));
    }
    if (recommendChange !== null && recommendChange < cfg.trafficWarningDrop) {
        let label = '推荐流量下滑';
        let action = '检查推荐权重、流量精准度与商品竞争力';
        if (d.adRate !== null && d.adRate < cfg.adRateLow) { label = '商家投放不足'; action = '核实投放意愿并评估恢复广告的边际收益'; }
        else if (adPointChange !== null && adPointChange < -cfg.adRateDropPoints) { label = '商家缩减投放'; action = '复盘广告缩减与推荐流量变化，制定恢复方案'; }
        causes.push(cause('流量', label, recommendChange < cfg.trafficCriticalDrop ? 'P0' : 'P1', `推荐UV环比${(recommendChange * 100).toFixed(1)}%`, action));
    }
    if (d.inventory !== null && d.inventory < cfg.inventoryWarning) {
        causes.push(cause('供给', d.inventory < cfg.inventoryCritical ? '断货风险' : '低库存预警', d.inventory < cfg.inventoryCritical ? 'P0' : 'P1', `可用库存${d.inventory}件`, '核实在途与补货计划，避免库存约束放大GMV损失'));
    }
    if (['下柜', '已下柜'].includes(d.shelfStatus)) {
        causes.push(cause('供给', 'SKU已下柜', 'P0', `上下柜状态=${d.shelfStatus}`, '确认下柜原因与恢复条件'));
    }

    if (d.cpo !== null && (d.cpo > cfg.cpoWarning || (cpoChange !== null && cpoChange > cfg.cpoIncreaseWarning))) {
        const critical = d.cpo > cfg.cpoCritical || (cpoChange !== null && cpoChange > cfg.cpoIncreaseCritical);
        const confused = d.dwell !== null && d.dwell > cfg.dwellLongWarning;
        causes.push(cause('转化率', confused ? '商详信息混乱' : '商详信息不足', critical ? 'P0' : 'P1', `CPO=${d.cpo}${d.dwell !== null ? `，停留${d.dwell}秒` : ''}`, confused ? '重构信息层级与决策路径，减少用户反复咨询' : '补齐规格、场景、安装与售后等高频决策信息'));
    }
    if (d.badReview !== null && d.badReview > cfg.badReviewWarning) {
        causes.push(cause('转化率', '前台差评影响', d.badReview > cfg.badReviewCritical ? 'P0' : 'P1', `前台差评率${(d.badReview * 100).toFixed(1)}%`, '提炼差评主题，联动商品、履约和客服整改'));
    }
    if (d.priceStar !== null && d.priceStar < cfg.priceStarWarning) {
        causes.push(cause('转化率', '价格竞争力不足', d.priceStar < cfg.priceStarCritical ? 'P0' : 'P1', `价格星级${d.priceStar}`, '核对竞品到手价、促销与价格力标签'));
    }
    if (d.dwell !== null && d.dwell < cfg.dwellShortWarning) {
        causes.push(cause('转化率', '商详吸引力不足', d.dwell < cfg.dwellShortCritical ? 'P0' : 'P1', `商详停留${d.dwell}秒`, '优化首屏卖点、主图与核心利益点'));
    }
    if (d.qcr !== null && d.qcr > 0) {
        causes.push(cause('转化率', '质量抱怨滞后影响', 'P1', `QCR=${d.qcr}`, '回溯近7日质量抱怨主题并验证其对差评和转化的滞后影响'));
    }
    if (d.infoScore !== null && d.infoScore < cfg.infoScoreWarning) {
        causes.push(cause('转化率', '商品信息不完整', 'P1', `商品信息分${d.infoScore}`, '补齐标题、属性、规格与服务说明'));
    }
    if (aovChange !== null && aovChange < cfg.aovWarningDrop) {
        causes.push(cause('客单价', '客单价下降', aovChange < cfg.aovCriticalDrop ? 'P0' : 'P1', `客单价环比${(aovChange * 100).toFixed(1)}%`, '拆分到手价、促销、套装与低价SKU购买结构，确认是策略变化还是结构下沉'));
    }
    return causes;
}

function severityFromChange(gmvChange, cfg) {
    if (gmvChange === null) return '不可判定';
    if (gmvChange < cfg.gmvCriticalDrop) return '严重';
    if (gmvChange < cfg.gmvWarningDrop) return '预警';
    if (gmvChange > 0.05) return '增长';
    return '稳定';
}

function analyzeRow(row, cfg) {
    const d = normalizeRow(row);
    const required = [d.gmv, d.gmvPrev, d.traffic, d.trafficPrev, d.cvr, d.cvrPrev, d.aov, d.aovPrev];
    if (required.some(value => !Number.isFinite(value) || value < 0)) {
        return { ...d, valid: false, qualityFlags: ['缺少或无效的GMV三因子字段'], severity: '不可判定', causes: [] };
    }
    const previous = { traffic: d.trafficPrev, cvr: d.cvrPrev, aov: d.aovPrev };
    const current = { traffic: d.traffic, cvr: d.cvr, aov: d.aov };
    const shapley = shapleyDecompose(previous, current);
    const gmvDelta = d.gmv - d.gmvPrev;
    const residual = gmvDelta - shapley.modelDelta;
    const gmvChange = safeRate(d.gmv, d.gmvPrev);
    const trafficChange = safeRate(d.traffic, d.trafficPrev);
    const cvrChange = safeRate(d.cvr, d.cvrPrev);
    const aovChange = safeRate(d.aov, d.aovPrev);
    const contributionEntries = [
        { dimension: '流量', value: shapley.traffic },
        { dimension: '转化率', value: shapley.cvr },
        { dimension: '客单价', value: shapley.aov },
        { dimension: '口径残差', value: residual },
    ];
    const direction = gmvDelta < 0 ? -1 : 1;
    const aligned = contributionEntries.filter(item => item.value * direction > 0).sort((a, b) => Math.abs(b.value) - Math.abs(a.value));
    const primaryFactor = aligned[0]?.dimension || '无明显主因';
    const alignedTotal = aligned.reduce((sum, item) => sum + Math.abs(item.value), 0);
    const primaryShare = alignedTotal > 0 ? Math.abs(aligned[0].value) / alignedTotal : 0;
    const qualityFlags = [];
    const denominator = Math.max(Math.abs(d.gmv), Math.abs(shapley.currentModelGMV), 1);
    if (Math.abs(d.gmv - shapley.currentModelGMV) / denominator > cfg.identityTolerance || Math.abs(d.gmvPrev - shapley.previousModelGMV) / Math.max(Math.abs(d.gmvPrev), Math.abs(shapley.previousModelGMV), 1) > cfg.identityTolerance) {
        qualityFlags.push('GMV与UV×CVR×客单价口径不一致');
    }
    const causes = diagnoseCauses(d, cfg);
    const priorityOrder = { P0: 0, P1: 1, P2: 2 };
    causes.sort((a, b) => (priorityOrder[a.priority] ?? 9) - (priorityOrder[b.priority] ?? 9));
    const dimensionCauses = causes.filter(item => item.dimension === primaryFactor || (primaryFactor === '流量' && item.dimension === '供给'));
    const criticalSupply = causes.find(item => item.dimension === '供给' && item.priority === 'P0');
    const topCause = (criticalSupply || dimensionCauses[0] || causes[0]) ?? cause(primaryFactor, '未定位到可观测根因', 'P2', '现有指标未触发规则', '检查竞品、活动、流量精准度及未接入指标');
    const severity = severityFromChange(gmvChange, cfg);
    const diagnosis = severity === '增长'
        ? `GMV增长${(gmvChange * 100).toFixed(1)}%，主要由${primaryFactor}贡献。`
        : `GMV${gmvDelta < 0 ? '下降' : '变动'}${Math.abs(gmvChange * 100).toFixed(1)}%，${primaryFactor}解释同向影响的${(primaryShare * 100).toFixed(1)}%；优先排查${topCause.label}。`;
    return {
        ...d, valid: true, gmvDelta, gmvChange, trafficChange, cvrChange, aovChange,
        trafficContribution: shapley.traffic, cvrContribution: shapley.cvr, aovContribution: shapley.aov,
        residual, reconciliationError: gmvDelta - (shapley.traffic + shapley.cvr + shapley.aov + residual),
        primaryFactor, primaryShare, severity, causes, topCause, diagnosis, qualityFlags,
    };
}

function analyzeRows(rows, cfg) {
    return rows.map(row => analyzeRow(row, cfg));
}

function groupCauses(results) {
    const groups = new Map();
    for (const result of results) {
        if (!result.valid || !['严重', '预警'].includes(result.severity)) continue;
        const key = result.topCause.label;
        if (!groups.has(key)) groups.set(key, { label: key, dimension: result.topCause.dimension, priority: result.topCause.priority, action: result.topCause.action, skus: [], gmvLoss: 0 });
        const group = groups.get(key);
        group.skus.push(result.sku);
        group.gmvLoss += Math.min(result.gmvDelta, 0);
    }
    return [...groups.values()].sort((a, b) => a.gmvLoss - b.gmvLoss);
}

module.exports = { DIMENSIONS, ALIASES, safeRate, shapleyDecompose, normalizeRow, diagnoseCauses, analyzeRow, analyzeRows, groupCauses };
