# 第 12 组 B 部分　e-means 训练与死簇复活

B 复用 A 的 50,000 条训练向量、`k=1000` 共同初始中心和平方 L2 距离。测试集不参与中心训练、调参或 loss 计算。实现全程使用北太天元，不依赖 MATLAB。

## 算法口径

每个 epoch 用 `rng(42 + epoch - 1, 'twister')` 重新打乱全部训练行，再按 batch 顺序处理。初始 EMA 计数为 `N=prior_count=1`，向量和为 `S=C_init`，因此初始时 `S./N` 正好等于共同初始中心。

对一个 batch，先求每个样本的最近中心，得到各簇计数 `n_j` 与向量和 `s_j`，再更新所有簇：

```text
N_j <- (1 - eta) N_j + eta n_j
S_j <- (1 - eta) S_j + eta s_j
C_j <- S_j / N_j
```

未出现在当前 batch 的簇，其计数和向量和按相同比例衰减，中心不变。余弦调度的全局 batch 步数为 `t`，总调度步数为 `T`：

```text
eta_t = eta_min + 0.5 (eta_max - eta_min) [1 + cos(pi (t - 1) / (T - 1))]
```

主实验 `eta_max=0.5`、`eta_min=0.05`，`T` 按 25 个 epoch 计算。调参只运行前 5 个 epoch，但仍使用 25 轮的总调度长度，避免调参与正式实验的步长轨迹不同。固定步长对照使用 `schedule='constant'`，此时 `eta=eta_max`。

### 死簇复活

默认每 5 个 batch 检查一次。`N_j < mean(N)/10` 的簇按编号依次复活；`revival_interval=0` 完全关闭复活。每次复活选择当前 EMA 计数最大的簇作为供体：

1. 在当前 batch 分配给供体的样本中，找到离供体中心最远的向量，取其差向量的 5% 作为 `delta`。
2. 供体中心变为 `old_center-delta`，死簇中心变为 `old_center+delta`。
3. 供体的一半 EMA 计数转给复活簇，两簇的向量和按新中心重算。
4. 若供体在当前 batch 没有成员或差向量为零，使用确定性的坐标微扰打破并列。

每轮 `revival_count` 是该 epoch 的复活次数，汇总表另记累计复活次数。每轮训练结束后对全部 50,000 条向量重新分配，`loss` 是平均平方 L2 距离，`nonempty_buckets` 和利用率也由这次全量分配得到。训练耗时包括打乱、mini-batch 分配、EMA 和复活，不包括全量 loss 评估、控制台输出及文件写入。

## 调参与选择依据

`src/run_emeans.m` 使用一因素一组的 5 轮实验，其他参数保持主配置不变：

| 因素 | 实验值 |
| --- | --- |
| batch 大小 | 1024、2048、4096 |
| EMA 步长 | 余弦 `0.5 -> 0.05`、固定 0.5、固定 0.1 |
| 复活间隔 | 1、5、10、关闭 |

候选主配置必须有复活。首先比较第 5 轮的全量 loss，较低者优先；loss 在 `1e-12` 内并列时依次选择中心利用率更高、累计训练耗时更短的配置。所有候选的实际数值保存在 `outputs/emeans_tuning.csv`，`selected=1` 标识最终配置；逐轮记录位于 `outputs/emeans_tuning/`。选定后，以相同 batch 和 EMA 设置分别运行 25 轮有复活、无复活实验，保证两者可直接对照。

## 全量实验结果

本次调参选择 `constant_eta_0_1`：batch=2048、固定 `eta=0.1`、每 5 个 batch 检查复活。它在第 5 轮取得所有有复活候选中的最低 loss `0.113072141802`。在高步长余弦配置下，batch=4096 比 1024/2048 更好，但 loss 仍为 `0.119174752630`；复活间隔 1、5、10 的 loss 分别为 `0.126599540218`、`0.126886135464`、`0.126646834947`，而无复活为 `0.129521247620`。固定 0.1 在第 5 轮仅复活 401 次，高步长余弦主配置复活 3612 次，说明当前数据上较温和的 EMA 更新减少了过度复活并改善了收敛。这里只说明已测试参数范围内的结果，不能据此断言余弦调度在其他步长范围内一定更差。

| 指标 | A：内置 k-means | B：e-means 有复活 | B：e-means 无复活 |
| --- | ---: | ---: | ---: |
| epoch | 25 | 25 | 25 |
| 最终 loss | 0.113265885833 | **0.112282384205** | 0.116129255487 |
| 最终 SSE | 5663.29429165 | **5614.11921024** | 5806.46277433 |
| 累计训练耗时（秒） | 3306.5286346 | **187.477237** | 128.858142 |
| 平均每轮训练耗时（秒） | 132.261 | 7.499 | 5.154 |
| 最终非空中心 | 1000 / 1000 | 1000 / 1000 | 1000 / 1000 |
| 累计复活次数 | — | 428 | 0 |

有复活 e-means 相对 A 的训练耗时加速 **17.64×**，最终 loss 降低 **0.87%**；它在第 5 轮已用 49.30 秒达到 `0.113072141802`，略低于 A 第 25 轮 loss。相对无复活对照，复活使最终 loss 降低 **3.31%**，代价是训练耗时增加 **45.49%**。428 次复活中的 401 次发生在前 5 轮，后期仅 27 次。

三种方法每轮的全量非空中心均为 1000，利用率曲线重合于 100%。因此本组数据上利用率不能区分复活是否有效，复活的价值体现在 loss；对检索质量的影响仍需结合 C 的 Recall@10 判断。上述耗时均排除全量评估和文件写入，与 A 的计时口径一致。

独立验证已重新分块计算全部 50,000 条向量到两套 B 中心的最近距离，最终 loss、非空簇数、累计复活次数及 CSV/MAT 一致性均通过，记录见 `logs/emeans.log` 和 `logs/emeans_verification.log`。曲线见 `outputs/emeans_curves.png`。

## 输出

| 文件 | 内容 |
| --- | --- |
| `outputs/centers_emeans.csv`、`.mat` | 有复活的最终 1000×512 中心，MAT 变量名 `centers_emeans` |
| `outputs/centers_emeans_no_revival.csv`、`.mat` | 无复活对照中心，MAT 变量名 `centers_emeans_no_revival` |
| `outputs/emeans_loss.csv` | 有复活逐轮记录 |
| `outputs/emeans_no_revival_loss.csv` | 无复活逐轮记录 |
| `outputs/emeans_summary.csv` | 两种方法的最终 loss、耗时、利用率、累计复活次数及配置 |
| `outputs/emeans_tuning.csv`、`outputs/emeans_tuning/*_loss.csv` | 调参汇总与每组逐轮记录 |
| `outputs/loss_epoch_comparison.csv` | A/B 的 loss–epoch 和累计训练耗时对照 |
| `outputs/emeans_curves.png` | A/B loss 曲线及有／无复活的中心利用率曲线 |

两份 B 收敛记录的列均为：

```text
epoch,loss,sse,seconds,cumulative_seconds,nonempty_buckets,revival_count
```

CSV 中心无表头、无行号列，中心零基行号即桶号，与 A/C 的约定一致。

## 复现与验证

先把 A 交接包的 `data/`、`outputs/`、`logs/`、`cache/` 合并到项目根目录，再在 Git Bash 的项目根目录执行：

```bash
mkdir -p logs
/c/baltamatica/lib/baltamaticaCLI.exe -nodesktop -ce -m src/run_emeans.m > logs/emeans.log 2>&1
python src/plot_emeans.py
/c/baltamatica/lib/baltamaticaCLI.exe -nodesktop -m src/verify_emeans.m
python src/verify_emeans.py
```

调参与正式实验分别保存在 `cache/emeans_tuning/<tag>/`、`cache/emeans_final_revival/` 和 `cache/emeans_final_no_revival/`。相同输入与配置下重跑会从最后一个完整 epoch 继续；更换配置时使用新的工作目录，避免混用检查点。

合成验证固定使用 96×5 数据、6 个中心、batch=17 和 4 轮训练。`verify_emeans.py` 独立复算随机顺序下的多 batch 分配、EMA、复活与无复活对照，并核对最终中心、EMA 状态、loss、利用率和复活次数；该样例实际触发 2 次复活。完整输出存在且 A 数据可用时，同一脚本还会分块重算全部训练向量到两套最终中心的距离，核验 loss、桶利用率和 CSV/MAT 一致性。
