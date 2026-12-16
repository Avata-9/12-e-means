function result = emeans_train(X, centers_init, opts, checkpoint_dir)
    X = double(X);
    centers_init = double(centers_init);
    C = centers_init;
    [n, d] = size(X);
    k = size(C, 1);
    assert(size(C, 2) == d && k > 1);
    assert(opts.batch_size >= 1 && opts.max_epoch >= 1);
    assert(opts.eta_max > 0 && opts.eta_max <= 1);
    assert(opts.eta_min > 0 && opts.eta_min <= opts.eta_max);
    assert(opts.schedule_epochs >= opts.max_epoch);
    assert(opts.revival_interval >= 0 && opts.prior_count > 0);
    assert(strcmp(opts.schedule, 'cosine') || strcmp(opts.schedule, 'constant'));

    settings = [n, d, k, opts.max_epoch, opts.batch_size, opts.seed, ...
        opts.eta_max, opts.eta_min, opts.schedule_epochs, opts.revival_interval, ...
        opts.revival_threshold, opts.split_scale, opts.prior_count];
    state = [];
    if ~isempty(checkpoint_dir)
        if ~exist(checkpoint_dir, 'dir')
            mkdir(checkpoint_dir);
        end
        for candidate = opts.max_epoch:-1:1
            checkpoint = sprintf('%s/epoch_%03d.mat', checkpoint_dir, candidate);
            if exist(checkpoint, 'file') == 2
                try
                    state = load(checkpoint);
                    break;
                catch
                    fprintf('EMEANS_SKIP_CHECKPOINT %s\n', checkpoint);
                end
            end
        end
    end

    if ~isempty(state)
        assert(isequal(state.settings, settings));
        assert(strcmp(state.schedule, opts.schedule));
        assert(isequal(state.centers_init, C));
        C = state.C;
        counts = state.counts;
        sum_vectors = state.sum_vectors;
        curve = state.curve;
        orders = state.orders;
        total_revivals = state.total_revivals;
        last = state.last;
        fprintf('EMEANS_RESUME completed_epoch=%d\n', last);
    else
        counts = opts.prior_count*ones(k, 1);
        sum_vectors = opts.prior_count*C;
        curve = zeros(opts.max_epoch + 1, 7);
        if opts.record_orders
            orders = zeros(n, opts.max_epoch);
        else
            orders = [];
        end
        total_revivals = 0;
        [ids, distance2] = assign_ivf(X, C, opts.eval_block_size);
        curve(1,:) = [0, mean(distance2), sum(distance2), 0, 0, numel(unique(ids)), 0];
        last = 0;
        fprintf('EMEANS_INIT mean_sq_l2=%.12g used=%d\n', curve(1,2), curve(1,6));
    end

    batches_per_epoch = ceil(n/opts.batch_size);
    total_steps = opts.schedule_epochs*batches_per_epoch;
    for epoch = last+1:opts.max_epoch
        epoch_timer = tic;
        rng(opts.seed + epoch - 1, 'twister');
        order = randperm(n);
        if opts.record_orders
            orders(:,epoch) = order';
        end
        epoch_revivals = 0;
        for first = 1:opts.batch_size:n
            rows = order(first:min(first + opts.batch_size - 1, n));
            block = X(rows,:);
            batch_rows = numel(rows);
            global_step = (epoch - 1)*batches_per_epoch + ceil(first/opts.batch_size);
            if strcmp(opts.schedule, 'cosine')
                fraction = (global_step - 1)/max(total_steps - 1, 1);
                eta = opts.eta_min + 0.5*(opts.eta_max - opts.eta_min)*(1 + cos(pi*fraction));
            else
                eta = opts.eta_max;
            end
            distances = sum(block.^2, 2) + sum(C.^2, 2)' - 2*(block*C');
            [~, ids] = min(distances, [], 2);
            one_hot = zeros(batch_rows, k);
            one_hot((ids - 1)*batch_rows + (1:batch_rows)') = 1;
            batch_counts = sum(one_hot, 1)';
            batch_sums = one_hot'*block;
            counts = (1 - eta)*counts + eta*batch_counts;
            sum_vectors = (1 - eta)*sum_vectors + eta*batch_sums;
            C = sum_vectors./counts;
            if opts.revival_interval > 0 && mod(global_step, opts.revival_interval) == 0
                [C, counts, sum_vectors, revived] = emeans_revive(C, counts, ...
                    sum_vectors, block, ids, opts.revival_threshold, opts.split_scale);
                epoch_revivals = epoch_revivals + revived;
            end
        end
        elapsed = toc(epoch_timer);
        total_revivals = total_revivals + epoch_revivals;
        [ids, distance2] = assign_ivf(X, C, opts.eval_block_size);
        sse = sum(distance2);
        curve(epoch + 1,:) = [epoch, sse/n, sse, elapsed, ...
            curve(epoch,5) + elapsed, numel(unique(ids)), epoch_revivals];
        last = epoch;
        fprintf('EMEANS_EPOCH epoch=%d mean_sq_l2=%.12g seconds=%.6f cumulative=%.6f used=%d revivals=%d total_revivals=%d\n', ...
            epoch, sse/n, elapsed, curve(epoch + 1,5), curve(epoch + 1,6), ...
            epoch_revivals, total_revivals);
        if ~isempty(checkpoint_dir)
            checkpoint = sprintf('%s/epoch_%03d.mat', checkpoint_dir, epoch);
            schedule = opts.schedule;
            save(checkpoint, 'C', 'counts', 'sum_vectors', 'curve', 'orders', ...
                'total_revivals', 'last', 'settings', 'schedule', 'centers_init');
        end
    end

    result = struct();
    result.centers = C;
    result.counts = counts;
    result.sum_vectors = sum_vectors;
    result.curve = curve(1:last+1,:);
    result.orders = orders;
    result.total_revivals = total_revivals;
    result.config = opts;
end
