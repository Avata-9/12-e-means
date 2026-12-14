% Run from the project root in Baltamatica 2025.
clear;
addpath('src');
k = 1000;
max_epoch = 25;
seed = 42;
block_size = 2048;
checkpoint_dir = 'cache/kmeans_steps';
if ~exist(checkpoint_dir, 'dir')
    mkdir(checkpoint_dir);
end
fprintf('BASELINE_START k=%d max_epoch=%d seed=%d\n', k, max_epoch, seed);
v = load('data/clip_embeddings.mat', 'X_train');
X = single(v.X_train);
clear v;
n = size(X, 1);
assert(n == 50000 && size(X, 2) == 512);
assert(all(isfinite(X(:))));

state = [];
for candidate = max_epoch:-1:1
    checkpoint = sprintf('%s/epoch_%02d.mat', checkpoint_dir, candidate);
    if exist(checkpoint, 'file') == 2
        try
            state = load(checkpoint);
            break;
        catch
            fprintf('Skipping unreadable checkpoint %s\n', checkpoint);
        end
    end
end
if ~isempty(state)
    assert(isequal(state.settings, [n, size(X,2), k, max_epoch, seed]));
    C = state.C;
    init_rows = state.init_rows;
    curve = state.curve;
    last = state.last;
    converged = state.converged;
    fprintf('BASELINE_RESUME completed_epoch=%d\n', last);
    if ~isfield(state, 'curve_exact')
        % Older checkpoints used the native SSE for the assignments held during
        % the update. Re-evaluate those centers against their nearest gallery rows.
        for epoch = 1:last
            saved = load(sprintf('%s/epoch_%02d.mat', checkpoint_dir, epoch), 'C');
            [ids, d2] = assign_ivf(X, saved.C, block_size);
            curve(epoch+1,[2,3,6]) = [mean(d2), sum(d2), numel(unique(ids))];
            fprintf('KMEANS_REEVALUATED %d mean_sq_l2=%.12g seconds=%.6f used=%d\n', ...
                epoch, curve(epoch+1,2), curve(epoch+1,4), curve(epoch+1,6));
        end
        save_curve(curve(1:last+1,:));
    end
else
    rng(seed, 'twister');
    init_rows = randperm(n, k)';
    C = X(init_rows, :);
    [initial_bucket, initial_d2] = assign_ivf(X, C, block_size);
    curve = zeros(max_epoch+1, 6);
    curve(1,:) = [0, mean(initial_d2), sum(initial_d2), 0, 0, numel(unique(initial_bucket))];
    last = 0;
    converged = false;
    fprintf('INIT mean_sq_l2=%.12g used=%d\n', curve(1,2), curve(1,6));
end
save_numeric_csv('outputs/initial_center_rows.csv', 'bucket_id,row_id', [(0:k-1)', init_rows-1]);
centers_init = X(init_rows,:);
save('outputs/centers_init.mat', 'centers_init');

for epoch = last+1:max_epoch
    if converged
        break;
    end
    before = C;
    t = tic;
    [~, C] = kmeans(X, k, 'Distance', 'sqeuclidean', 'Start', before, ...
        'MaxIter', 1, 'Display', 'off', 'Replicates', 1, ...
        'OnlinePhase', 'off', 'EmptyAction', 'singleton');
    elapsed = toc(t);
    [ids, d2] = assign_ivf(X, C, block_size);
    sse = sum(d2);
    assert(isequal(size(C), [k, size(X,2)]) && isfinite(sse));
    assert(sse <= curve(epoch,3)+1e-4*max(1,curve(epoch,3)));
    curve(epoch+1,:) = [epoch, sse/n, sse, elapsed, curve(epoch,5)+elapsed, numel(unique(ids))];
    last = epoch;
    converged = isequal(C, before);
    settings = [n, size(X,2), k, max_epoch, seed];
    curve_exact = true;
    checkpoint = sprintf('%s/epoch_%02d.mat', checkpoint_dir, epoch);
    save(checkpoint, 'C', 'init_rows', 'curve', 'last', 'converged', 'settings', 'curve_exact');
    save_curve(curve(1:last+1,:));
    fprintf('KMEANS_EPOCH %d mean_sq_l2=%.12g sse=%.12g seconds=%.6f cumulative=%.6f used=%d\n', ...
        epoch, sse/n, sse, elapsed, curve(epoch+1,5), curve(epoch+1,6));
end
save_curve(curve(1:last+1,:));

t = tic;
[bucket, d2] = assign_ivf(X, C, block_size);
assignment_seconds = toc(t);
assert(abs(mean(d2)-curve(last+1,2)) < 1e-5);
centers_kmeans = C;
save('outputs/centers_kmeans.mat', 'centers_kmeans');
rows = (0:n-1)';
counts = accumarray(bucket, 1, [k, 1]);
offsets = [0;cumsum(counts)];
members = sortrows([bucket-1,d2,rows], [1,2,3]);
assignments = [rows,bucket-1,d2];
bucket_table = [(0:k-1)',offsets(1:end-1),offsets(2:end),counts];
member_rows = members(:,3);
save('outputs/ivf_kmeans.mat', 'assignments', 'bucket_table', 'member_rows');
save_numeric_csv('outputs/kmeans_summary.csv', ...
    'epochs,converged,train_seconds,assignment_seconds,mean_sq_l2,sse,nonempty_buckets,utilization,min_bucket,median_bucket,max_bucket', ...
    [last,converged,curve(last+1,5),assignment_seconds,mean(d2),sum(d2),nnz(counts),nnz(counts)/k,min(counts),median(counts),max(counts)]);
fprintf('BASELINE_COMPLETE epochs=%d converged=%d nonempty=%d total=%d mean_sq_l2=%.12g assignment_seconds=%.6f\n', ...
    last,converged,nnz(counts),n,mean(d2),assignment_seconds);
