#!/usr/bin/env node
'use strict';

const fs = require('fs');
const path = require('path');
const { analyzeRows } = require('./attribution');
const { validateInputFile, validateHeaders, validateConfig, qualitySummary } = require('./validator');
const { readWorkbook, writeWorkbook } = require('./excel-io');

function parseArgs(argv) {
    const args = { input: '', output: '', config: '', dryRun: false, help: false };
    for (let i = 2; i < argv.length; i++) {
        const arg = argv[i];
        if (['--input', '-i'].includes(arg)) args.input = argv[++i];
        else if (['--output', '-o'].includes(arg)) args.output = argv[++i];
        else if (['--config', '-c'].includes(arg)) args.config = argv[++i];
        else if (['--dry-run', '-d'].includes(arg)) args.dryRun = true;
        else if (['--help', '-h'].includes(arg)) args.help = true;
    }
    return args;
}

function help() {
    console.log(`GMV Attribution Analyzer\n\n用法:\n  node src/cli.js --input input.xlsx [--output output.xlsx] [--config config.json] [--dry-run]\n\n输出: 执行摘要、SKU归因明细、根因行动汇总、全指标诊断矩阵、方法与参数、原始数据`);
}

function loadConfig(configPath) {
    const base = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'config', 'default.json'), 'utf8'));
    if (!configPath) return base;
    return { ...base, ...JSON.parse(fs.readFileSync(configPath, 'utf8')) };
}

async function main() {
    const args = parseArgs(process.argv);
    if (args.help) return help();
    const fileCheck = validateInputFile(args.input);
    if (!fileCheck.valid) throw new Error(fileCheck.errors.join('；'));
    const cfg = loadConfig(args.config);
    const configCheck = validateConfig(cfg);
    if (!configCheck.valid) throw new Error(configCheck.errors.join('；'));
    const input = await readWorkbook(args.input);
    const headerCheck = validateHeaders(input.headers, cfg);
    if (!headerCheck.valid) throw new Error(headerCheck.errors.join('；'));
    const results = analyzeRows(input.rows, cfg);
    const quality = qualitySummary(results);
    const severe = results.filter(item => item.severity === '严重').length;
    const warning = results.filter(item => item.severity === '预警').length;
    console.log(`读取: ${input.rows.length}个SKU / Sheet=${input.sheetName}`);
    headerCheck.warnings.forEach(message => console.log(`提示: ${message}`));
    console.log(`诊断: 严重${severe}，预警${warning}，质量评分${quality.score}`);
    if (args.dryRun) return;
    const output = args.output || path.join(path.dirname(args.input), `${path.basename(args.input, '.xlsx')}_attribution.xlsx`);
    const written = await writeWorkbook(output, input.rows, results, cfg, quality);
    console.log(`输出: ${output} / ${written.sheetCount}个Sheet`);
}

main().catch(error => { console.error(`处理失败: ${error.message}`); process.exit(1); });

module.exports = { parseArgs, loadConfig };
