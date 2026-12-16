% Generate a deterministic mini-batch case for the independent Python reference.
clear;
addpath('src');
out_dir = 'cache/emeans_verification';
if ~exist(out_dir, 'dir')
    mkdir(out_dir);
end
rng(9, 'twister');
n = 96;
k = 6;
X = randn(n, 5);
centers_init = X(1:k,:);
centers_init(2,:) = centers_init(1,:);
opts = emeans_default_config();
opts.batch_size = 17;
opts.max_epoch = 4;
opts.schedule_epochs = 4;
opts.revival_interval = 2;
opts.record_orders = true;
checkpoint_dir = [out_dir, '/steps'];
result = emeans_train(X, centers_init, opts, checkpoint_dir);
resumed = emeans_train(X, centers_init, opts, checkpoint_dir);
assert(isequal(result.centers, resumed.centers) && isequal(result.curve, resumed.curve));
no_revival_opts = opts;
no_revival_opts.revival_interval = 0;
no_revival = emeans_train(X, centers_init, no_revival_opts, '');
assert(no_revival.total_revivals == 0);
centers = result.centers;
counts = result.counts;
sum_vectors = result.sum_vectors;
curve = result.curve;
orders = result.orders;
total_revivals = result.total_revivals;
centers_no_revival = no_revival.centers;
counts_no_revival = no_revival.counts;
sum_vectors_no_revival = no_revival.sum_vectors;
curve_no_revival = no_revival.curve;
orders_no_revival = no_revival.orders;
assert(all(isfinite(centers(:))) && all(counts > 0));
assert(total_revivals > 0);
assert(isequal(size(orders), [n, opts.max_epoch]));
save([out_dir, '/synthetic.mat'], 'X', 'centers_init', 'centers', 'counts', ...
    'sum_vectors', 'curve', 'orders', 'total_revivals', 'centers_no_revival', ...
    'counts_no_revival', 'sum_vectors_no_revival', 'curve_no_revival', 'orders_no_revival');
fprintf('EMEANS_SYNTHETIC_COMPLETE revivals=%d epochs=%d batches_per_epoch=%d\n', ...
    total_revivals, opts.max_epoch, ceil(n/opts.batch_size));
