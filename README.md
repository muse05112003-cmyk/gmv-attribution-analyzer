# GMV Attribution Analyzer｜SKU级GMV归因与行动诊断

把SKU表现Excel转换为可对账的GMV贡献分解、业务根因假设和优先行动清单。

项目源于京东实习期间的电商经营分析场景。公开版本经过独立重构，仅使用虚构合成数据，不代表京东官方产品或观点；规则输出用于辅助人工排查，不构成自动化经营决策。

![执行摘要](docs/assets/executive-summary.png)

## 为什么这个项目不只是在算环比

旧式做法常把“变化率绝对值最大”的指标直接叫作主因，但`GMV = UV × CVR × 客单价`是乘法关系，多因子同时变化时会产生交互项。本项目采用精确Shapley分解：

- 流量、转化率、客单价贡献额严格加总到模型GMV变动；
- 报表GMV与模型GMV不一致时，差额进入`口径残差`；
- 业务规则只负责提出可验证的排查假设，不把相关性写成因果；
- 根因汇总按GMV损失额和行动优先级排序，而非只看SKU数量。

## 输出

| Sheet | 作用 |
|---|---|
| `执行摘要` | 总GMV、损失额、严重度、主因和优先行动 |
| `SKU归因明细` | 每个SKU的贡献额、残差、根因、证据与建议 |
| `根因行动汇总` | 按根因汇总SKU、损失额和批量动作 |
| `全指标诊断矩阵` | UV/CVR/AOV、CPO、差评、价格力、停留、广告和库存信号 |
| `方法与参数` | 分解方法、结论边界和本次阈值 |
| `原始数据` | 输入备份；配置中的负责人字段自动脱敏 |

![SKU归因明细](docs/assets/sku-detail.png)

## 快速开始

要求Node.js 18或更高版本。

```bash
npm ci
npm test
npm run demo
```

Demo会重建12个完全虚构的SKU，运行完整分析，并自动验证六个Sheet、完整SKU ID、贡献对账、业务根因、增长对照、隐私脱敏和口径告警。

## CLI

```bash
node src/cli.js --input input.xlsx --output output.xlsx
node src/cli.js --input input.xlsx --dry-run
node src/cli.js --input input.xlsx --config custom-config.json
node src/cli.js --help
```

最低输入字段：商品编码、商品名称、本期/上期GMV、本期/上期客单价，以及两期总流量或搜索/推荐UV。CVR可直接提供，也可由`GMV÷客单价÷流量`估算。

## 分析框架

```mermaid
flowchart LR
    A[SKU Excel] --> B[Schema与质量检查]
    B --> C[GMV恒等式对账]
    C --> D[Shapley贡献分解]
    D --> E[流量贡献]
    D --> F[转化率贡献]
    D --> G[客单价贡献]
    C --> H[口径残差]
    E --> I[业务指标二次诊断]
    F --> I
    G --> I
    I --> J[根因与行动优先级]
    H --> K[人工复核]
    J --> L[Excel报告]
    K --> L
```

## 二次诊断信号

- 流量：搜索UV、推荐UV、广告费率；
- 转化：CPO、QCR、前台差评率、价格星级、商详停留、商品信息分；
- 客单价：AOV变动与后续价格/促销结构排查；
- 供给：可用库存和上下柜状态，P0风险可优先于表现层指标。

详细定义、公式、阈值和方法边界见[方法文档](docs/methodology.md)。

## 项目结构

```text
├── src/                     # CLI、归因引擎、校验、Excel I/O
├── config/default.json      # 阈值、必填字段与脱敏配置
├── tests/                   # 单元与Excel集成测试
├── examples/synthetic-demo/ # 可复现的虚构输入、输出与验收
├── docs/                    # 方法、截图和发布清单
├── SKILL.md                 # AI Agent工作流
└── .github/workflows/ci.yml # Node 18/20/22持续集成
```

## 面试中可以讲什么

1. 为什么乘法指标不能用“变化率最大”替代贡献分解；
2. 如何用Shapley方法公平分配交互效应，并做到金额对账；
3. 如何区分贡献分解、根因假设和因果结论；
4. 如何处理GMV口径不一致、缺失CVR和观察指标噪声；
5. 如何把SKU诊断沉淀为可批量执行的根因行动清单。

## 数据与使用边界

- 合成Demo不含任何真实业务数据；
- 公开前应确认案例和代码的发布权限；
- 负责人字段按配置在输出中替换为`[已脱敏]`；
- 有质量告警的SKU必须复核口径后再行动；
- 规则阈值是可配置假设，迁移到其他组织前需要回测校准。

## License

[MIT](LICENSE)
