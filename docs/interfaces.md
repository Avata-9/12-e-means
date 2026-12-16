# 分工接口

## A 已提供的输入和输出

- `data/clip_embeddings.mat` 中的 `X_train` 是 `50000×512`，`X_test` 是 `10000×512`，分别对应官方训练集与测试集。向量为 L2 归一化的 `float32`，保留官方行顺序。Python 也可读取对应的 `train_embeddings.npy` 和 `test_embeddings.npy`。
- `data/image_manifest.csv` 用 `split,row_id,image_id,fine_label,class_name` 对应原图。`row_id` 在每个划分内从 0 开始。原图档案位于 `cache/cifar-100-python.tar.gz`。
- `outputs/centers_init.mat` 中的 `centers_init` 是共同初始中心。最终的 `outputs/centers_kmeans.mat` 中变量为 `centers_kmeans`。两者的 CSV 都是无表头的 `1000×512` 数值矩阵，每行一个中心。中心的行号就是零基桶号。
- `outputs/ivf_kmeans.mat` 包含 `assignments`、`bucket_table`、`member_rows`。CSV 对应文件为 `ivf_kmeans_assignments.csv`、`ivf_kmeans_buckets.csv`、`ivf_kmeans_members.csv`。

| 表 | 按顺序排列的列 | 含义 |
| --- | --- | --- |
| 分配 | `row_id,bucket_id,distance_sq_l2` | 每条训练向量的最近中心及其平方 L2 距离 |
| 桶偏移 | `bucket_id,start_offset,end_offset,count` | 用零基左闭右开的范围切成员表，空桶的起止偏移相同 |
| 桶成员 | `row_id` | 各桶内按中心距离升序，同距按行号 |
| 收敛记录 | `epoch,loss,sse,seconds,cumulative_seconds,nonempty_buckets` | 初始中心为第 0 轮，`loss` 是更新后训练集到最近中心的平均平方距离 |

北太天元读取零基行号或桶号后加 1 再用于数组索引。桶成员用 `member_rows(start_offset+1:end_offset)` 取出。

## B、C、D 对接草案

- B 复用 `X_train` 和 A 的 `centers_init`，导出 `centers_emeans.csv` 与 `centers_emeans_no_revival.csv`，并提供同名 MAT 文件。两份中心文件沿用 A 的列数、无表头约定和桶号规则。`emeans_loss.csv`、`emeans_no_revival_loss.csv` 保留 A 的六列并加入 `revival_count`；每轮 loss 和利用率用全量训练集评估，训练耗时排除额外评估和文件写入。`emeans_summary.csv` 提供最终利用率与累计复活次数，`emeans_tuning.csv` 和 `loss_epoch_comparison.csv` 分别用于调参依据和 A/B 曲线。算法、字段和复现命令见 [B 部分说明](part-b.md)。
- C 对每套中心用平方 L2 做分桶、选桶和桶内精排。两套索引使用同一份 `X_test` 和同一份 gallery 暴力 Top-10 作为真值。`recall_curve.csv` 建议每行记录 `method,n_probe,recall_at_10`，`n_probe` 取 1、5、10、20、50，Recall@10 用 0 到 1 的小数表示。有／无复活的结果使用不同的 `method` 值，便于与中心利用率对应。
- D 通过 `split` 与 `row_id` 取原图，用桶偏移表生成相册。查询演示使用 C 给出的测试行号、扫描桶号列表、IVF 与暴力检索的 Top-10 训练行号和耗时。速度、收敛、召回率图分别读取相应的实验记录。
