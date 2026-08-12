'use strict';

const assert = require('node:assert/strict');
const ExcelJS = require('exceljs');
const path = require('path');

function value(cell) {
    const raw = cell.value;
    if (raw === null || raw === undefined) return '';
    if (typeof raw === 'object' && Array.isArray(raw.richText)) return raw.richText.map(part => part.text).join('');
    return raw;
}
function objects(sheet) {
    const headers = Array.from({ length: sheet.columnCount }, (_, index) => String(value(sheet.getRow(1).getCell(index + 1))));
    return Array.from({ length: sheet.rowCount - 1 }, (_, rowIndex) => Object.fromEntries(headers.map((header, colIndex) => [header, value(sheet.getRow(rowIndex + 2).getCell(colIndex + 1))])));
}

async function verify() {
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.readFile(path.join(__dirname, 'output.xlsx'));
    assert.deepEqual(workbook.worksheets.map(sheet => sheet.name), ['执行摘要', 'SKU归因明细', '根因行动汇总', '全指标诊断矩阵', '方法与参数', '原始数据']);
    const rows = objects(workbook.getWorksheet('SKU归因明细'));
    assert.equal(rows.length, 12);
    assert.ok(rows.some(row => row['主因'] === '流量'));
    assert.ok(rows.some(row => row['主因'] === '转化率'));
    assert.ok(rows.some(row => row['主因'] === '客单价'));
    assert.ok(rows.some(row => row['严重度'] === '增长'));
    assert.ok(rows.some(row => String(row['数据质量标记']).includes('口径不一致')));
    assert.ok(rows.every(row => String(row['商品编码']).length === 12));
    for (const row of rows) {
        if (row['严重度'] === '不可判定') continue;
        const reconciled = Number(row['流量贡献额']) + Number(row['转化率贡献额']) + Number(row['客单价贡献额']) + Number(row['口径残差']);
        assert.ok(Math.abs(reconciled - Number(row['GMV变动额'])) < 1e-6, `贡献未对账: ${row['商品编码']}`);
    }
    const groups = objects(workbook.getWorksheet('根因行动汇总'));
    assert.ok(groups.some(row => row['问题根因'] === '搜索流量下滑'));
    assert.ok(groups.some(row => row['问题根因'] === '商详信息混乱'));
    assert.ok(groups.some(row => row['问题根因'] === '断货风险'));
    const raw = objects(workbook.getWorksheet('原始数据'));
    assert.ok(raw.every(row => row['采销负责人'] === '[已脱敏]'));
    console.log('Demo验收通过：12个SKU、四类主因/残差、业务根因、完整SKU ID和贡献对账均已覆盖。');
}

verify().catch(error => { console.error(error); process.exit(1); });
