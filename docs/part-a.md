# 第 12 组 A 部分　CIFAR-100 的 k-means IVF 基线

组内选题是用 e-means 加速 IVF 的建索引过程，并比较等桶数下的建索引耗时和检索质量。A 部分提供后续 e-means 使用的数据、相同初始中心和 k-means 基线索引。项目口径来自《12组作业选题与研究思路汇报》。仓库代码和完整交接包的合用方式见[项目说明](../README.md)。下文文件路径以项目根目录为基准。

课程仓库已通过 `git pull --ff-only` 从 `6a6eadb` 同步到 `9217ddcf21a626d532b5c83b0d6aeae371c0205a`。同步后核查了与 CIFAR-100、CLIP、e-means 和 IVF 相关的仓库文本，未见本组选题的新增格式约定。

## 本次基线结果

| 指标 | 实测值 |
|---|---:|
| 全量训练轮数 | 25 |
| 初始平均平方距离 | 0.185371225118 |
| 最终平均平方距离 | 0.113265885833 |
| 内置 k-means 累计训练耗时 | 3306.53 秒 |
| 最终 50,000 条向量的分块分配耗时 | 1.96 秒 |
| 非空桶 | 1000 / 1000 |
| 桶大小最小值、中位数、最大值 | 1、49、145 |

第 25 轮达到预设预算时停止，末轮仍有小幅改善。独立核验重新计算了全部 50,000 条向量的最近中心，桶号全部一致，平方距离的最大绝对差为 `3.11e-15`。桶成员是 gallery 行号的完整排列。测试分区的 10,000 条向量保持留出。

前四轮的内置函数原始输出保留在 `logs/kmeans_initial_native.log`。交接曲线使用保存的中心重算这四轮的最近距离，同时保留原训练耗时。重算和后续轮次一起记录在 `logs/kmeans.log`。

## 数据和比较口径

- 官方训练集的 50,000 张图按原顺序用作中心训练和 gallery。官方测试集的 10,000 张图按原顺序保留为查询，每类 100 张。在 A 的中心训练、全量分配和建桶中只使用 gallery。
- [CIFAR-100 官方来源](https://www.cs.toronto.edu/~kriz/cifar.html)和 [OpenAI CLIP 原始检查点](https://github.com/openai/CLIP/blob/main/clip/clip.py)通过发布者校验值检查。下载来源、模型标识、SHA-256、数据集 MD5、推理环境及预处理记录在 `data/embedding_manifest.json`。实际数据文件从 Keras 镜像分块取得，校验结果与官方档案一致，传输记录见 `logs/cifar_download.log`。
- Python 在本机 RTX 3050 Laptop GPU 用 OpenAI CLIP ViT-B/32 取图像投影。图像按官方方式做 RGB 双三次缩放及通道标准化，得到 512 维向量，L2 归一化后按 `float32` 保存。
- 北太天元内置 `kmeans` 使用平方欧氏距离、1000 簇、seed 42、一次初始化、`singleton` 空簇处理及关闭在线交换阶段。初始中心是 1000 个不重复的训练行。北太天元 2025 社区版的 `Display='iter'` 会触发 `usePool` 未定义，完整错误保存在 `logs/native_timing_probe.log`。基线用 `Display='off'`，每次 `MaxIter=1`，以前一轮中心继续。小规模原生对照中，与直接连续运行 6 轮得到的中心逐元素相等，2,800 个分配全部相同，见 `logs/native_step_probe.log`。
- 一轮 k-means 使用全部 50,000 行。每轮更新中心后重新分配来计算 `loss`，其值为训练集到最近中心的平均平方距离，`sse` 是其总和。`seconds` 为本轮内置函数调用时间，`cumulative_seconds` 为它的累积值。读数据、loss 评估、日志、保存和最终建桶的时间不计入训练时间。`epoch=0` 是未更新初始中心的全量评估。运行最多 25 轮，若中心完全不变则提前停止。
- 建桶在北太天元用每块 2,048 行的矩阵乘法计算全量最近中心。中心保留标准 k-means 的算术均值，后续查询分桶和桶内精排使用同样的平方 L2。对 L2 归一化的 gallery 和查询向量，按平方 L2 找精确邻居等价于按余弦相似度排序。

## 给 B、C、D 的文件

| 文件 | 含义 |
|---|---|
| `data/clip_embeddings.mat` | `X_train` 为 50000×512，`X_test` 为 10000×512。含 `labels_train` 和 `labels_test`，标签采用官方零基编号。供北太天元读取。 |
| `data/train_embeddings.npy`、`data/test_embeddings.npy` | 与 MAT 相同的两份 `float32` 向量，供 Python 读取。 |
| `data/image_manifest.csv` | `split,row_id,image_id,fine_label,class_name`。`row_id` 在各 split 内从 0 起，持久图像键为 `train:0`、`test:0` 等。图像可从官方档案对应 split 按行取回。 |
| `outputs/centers_init.mat`、`centers_init.csv`、`initial_center_rows.csv` | 比较实验共用的 1000 个初始中心；最后一个文件映射 `bucket_id` 到训练 `row_id`。 |
| `outputs/centers_kmeans.mat`、`centers_kmeans.csv` | 北太天元导出的 1000×512 最终中心，MAT 变量名为 `centers_kmeans`。CSV 无表头，无行号列。 |
| `outputs/kmeans_loss.csv`、`kmeans_summary.csv` | 每轮 loss、SSE、耗时和非空簇数，以及训练总耗时、建桶耗时、利用率和桶大小。 |
| `outputs/ivf_kmeans_assignments.csv` | 每条 gallery 向量一行，`row_id,bucket_id,distance_sq_l2`。 |
| `outputs/ivf_kmeans_buckets.csv`、`ivf_kmeans_members.csv` | 桶表为 `bucket_id,start_offset,end_offset,count`；成员表只有一列 `row_id`。用左闭右开 `[start_offset,end_offset)` 切成员表，范围内按中心距离升序排列，同距按行号。 |
| `outputs/ivf_kmeans.mat` | 同一索引的北太天元原生输出，变量 `assignments`、`bucket_table` 和 `member_rows` 对应三张 CSV 表。 |
| `logs/embeddings.log`、`logs/kmeans.log`、`outputs/verification.json` | 推理和北太天元控制台原始记录，及全量校验结果和交接文件校验和。 |

导出文件里的桶号、行号和偏移都是零基编号，`bucket_id` 等于中心 CSV 的零基行号。北太天元取中心用 `C(bucket_id+1,:)`。从成员表取闭区间 `start_offset+1:end_offset`；空桶的起止偏移相同。C 部分对两个索引使用同一测试查询和同一 gallery 的暴力平方 L2 Top-10 真值。

## 复现

在一个用于复现实验的目录中保留仓库的 `src`，用空的 `data`、`outputs`、`logs` 存放新结果。Python 需要 PyTorch CUDA、NumPy、Pillow、SciPy。本次使用 Python 3.12 和 NumPy 1.26.4。在兼容的现有环境中可直接使用其依赖。首次推理会在 `cache` 下载并校验公开数据和模型，已有校验通过的文件直接复用。把下面的 `$btCli` 改成实际的北太天元安装路径。

```powershell
New-Item -ItemType Directory -Force -Path cache,data,outputs,logs | Out-Null
python -m pip install --target cache/python_deps numpy==1.26.4
$env:PYTHONPATH = (Resolve-Path cache/python_deps).Path
python -u src/extract_embeddings.py --batch-size 48 *> logs/embeddings.log
$btCli = 'C:/path/to/Baltamatica/lib/baltamaticaCLI.exe'
& $btCli -nodesktop -ce -m src/run_baseline.m *> logs/kmeans.log
python src/verify_baseline.py
```

北太天元桌面也可从本目录依次执行 `addpath('src')` 和 `run_baseline`。检查日志底部的 `EMBEDDINGS_COMPLETE` 和 `BASELINE_COMPLETE`。中断可在相同数据与设置下继续，训练断点位于 `cache/kmeans_steps`，嵌入进度位于 `data/*_progress.json`。更换数据或实验设置时使用新的工作目录。验证脚本将北太天元导出的 MAT 中心矩阵和索引另转存为同值 CSV，并独立验证最近中心和桶内成员。
