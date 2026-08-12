'use strict';

const ExcelJS = require('exceljs');
const { groupCauses } = require('./attribution');

const BLUE = 'FF2F5496';
const LIGHT_BLUE = 'FFD9E2F3';
const BORDER = 'FFD9E2F3';

function cellValue(cell) {
    const value = cell.value;
    if (value === null || value === undefined) return '';
    if (typeof value === 'object' && Object.hasOwn(value, 'result')) return value.result ?? '';
    if (typeof value === 'object' && Array.isArray(value.richText)) return value.richText.map(part => part.text).join('');
    if (typeof value === 'object' && Object.hasOwn(value, 'text')) return value.text;
    return value;
}

async function readWorkbook(filePath) {
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.readFile(filePath);
    const sheet = workbook.worksheets[0];
    if (!sheet) throw new Error('工作簿中没有任何Sheet');
    const headers = [];
    for (let col = 1; col <= sheet.columnCount; col++) headers.push(String(cellValue(sheet.getRow(1).getCell(col))).replace(/\u00a0/g, ' ').trim());
    const rows = [];
    for (let rowIndex = 2; rowIndex <= sheet.rowCount; rowIndex++) {
        const excelRow = sheet.getRow(rowIndex);
        const row = {};
        let hasValue = false;
        headers.forEach((header, index) => {
            if (!header) return;
            const value = cellValue(excelRow.getCell(index + 1));
            row[header] = value;
            if (value !== '') hasValue = true;
        });
        if (hasValue) rows.push(row);
    }
    return { headers, rows, sheetName: sheet.name };
}

function styleHeader(row) {
    row.height = 28;
    row.eachCell({ includeEmpty: true }, cell => {
        cell.font = { bold: true, color: { argb: 'FFFFFFFF' }, name: '微软雅黑' };
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: BLUE } };
        cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
        cell.border = { bottom: { style: 'thin', color: { argb: BORDER } } };
    });
}

function styleSection(row) {
    row.eachCell({ includeEmpty: true }, cell => {
        cell.font = { bold: true, color: { argb: 'FF1F4E78' }, name: '微软雅黑' };
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: LIGHT_BLUE } };
    });
}

function formatSeverity(cell, severity) {
    const formats = {
        严重: ['FFF4CCCC', 'FF990000'], 预警: ['FFFFF2CC', 'FF7A6200'],
        增长: ['FFD9EAD3', 'FF274E13'], 稳定: ['FFF3F3F3', 'FF666666'], 不可判定: ['FFE0E0E0', 'FF666666'],
    };
    const [fill, color] = formats[severity] || formats['稳定'];
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: fill } };
    cell.font = { bold: true, color: { argb: color } };
}

function formatFactor(cell, factor) {
    const formats = { 流量: ['FFD6EAF8', 'FF1A5276'], 转化率: ['FFD9C2EC', 'FF5B2C8E'], 客单价: ['FFFFF2CC', 'FF7A6200'], 口径残差: ['FFF4CCCC', 'FF990000'] };
    if (!formats[factor]) return;
    const [fill, color] = formats[factor];
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: fill } };
    cell.font = { bold: true, color: { argb: color } };
}

function safe(value) { return value === '' || value === undefined ? null : value; }
function textCell(value) { return { richText: [{ text: String(value ?? '') }] }; }

function buildSummaryData(results, quality) {
    const valid = results.filter(item => item.valid);
    const gmvPrev = valid.reduce((sum, item) => sum + item.gmvPrev, 0);
    const gmv = valid.reduce((sum, item) => sum + item.gmv, 0);
    const loss = valid.reduce((sum, item) => sum + Math.min(item.gmvDelta, 0), 0);
    const severity = Object.fromEntries(['严重', '预警', '稳定', '增长', '不可判定'].map(key => [key, results.filter(item => item.severity === key).length]));
    const factors = {};
    for (const item of valid) factors[item.primaryFactor] = (factors[item.primaryFactor] || 0) + 1;
    return { gmvPrev, gmv, change: gmvPrev ? (gmv - gmvPrev) / gmvPrev : null, loss, severity, factors, groups: groupCauses(results), quality };
}

async function writeWorkbook(filePath, rawRows, results, cfg, quality) {
    const workbook = new ExcelJS.Workbook();
    workbook.creator = 'GMV Attribution Analyzer';
    workbook.created = new Date();

    const summary = buildSummaryData(results, quality);
    const wsSummary = workbook.addWorksheet('执行摘要', { views: [{ showGridLines: false }] });
    wsSummary.columns = [{ width: 27 }, { width: 22 }, { width: 70 }];
    wsSummary.mergeCells('A1:C1');
    wsSummary.getCell('A1').value = 'GMV归因执行摘要';
    wsSummary.getCell('A1').font = { bold: true, size: 18, color: { argb: 'FFFFFFFF' }, name: '微软雅黑' };
    wsSummary.getCell('A1').fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: BLUE } };
    wsSummary.getCell('A1').alignment = { horizontal: 'center', vertical: 'middle' };
    wsSummary.getRow(1).height = 40;
    const summaryRows = [
        [null, null, null], ['核心指标', null, null],
        ['SKU总数', results.length, '参与本次分析的SKU数量'],
        ['本期GMV', summary.gmv, '有效SKU口径'], ['上期GMV', summary.gmvPrev, '有效SKU口径'],
        ['GMV环比', summary.change, '本期相对上期'], ['下跌SKU损失额', summary.loss, '仅汇总负向GMV变动'],
        ['数据质量评分', quality.score, '1为最佳'], ['质量告警行数', quality.flaggedRows, '需先复核口径再行动'],
        [null, null, null], ['严重度分布', null, null],
        ...Object.entries(summary.severity).map(([key, value]) => [key, value, null]),
        [null, null, null], ['主因分布', null, null],
        ...Object.entries(summary.factors).sort((a, b) => b[1] - a[1]).map(([key, value]) => [key, value, null]),
        [null, null, null], ['优先行动', null, null],
        ...summary.groups.slice(0, 8).map(group => [group.label, `${group.skus.length}个SKU / 损失${Math.abs(group.gmvLoss).toFixed(0)}`, `${group.priority}｜${group.action}`]),
    ];
    for (const values of summaryRows) wsSummary.addRow(values.map(safe));
    wsSummary.eachRow((row, index) => {
        row.eachCell({ includeEmpty: true }, cell => { cell.alignment = { vertical: 'middle', wrapText: true }; });
        if (index > 1 && ['核心指标', '严重度分布', '主因分布', '优先行动'].includes(row.getCell(1).value)) styleSection(row);
    });
    wsSummary.getColumn(2).numFmt = '#,##0.0';
    wsSummary.getCell('B4').numFmt = '#,##0';
    wsSummary.getCell('B5').numFmt = '#,##0';
    wsSummary.getCell('B6').numFmt = '#,##0';
    wsSummary.getCell('B7').numFmt = '0.0%';
    wsSummary.getCell('B8').numFmt = '#,##0';
    wsSummary.getCell('B9').numFmt = '0.00';
    wsSummary.getCell('B10').numFmt = '#,##0';

    const detailHeaders = ['商品编码', '商品名称', '严重度', '本期GMV', '上期GMV', 'GMV变动额', 'GMV变动率', '流量变动率', '转化率变动率', '客单价变动率', '流量贡献额', '转化率贡献额', '客单价贡献额', '口径残差', '主因', '主因解释占比', '首要根因', '行动优先级', '证据', '推荐动作', '诊断结论', '数据质量标记'];
    const wsDetail = workbook.addWorksheet('SKU归因明细', { views: [{ state: 'frozen', ySplit: 1, showGridLines: false }] });
    wsDetail.addRow(detailHeaders); styleHeader(wsDetail.getRow(1));
    const widths = [18, 30, 10, 14, 14, 14, 12, 12, 14, 14, 14, 14, 14, 14, 12, 14, 20, 12, 28, 38, 46, 38];
    widths.forEach((width, index) => { wsDetail.getColumn(index + 1).width = width; });
    for (const result of results) {
        const top = result.topCause || {};
        const values = [result.sku, result.name, result.severity, result.gmv, result.gmvPrev, result.gmvDelta, result.gmvChange, result.trafficChange, result.cvrChange, result.aovChange, result.trafficContribution, result.cvrContribution, result.aovContribution, result.residual, result.primaryFactor, result.primaryShare, top.label, top.priority, top.evidence, top.action, result.diagnosis, (result.qualityFlags || []).join('；')];
        const row = wsDetail.addRow(values.map(safe));
        row.getCell(1).value = textCell(result.sku);
        row.getCell(1).numFmt = '@';
        [7, 8, 9, 10, 16].forEach(col => { row.getCell(col).numFmt = '0.0%'; });
        [4, 5, 6, 11, 12, 13, 14].forEach(col => { row.getCell(col).numFmt = '#,##0.0'; });
        formatSeverity(row.getCell(3), result.severity); formatFactor(row.getCell(15), result.primaryFactor);
        if ((result.qualityFlags || []).length) { row.getCell(22).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF4CCCC' } }; row.getCell(22).font = { color: { argb: 'FF990000' }, bold: true }; }
        row.eachCell(cell => { cell.alignment = { vertical: 'middle', wrapText: true }; });
    }
    wsDetail.autoFilter = `A1:V${results.length + 1}`;

    const groups = groupCauses(results);
    const wsCauses = workbook.addWorksheet('根因行动汇总', { views: [{ state: 'frozen', ySplit: 1, showGridLines: false }] });
    wsCauses.addRow(['问题根因', '维度', '优先级', 'SKU数量', 'GMV损失额', '涉及SKU', '推荐动作']); styleHeader(wsCauses.getRow(1));
    [24, 12, 10, 10, 16, 50, 54].forEach((width, index) => { wsCauses.getColumn(index + 1).width = width; });
    for (const group of groups) {
        const row = wsCauses.addRow([group.label, group.dimension, group.priority, group.skus.length, group.gmvLoss, textCell(group.skus.join('、')), group.action]);
        row.getCell(6).numFmt = '@';
        row.getCell(5).numFmt = '#,##0.0'; formatFactor(row.getCell(2), group.dimension);
        row.eachCell(cell => { cell.alignment = { vertical: 'middle', wrapText: true }; });
    }
    if (groups.length) wsCauses.autoFilter = `A1:G${groups.length + 1}`;

    const matrixHeaders = ['商品编码', '商品名称', '严重度', 'GMV变动率', '流量变动率', '转化率变动率', '客单价变动率', 'CPO', '前台差评率', '价格星级', '商详停留秒', 'QCR', '广告费率', '可用库存', '首要根因', '全部信号'];
    const wsMatrix = workbook.addWorksheet('全指标诊断矩阵', { views: [{ state: 'frozen', ySplit: 1, showGridLines: false }] });
    wsMatrix.addRow(matrixHeaders); styleHeader(wsMatrix.getRow(1));
    [18, 30, 10, 12, 12, 14, 14, 12, 14, 12, 14, 12, 12, 12, 20, 60].forEach((width, index) => { wsMatrix.getColumn(index + 1).width = width; });
    for (const result of results) {
        const row = wsMatrix.addRow([result.sku, result.name, result.severity, result.gmvChange, result.trafficChange, result.cvrChange, result.aovChange, result.cpo, result.badReview, result.priceStar, result.dwell, result.qcr, result.adRate, result.inventory, result.topCause?.label, (result.causes || []).map(item => `${item.priority}:${item.label}`).join('；')].map(safe));
        row.getCell(1).value = textCell(result.sku);
        row.getCell(1).numFmt = '@';
        [4, 5, 6, 7, 9, 13].forEach(col => { row.getCell(col).numFmt = '0.0%'; });
        formatSeverity(row.getCell(3), result.severity);
        row.eachCell(cell => { cell.alignment = { vertical: 'middle', wrapText: true }; });
    }
    wsMatrix.autoFilter = `A1:P${results.length + 1}`;

    const wsMethod = workbook.addWorksheet('方法与参数', { views: [{ state: 'frozen', ySplit: 1, showGridLines: false }] });
    wsMethod.addRow(['项目', '值', '说明']); styleHeader(wsMethod.getRow(1));
    wsMethod.columns = [{ width: 32 }, { width: 20 }, { width: 86 }];
    const methodRows = [
        ['归因框架', 'GMV=UV×CVR×客单价', '使用精确Shapley分解，三个贡献额严格加总到模型GMV变动'],
        ['口径残差', '报表GMV变动-模型GMV变动', '残差单独展示，避免把口径差异错误解释为业务驱动'],
        ['结论边界', '诊断而非因果证明', '规则信号用于定位优先排查方向，不能仅凭相关性声称因果'],
        ...Object.entries(cfg).filter(([, value]) => typeof value !== 'object').map(([key, value]) => [key, value, '本次运行参数']),
    ];
    for (const values of methodRows) wsMethod.addRow(values.map(safe));
    wsMethod.eachRow(row => row.eachCell(cell => { cell.alignment = { vertical: 'middle', wrapText: true }; }));

    const wsRaw = workbook.addWorksheet('原始数据', { views: [{ state: 'frozen', ySplit: 1, showGridLines: false }] });
    const rawHeaders = rawRows.length ? Object.keys(rawRows[0]) : [];
    const sensitiveColumns = new Set(cfg.sensitiveColumns || []);
    wsRaw.addRow(rawHeaders); styleHeader(wsRaw.getRow(1));
    rawHeaders.forEach((header, index) => { wsRaw.getColumn(index + 1).width = Math.min(Math.max(String(header).length * 2 + 4, 12), 26); });
    const skuHeaderIndex = rawHeaders.findIndex(header => ['商品编码', 'SKU', 'SKU ID', 'sku_id'].includes(header));
    for (const rawRow of rawRows) {
        const row = wsRaw.addRow(rawHeaders.map(header => sensitiveColumns.has(header) && rawRow[header] ? '[已脱敏]' : safe(rawRow[header])));
        if (skuHeaderIndex >= 0) {
            row.getCell(skuHeaderIndex + 1).value = textCell(rawRow[rawHeaders[skuHeaderIndex]]);
            row.getCell(skuHeaderIndex + 1).numFmt = '@';
        }
    }
    if (rawRows.length && rawHeaders.length) wsRaw.autoFilter = { from: { row: 1, column: 1 }, to: { row: rawRows.length + 1, column: rawHeaders.length } };

    await workbook.xlsx.writeFile(filePath);
    return { summary, groups, sheetCount: workbook.worksheets.length };
}

module.exports = { readWorkbook, writeWorkbook, buildSummaryData };
