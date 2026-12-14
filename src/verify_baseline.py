"""Verify the exported IVF against a separate blockwise NumPy reference."""

import csv
import hashlib
import json
from pathlib import Path

import numpy as np
from scipy.io import loadmat


ROOT = Path(__file__).resolve().parents[1]


def main():
    data_dir = ROOT / 'data'
    output = ROOT / 'outputs'
    train = np.load(data_dir / 'train_embeddings.npy', mmap_mode='r')
    test = np.load(data_dir / 'test_embeddings.npy', mmap_mode='r')
    assert train.shape == (50000, 512) and test.shape == (10000, 512)
    for split, array in (('train', train), ('test', test)):
        assert array.dtype == np.float32 and np.isfinite(array).all()
        np.testing.assert_allclose(np.linalg.norm(array, axis=1), 1.0, atol=2e-6, rtol=0)
        assert np.array_equal(array, loadmat(data_dir / 'clip_embeddings.mat', variable_names=[f'X_{split}'])[f'X_{split}'])

    with (data_dir / 'image_manifest.csv').open(encoding='utf-8') as stream:
        images = list(csv.DictReader(stream))
    assert len(images) == len(train) + len(test)
    for split, entries in (('train', images[:len(train)]), ('test', images[len(train):])):
        for row, entry in enumerate(entries):
            assert (entry['split'], entry['row_id'], entry['image_id']) == (split, str(row), f'{split}:{row}')

    centers = np.asarray(loadmat(output / 'centers_kmeans.mat')['centers_kmeans'], dtype=np.float64)
    assert centers.shape == (1000, 512) and np.isfinite(centers).all()
    n, k = len(train), len(centers)
    init = np.loadtxt(output / 'initial_center_rows.csv', delimiter=',', skiprows=1, dtype=np.int64)
    initial_centers = loadmat(output / 'centers_init.mat')['centers_init']
    assert np.array_equal(init[:, 0], np.arange(k)) and len(np.unique(init[:, 1])) == k
    np.testing.assert_allclose(initial_centers, train[init[:, 1]], atol=1e-11, rtol=0)

    ivf = loadmat(output / 'ivf_kmeans.mat')
    assign = ivf['assignments']
    table = ivf['bucket_table'].astype(np.int64)
    members = ivf['member_rows'].ravel().astype(np.int64)
    assert np.array_equal(table, ivf['bucket_table'])
    assert np.array_equal(members, ivf['member_rows'].ravel())
    assert assign.shape == (n, 3) and table.shape == (k, 4) and members.shape == (n,)
    row_ids, bucket_ids = assign[:, :2].T.astype(np.int64)
    assert np.array_equal(assign[:, :2], np.column_stack((row_ids, bucket_ids)))
    assert np.array_equal(row_ids, np.arange(n)) and np.all((0 <= bucket_ids) & (bucket_ids < k))
    counts = np.bincount(bucket_ids, minlength=k)
    ends = np.cumsum(counts)
    assert np.array_equal(table, np.column_stack((np.arange(k), ends-counts, ends, counts)))
    assert np.array_equal(np.sort(members), np.arange(n))
    assert np.array_equal(bucket_ids[members], np.repeat(np.arange(k), counts))
    distances = assign[:, 2]
    within = np.diff(bucket_ids[members]) == 0
    assert np.all(np.diff(distances[members])[within] >= -1e-12)

    center_norms = np.einsum('ij,ij->i', centers, centers)
    max_distance_error = 0.0
    for first in range(0, n, 2048):
        rows = slice(first, first + 2048)
        block = np.asarray(train[rows], dtype=np.float64)
        matrix = np.einsum('ij,ij->i', block, block)[:, None] + center_norms - 2 * (block @ centers.T)
        best = np.argmin(matrix, axis=1)
        best_dist = matrix[np.arange(len(block)), best]
        np.testing.assert_array_equal(best, bucket_ids[rows])
        np.testing.assert_allclose(best_dist, distances[rows], atol=1e-9, rtol=0)
        max_distance_error = max(max_distance_error, float(np.max(np.abs(best_dist - distances[rows]))))

    curve = np.genfromtxt(output / 'kmeans_loss.csv', delimiter=',', names=True)
    summary = np.genfromtxt(output / 'kmeans_summary.csv', delimiter=',', names=True)
    assert np.array_equal(curve['epoch'], np.arange(len(curve)))
    assert np.all(np.diff(curve['loss']) <= 1e-6)
    assert curve['seconds'][0] == 0 and np.all(curve['seconds'][1:] > 0)
    np.testing.assert_allclose(curve['cumulative_seconds'], np.cumsum(curve['seconds']), rtol=1e-9, atol=1e-6)
    np.testing.assert_allclose(curve['loss'][-1], np.mean(distances), atol=1e-5, rtol=0)
    assert int(summary['epochs']) == len(curve) - 1
    assert int(summary['nonempty_buckets']) == np.count_nonzero(counts)

    exports = [
        ('centers_kmeans', centers, '%.17g', ''),
        ('centers_init', initial_centers, '%.17g', ''),
        ('ivf_kmeans_assignments', assign, ('%d', '%d', '%.17g'), 'row_id,bucket_id,distance_sq_l2'),
        ('ivf_kmeans_buckets', table, '%d', 'bucket_id,start_offset,end_offset,count'),
        ('ivf_kmeans_members', members, '%d', 'row_id'),
    ]
    for name, matrix, fmt, header in exports:
        temp = output / f'{name}.tmp'
        np.savetxt(temp, matrix, delimiter=',', fmt=fmt, header=header, comments='')
        temp.replace(output / f'{name}.csv')

    relative_files = [
        'data/clip_embeddings.mat', 'data/train_embeddings.npy', 'data/test_embeddings.npy',
        'data/image_manifest.csv', 'data/embedding_manifest.json',
        *[f'outputs/{name}' for name in ('centers_init.csv', 'centers_init.mat', 'initial_center_rows.csv',
                                         'centers_kmeans.csv', 'centers_kmeans.mat',
                                         'kmeans_loss.csv', 'kmeans_summary.csv', 'ivf_kmeans.mat', 'ivf_kmeans_assignments.csv',
                                         'ivf_kmeans_buckets.csv', 'ivf_kmeans_members.csv')],
        'logs/embeddings.log', 'logs/kmeans.log',
    ]
    relative_files.extend(name for name in ('logs/cifar_download.log', 'logs/native_step_probe.log',
                                            'logs/kmeans_initial_native.log') if (ROOT / name).is_file())
    hashes = {}
    for name in relative_files:
        with (ROOT / name).open('rb') as stream:
            hashes[name] = hashlib.file_digest(stream, 'sha256').hexdigest()
    audit = {
        'status': 'verified', 'train_rows': n, 'held_out_query_rows': len(test), 'centers': k,
        'gallery_assignments_verified': n, 'max_assignment_distance_abs_error': max_distance_error,
        'baseline': {field: float(summary[field]) for field in summary.dtype.names},
        'sha256': hashes,
    }
    temp = output / 'verification.tmp'
    temp.write_text(json.dumps(audit, indent=2) + '\n', encoding='utf-8')
    temp.replace(output / 'verification.json')
    print(f'BASELINE_VERIFIED rows={n} queries={len(test)} centers={k} max_abs_distance_error={max_distance_error:.3g}')


if __name__ == '__main__':
    main()
