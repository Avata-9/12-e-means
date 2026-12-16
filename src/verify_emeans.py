"""Check e-means against an independent NumPy reference and validate full exports."""

import csv
from pathlib import Path

import numpy as np
from scipy.io import loadmat


ROOT = Path(__file__).resolve().parents[1]
HEADER = 'epoch,loss,sse,seconds,cumulative_seconds,nonempty_buckets,revival_count'


def assign(block, centers):
    distances = (np.einsum('ij,ij->i', block, block)[:, None]
                 + np.einsum('ij,ij->i', centers, centers)[None, :]
                 - 2 * block @ centers.T)
    ids = np.argmin(distances, axis=1)
    return ids, np.maximum(0.0, distances[np.arange(len(block)), ids])


def revive(centers, counts, sums, block, ids, threshold=0.1, split_scale=0.05):
    revived = 0
    dead = np.flatnonzero(counts < counts.mean() * threshold)
    for target in dead:
        donor = int(np.argmax(counts))
        old_center = centers[donor].copy()
        members = np.flatnonzero(ids == donor)
        if len(members):
            differences = block[members] - old_center
            farthest = int(np.argmax(np.einsum('ij,ij->i', differences, differences)))
            delta = split_scale * differences[farthest]
        else:
            delta = np.zeros(centers.shape[1])
        if np.linalg.norm(delta) == 0:
            coordinate = (target + revived) % centers.shape[1]
            delta[coordinate] = 1e-3 * max(np.linalg.norm(old_center), 1e-3)
        new_count = counts[donor] / 2
        centers[donor] = old_center - delta
        centers[target] = old_center + delta
        counts[donor] = new_count
        counts[target] = new_count
        sums[donor] = new_count * centers[donor]
        sums[target] = new_count * centers[target]
        revived += 1
    return revived


def reference(x, initial, orders, batch_size=17, revival_interval=2):
    n = len(x)
    k = len(initial)
    centers = initial.copy()
    counts = np.ones(k)
    sums = initial.copy()
    curve = np.zeros((orders.shape[1] + 1, 7))
    ids, distances = assign(x, centers)
    curve[0] = [0, distances.mean(), distances.sum(), 0, 0, len(np.unique(ids)), 0]
    total_revivals = 0
    batches_per_epoch = int(np.ceil(n / batch_size))
    total_steps = orders.shape[1] * batches_per_epoch
    for epoch in range(orders.shape[1]):
        epoch_revivals = 0
        for batch, first in enumerate(range(0, n, batch_size), start=1):
            rows = orders[first:first + batch_size, epoch]
            block = x[rows]
            global_step = epoch * batches_per_epoch + batch
            fraction = (global_step - 1) / max(total_steps - 1, 1)
            eta = 0.05 + 0.5 * (0.5 - 0.05) * (1 + np.cos(np.pi * fraction))
            ids, _ = assign(block, centers)
            one_hot = np.eye(k)[ids]
            counts = (1 - eta) * counts + eta * one_hot.sum(axis=0)
            sums = (1 - eta) * sums + eta * (one_hot.T @ block)
            centers = sums / counts[:, None]
            if revival_interval and global_step % revival_interval == 0:
                epoch_revivals += revive(centers, counts, sums, block, ids)
        total_revivals += epoch_revivals
        ids, distances = assign(x, centers)
        sse = distances.sum()
        curve[epoch + 1] = [epoch + 1, sse / n, sse, 0,
                            0, len(np.unique(ids)), epoch_revivals]
    return centers, counts, sums, curve, total_revivals


def verify_synthetic():
    path = ROOT / 'cache/emeans_verification/synthetic.mat'
    saved = loadmat(path)
    x = saved['X']
    initial = saved['centers_init']
    orders = saved['orders'].astype(np.int64) - 1
    centers, counts, sums, curve, revivals = reference(x, initial, orders)
    np.testing.assert_allclose(saved['centers'], centers, atol=2e-10, rtol=2e-10)
    np.testing.assert_allclose(saved['counts'], counts[:, None], atol=2e-10, rtol=2e-10)
    np.testing.assert_allclose(saved['sum_vectors'], sums, atol=2e-10, rtol=2e-10)
    for column in (0, 1, 2, 5, 6):
        np.testing.assert_allclose(saved['curve'][:, column], curve[:, column], atol=2e-10, rtol=2e-10)
    assert int(saved['total_revivals'].item()) == revivals > 0
    no_revival = reference(x, initial, saved['orders_no_revival'].astype(np.int64) - 1,
                           revival_interval=0)
    np.testing.assert_allclose(saved['centers_no_revival'], no_revival[0], atol=2e-10, rtol=2e-10)
    np.testing.assert_allclose(saved['counts_no_revival'], no_revival[1][:, None], atol=2e-10, rtol=2e-10)
    np.testing.assert_allclose(saved['sum_vectors_no_revival'], no_revival[2], atol=2e-10, rtol=2e-10)
    for column in (0, 1, 2, 5, 6):
        np.testing.assert_allclose(saved['curve_no_revival'][:, column], no_revival[3][:, column],
                                   atol=2e-10, rtol=2e-10)
    assert no_revival[4] == 0
    print(f'EMEANS_SYNTHETIC_VERIFIED epochs={orders.shape[1]} revivals={revivals} no_revival=verified')


def verify_full():
    output = ROOT / 'outputs'
    required = [output / name for name in (
        'centers_emeans.mat', 'centers_emeans_no_revival.mat', 'emeans_loss.csv',
        'emeans_no_revival_loss.csv', 'emeans_summary.csv', 'loss_epoch_comparison.csv')]
    if not all(path.is_file() for path in required):
        print('EMEANS_FULL_SKIPPED complete exports are not present')
        return
    train = np.load(ROOT / 'data/train_embeddings.npy', mmap_mode='r')
    assert train.shape == (50000, 512)
    with (output / 'emeans_summary.csv').open(encoding='utf-8', newline='') as stream:
        summary = {row['method']: row for row in csv.DictReader(stream)}
    for method in ('emeans', 'emeans_no_revival'):
        centers = np.asarray(loadmat(output / f'centers_{method}.mat')[f'centers_{method}'], dtype=np.float64)
        assert centers.shape == (1000, 512) and np.isfinite(centers).all()
        exported = np.loadtxt(output / f'centers_{method}.csv', delimiter=',')
        np.testing.assert_allclose(exported, centers, atol=1e-10, rtol=1e-10)
        curve = np.genfromtxt(output / f'{method}_loss.csv', delimiter=',', names=True)
        assert np.array_equal(curve['epoch'], np.arange(len(curve)))
        assert curve['seconds'][0] == 0 and np.all(curve['seconds'][1:] > 0)
        np.testing.assert_allclose(curve['cumulative_seconds'], np.cumsum(curve['seconds']), atol=1e-5, rtol=1e-8)
        distances = []
        bucket_ids = []
        for first in range(0, len(train), 2048):
            block = np.asarray(train[first:first + 2048], dtype=np.float64)
            ids, distance = assign(block, centers)
            bucket_ids.append(ids)
            distances.append(distance)
        bucket_ids = np.concatenate(bucket_ids)
        distances = np.concatenate(distances)
        np.testing.assert_allclose(curve['loss'][-1], distances.mean(), atol=1e-8, rtol=1e-8)
        assert int(curve['nonempty_buckets'][-1]) == len(np.unique(bucket_ids))
        assert int(summary[method]['total_revivals']) == int(curve['revival_count'].sum())
        assert int(summary[method]['nonempty_buckets']) == len(np.unique(bucket_ids))
        print(f'EMEANS_FULL_VERIFIED method={method} rows={len(train)} loss={distances.mean():.12g}')
    comparison = np.genfromtxt(output / 'loss_epoch_comparison.csv', delimiter=',', names=True)
    revived = np.genfromtxt(output / 'emeans_loss.csv', delimiter=',', names=True)
    no_revival = np.genfromtxt(output / 'emeans_no_revival_loss.csv', delimiter=',', names=True)
    np.testing.assert_allclose(comparison['emeans_loss'], revived['loss'])
    np.testing.assert_allclose(comparison['emeans_no_revival_loss'], no_revival['loss'])
    with (output / 'emeans_tuning.csv').open(encoding='utf-8', newline='') as stream:
        tuning = list(csv.DictReader(stream))
    assert len(tuning) >= 7 and sum(int(row['selected']) for row in tuning) == 1
    selected = next(row for row in tuning if int(row['selected']))
    assert int(selected['batch_size']) == int(summary['emeans']['batch_size'])
    assert int(selected['revival_interval']) == int(summary['emeans']['revival_interval'])
    print(f'EMEANS_EXPORTS_VERIFIED tuning_runs={len(tuning)} selected={selected["tag"]}')


if __name__ == '__main__':
    verify_synthetic()
    verify_full()
