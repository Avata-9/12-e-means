function opts = emeans_default_config()
    opts = struct();
    opts.batch_size = 2048;
    opts.max_epoch = 25;
    opts.eta_max = 0.5;
    opts.eta_min = 0.05;
    opts.schedule = 'cosine';
    opts.schedule_epochs = 25;
    opts.revival_interval = 5;
    opts.revival_threshold = 0.1;
    opts.split_scale = 0.05;
    opts.prior_count = 1;
    opts.seed = 42;
    opts.eval_block_size = 2048;
    opts.record_orders = false;
end
