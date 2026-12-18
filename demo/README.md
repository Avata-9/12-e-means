# 近邻 · 第 12 组

完整解压仓库，在 Chrome 或 Edge 中打开 `demo/index.html`。首次载入会读取约 168 MB 的本地资源。可以断网使用，无需安装 Node、Python、北太天元或下载实验交接包。GitHub 的文件浏览页只展示 HTML 源码。

![以图找图界面](query.png)

## 验证一次查询

1. 首页默认展示测试图 2（海豹）。使用 e-means，扫描 10 个桶，可看到 541 张候选和 8 个 Top 10 命中。
2. 点击查询图，按编号或类别选择其他测试图。点击「播放扫描」或按左右方向键查看中间步骤，点击近邻可进入对应的桶。
3. 切到「召回」，对比三种索引在五档扫描量下的召回率与平均候选数。「聚类」和「复活」展示可调参数的二维模拟。「收敛」可切换到 CIFAR-100 实测。

## 数据口径

- 数据来自小组 A、B 实验与 12 月 18 日 Phase C 复现包，图片来自 [CIFAR-100](https://www.cs.toronto.edu/~kriz/cifar.html)。图库为训练集 50,000 张，查询集为测试集 10,000 张。页面只支持这组查询，不接受外部图片。
- k-means、e-means、有意关闭复活的 e-means 各有 1,000 个桶。扫描 1、5、10、20、50 个桶时采用 Phase C 实测结果，其余中间步由原向量预先复算。同距离时实测档保留原顺序。PCA 投影只用于画图。
- 训练页使用 Phase C 复现计时。启用复活的 e-means 用时 67.44 秒，和 B 初次运行报告的 187.48 秒属于不同批次。请勿把两次计时混用。
- `data/` 保存页面所需的索引、训练统计和分片图片。原始特征矩阵与训练环境均不需要。字体和 Vue 的许可见 [THIRD_PARTY_NOTICES.txt](THIRD_PARTY_NOTICES.txt)。

## 开发与验收

使用 Node.js 22 和 npm，在本目录运行以下命令。

```sh
npm ci
npm run dev
```

开发入口是 `/dev.html`。页面组件在 `src/views/`，检索结果解码在 `src/ivf.js`，二维模拟在 `src/simulation.js`。修改源码后请重建并连同 `preview/` 一起提交。构建只更新脚本与样式，两种入口共用 `data/`。

```sh
npm run build
npx playwright install chromium
npm test
```

测试用 Chromium 离线打开 `index.html`，核对 15 组统计和样例排名，并检查导航、图表、弹窗、键盘操作及四种视口。需要 HTTP 预览时运行 `npm run preview`。
