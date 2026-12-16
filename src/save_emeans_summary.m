function save_emeans_summary(path, revived, no_revival)
    fid = fopen(path, 'w');
    assert(fid >= 0);
    fprintf(fid, 'method,epochs,train_seconds,loss,sse,nonempty_buckets,utilization,total_revivals,batch_size,eta_max,eta_min,revival_interval\n');
    results = {revived, no_revival};
    names = {'emeans', 'emeans_no_revival'};
    for i = 1:2
        result = results{i};
        curve = result.curve;
        cfg = result.config;
        k = size(result.centers, 1);
        fprintf(fid, '%s,%d,%.6f,%.12g,%.12g,%d,%.12g,%d,%d,%.12g,%.12g,%d\n', ...
            names{i}, curve(end,1), curve(end,5), curve(end,2), curve(end,3), ...
            curve(end,6), curve(end,6)/k, result.total_revivals, cfg.batch_size, ...
            cfg.eta_max, cfg.eta_min, cfg.revival_interval);
    end
    status = fclose(fid);
    assert(status == 0);
end
