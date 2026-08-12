'use strict';

const fs = require('fs');
const { ALIASES } = require('./attribution');

function validateInputFile(filePath) {
    const errors = [];
    if (!filePath) errors.push('未指定输入文件');
    else if (!fs.existsSync(filePath)) errors.push(`文件不存在: ${filePath}`);
    else if (!/\.xlsx$/i.test(filePath)) errors.push('仅支持.xlsx格式');
    else if (fs.statSync(filePath).size === 0) errors.push('文件为空');
    return { valid: errors.length === 0, errors };
}

function resolveAlias(headers, aliasKey) {
    return (ALIASES[aliasKey] || []).find(column => headers.includes(column)) || null;
}

function validateHeaders(headers, cfg) {
    const errors = [];
    const warnings = [];
    const duplicate = headers.filter((header, index) => header && headers.indexOf(header) !== index);
    if (duplicate.length) errors.push(`存在重复列名: ${[...new Set(duplicate)].join(', ')}`);
    const required = cfg.requiredColumns || [];
    for (const canonical of required) {
        const found = headers.includes(canonical) || Object.values(ALIASES).some(list => list.includes(canonical) && list.some(alias => headers.includes(alias)));
        if (!found) errors.push(`缺少必填列: ${canonical}`);
    }
    if (!resolveAlias(headers, 'traffic') && !(resolveAlias(headers, 'searchUv') || resolveAlias(headers, 'recommendUv'))) {
        errors.push('缺少流量字段：需提供本期流量，或搜索曝光UV/推荐曝光UV');
    }
    if (!resolveAlias(headers, 'trafficPrev') && !(resolveAlias(headers, 'searchUvPrev') || resolveAlias(headers, 'recommendUvPrev'))) {
        errors.push('缺少上期流量字段：需提供上期流量，或上期搜索UV/上期推荐UV');
    }
    if (!resolveAlias(headers, 'cvr')) warnings.push('未提供本期转化率，将由GMV÷客单价÷流量估算');
    if (!resolveAlias(headers, 'cvrPrev')) warnings.push('未提供上期转化率，将由上期GMV÷上期客单价÷上期流量估算');
    return { valid: errors.length === 0, errors, warnings };
}

function validateConfig(cfg) {
    const errors = [];
    const rateKeys = ['gmvWarningDrop', 'gmvCriticalDrop', 'identityTolerance', 'trafficWarningDrop', 'trafficCriticalDrop', 'cvrWarningDrop', 'cvrCriticalDrop', 'aovWarningDrop', 'aovCriticalDrop'];
    for (const key of rateKeys) if (!Number.isFinite(cfg[key])) errors.push(`配置${key}必须是数字`);
    if (cfg.gmvCriticalDrop >= cfg.gmvWarningDrop) errors.push('gmvCriticalDrop必须小于gmvWarningDrop');
    if (cfg.identityTolerance < 0 || cfg.identityTolerance > 1) errors.push('identityTolerance必须在0到1之间');
    for (const key of ['cpoWarning', 'cpoCritical', 'inventoryWarning', 'inventoryCritical']) if (!(cfg[key] >= 0)) errors.push(`配置${key}必须非负`);
    return { valid: errors.length === 0, errors };
}

function qualitySummary(results) {
    const counts = {};
    for (const result of results) for (const flag of result.qualityFlags || []) counts[flag] = (counts[flag] || 0) + 1;
    const invalidRows = results.filter(result => !result.valid).length;
    const flaggedRows = results.filter(result => (result.qualityFlags || []).length > 0).length;
    const score = results.length ? Math.max(0, 1 - invalidRows / results.length - (flaggedRows - invalidRows) / results.length * 0.2) : 0;
    return { totalRows: results.length, invalidRows, flaggedRows, flagCounts: counts, score: Number(score.toFixed(2)) };
}

module.exports = { validateInputFile, validateHeaders, validateConfig, qualitySummary };
