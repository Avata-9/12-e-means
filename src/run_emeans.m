% Run from the project root in Baltamatica 2025.
clear;
addpath('src');
max_epoch = 25;
tuning_epochs = 5;
run_tuning = true;
loss_header = 'epoch,loss,sse,seconds,cumulative_seconds,nonempty_buckets,revival_count';
assert(exist('data/clip_embeddings.mat', 'file') == 2, ...
    'Missing data/clip_embeddings.mat; merge the group12_A handoff first.');
assert(exist('outputs/centers_init.mat', 'file') == 2, ...
    'Missing outputs/centers_init.mat; merge the group12_A handoff first.');
if ~exist('outputs/emeans_tuning', 'dir')
    mkdir('outputs/emeans_tuning');
end
v = load('data/clip_embeddings.mat', 'X_train');
X = double(v.X_train);
clear v;
v = load('outputs/centers_init.mat', 'centers_init');
centers_init = double(v.centers_init);
clear v;
[n, d] = size(X);
k = size(centers_init, 1);
assert(n == 50000 && d == 512 && k == 1000 && size(centers_init,2) == d);
assert(all(isfinite(X(:))) && all(isfinite(centers_init(:))));

base = emeans_default_config();
base.max_epoch = max_epoch;
base.schedule_epochs = max_epoch;
tags = {};
configs = {};
cfg = base; configs{end+1} = cfg; tags{end+1} = 'base_batch_2048_cosine_revive_5';
cfg = base; cfg.batch_size = 1024; configs{end+1} = cfg; tags{end+1} = 'batch_1024';
cfg = base; cfg.batch_size = 4096; configs{end+1} = cfg; tags{end+1} = 'batch_4096';
cfg = base; cfg.schedule = 'constant'; cfg.eta_min = cfg.eta_max; configs{end+1} = cfg; tags{end+1} = 'constant_eta_0_5';
cfg = base; cfg.schedule = 'constant'; cfg.eta_max = 0.1; cfg.eta_min = 0.1; configs{end+1} = cfg; tags{end+1} = 'constant_eta_0_1';
cfg = base; cfg.revival_interval = 1; configs{end+1} = cfg; tags{end+1} = 'revive_every_1';
cfg = base; cfg.revival_interval = 10; configs{end+1} = cfg; tags{end+1} = 'revive_every_10';
cfg = base; cfg.revival_interval = 0; configs{end+1} = cfg; tags{end+1} = 'no_revival';

values = zeros(numel(configs), 7);
selected_index = 0;
best_loss = Inf;
best_used = -1;
best_seconds = Inf;
if run_tuning
    for i = 1:numel(configs)
        cfg = configs{i};
        cfg.max_epoch = tuning_epochs;
        cfg.schedule_epochs = max_epoch;
        configs{i} = cfg;
        fprintf('EMEANS_TUNING_START tag=%s batch=%d schedule=%s eta_max=%g eta_min=%g revival_interval=%d\n', ...
            tags{i}, cfg.batch_size, cfg.schedule, cfg.eta_max, cfg.eta_min, cfg.revival_interval);
        result = emeans_train(X, centers_init, cfg, ['cache/emeans_tuning/', tags{i}]);
        curve = result.curve;
        values(i,:) = [curve(end,1), curve(end,2), curve(end,3), curve(end,5), ...
            curve(end,6), curve(end,6)/k, result.total_revivals];
        save_numeric_csv(['outputs/emeans_tuning/', tags{i}, '_loss.csv'], loss_header, curve);
        fprintf('EMEANS_TUNING_END tag=%s loss=%.12g seconds=%.6f used=%d revivals=%d\n', ...
            tags{i}, curve(end,2), curve(end,5), curve(end,6), result.total_revivals);
        if cfg.revival_interval > 0
            is_better = curve(end,2) < best_loss - 1e-12;
            is_tie = abs(curve(end,2) - best_loss) <= 1e-12;
            if is_better || (is_tie && curve(end,6) > best_used) || ...
                    (is_tie && curve(end,6) == best_used && curve(end,5) < best_seconds)
                selected_index = i;
                best_loss = curve(end,2);
                best_used = curve(end,6);
                best_seconds = curve(end,5);
            end
        end
    end
else
    selected_index = 1;
    cfg = configs{1};
    cfg.max_epoch = tuning_epochs;
    configs{1} = cfg;
end
save_emeans_tuning('outputs/emeans_tuning.csv', tags, configs, values, selected_index);
selected = configs{selected_index};
selected.max_epoch = max_epoch;
selected.schedule_epochs = max_epoch;
fprintf('EMEANS_SELECTED tag=%s batch=%d schedule=%s eta_max=%g eta_min=%g revival_interval=%d\n', ...
    tags{selected_index}, selected.batch_size, selected.schedule, selected.eta_max, ...
    selected.eta_min, selected.revival_interval);

revived = emeans_train(X, centers_init, selected, 'cache/emeans_final_revival');
no_revival_config = selected;
no_revival_config.revival_interval = 0;
no_revival = emeans_train(X, centers_init, no_revival_config, 'cache/emeans_final_no_revival');

centers_emeans = revived.centers;
centers_emeans_no_revival = no_revival.centers;
save('outputs/centers_emeans.mat', 'centers_emeans');
save('outputs/centers_emeans_no_revival.mat', 'centers_emeans_no_revival');
save_numeric_csv('outputs/centers_emeans.csv', '', centers_emeans);
save_numeric_csv('outputs/centers_emeans_no_revival.csv', '', centers_emeans_no_revival);
save_numeric_csv('outputs/emeans_loss.csv', loss_header, revived.curve);
save_numeric_csv('outputs/emeans_no_revival_loss.csv', loss_header, no_revival.curve);
save_emeans_summary('outputs/emeans_summary.csv', revived, no_revival);

kmeans_curve = readmatrix('outputs/kmeans_loss.csv');
kmeans_curve = kmeans_curve(isfinite(kmeans_curve(:,1)),:);
assert(size(kmeans_curve,1) == max_epoch + 1 && size(kmeans_curve,2) >= 5);
comparison = [(0:max_epoch)', kmeans_curve(:,2), revived.curve(:,2), no_revival.curve(:,2), ...
    kmeans_curve(:,5), revived.curve(:,5), no_revival.curve(:,5)];
save_numeric_csv('outputs/loss_epoch_comparison.csv', ...
    'epoch,kmeans_loss,emeans_loss,emeans_no_revival_loss,kmeans_cumulative_seconds,emeans_cumulative_seconds,emeans_no_revival_cumulative_seconds', comparison);
fprintf('EMEANS_COMPLETE selected=%s loss=%.12g no_revival_loss=%.12g revivals=%d used=%d/%d\n', ...
    tags{selected_index}, revived.curve(end,2), no_revival.curve(end,2), ...
    revived.total_revivals, revived.curve(end,6), k);
