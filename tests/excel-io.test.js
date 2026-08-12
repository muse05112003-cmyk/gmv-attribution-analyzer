'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const ExcelJS = require('exceljs');
const config = require('../config/default.json');
const { analyzeRows } = require('../src/attribution');
const { readWorkbook, writeWorkbook } = require('../src/excel-io');
const { qualitySummary } = require('../src/validator');

describe('Excel I/O integration', () => {
    it('读取、分析并输出六个Sheet，同时脱敏负责人', async () => {
        const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gmv-attribution-'));
        const inputPath = path.join(tempDir, 'input.xlsx');
        const outputPath = path.join(tempDir, 'output.xlsx');
        try {
            const workbook = new ExcelJS.Workbook();
            const sheet = workbook.addWorksheet('Sheet1');
            sheet.addRow(['商品编码', '商品名称', '本期GMV', '上期GMV', '本期流量', '上期流量', '本期转化率', '上期转化率', '本期客单价', '上期客单价', '采销负责人']);
            sheet.addRow(['100000000001', '集成测试SKU', 6000, 10000, 1000, 1000, 0.06, 0.1, 100, 100, '测试负责人']);
            await workbook.xlsx.writeFile(inputPath);

            const input = await readWorkbook(inputPath);
            const results = analyzeRows(input.rows, config);
            await writeWorkbook(outputPath, input.rows, results, config, qualitySummary(results));

            const output = new ExcelJS.Workbook();
            await output.xlsx.readFile(outputPath);
            assert.deepEqual(output.worksheets.map(item => item.name), ['执行摘要', 'SKU归因明细', '根因行动汇总', '全指标诊断矩阵', '方法与参数', '原始数据']);
            assert.equal(output.getWorksheet('SKU归因明细').getCell('A2').text, '100000000001');
            assert.equal(output.getWorksheet('原始数据').getCell('K2').value, '[已脱敏]');
        } finally {
            fs.rmSync(tempDir, { recursive: true, force: true });
        }
    });
});
