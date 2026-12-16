function save_emeans_tuning(path, tags, configs, values, selected_index)
    fid = fopen(path, 'w');
    assert(fid >= 0);
    fprintf(fid, 'tag,batch_size,schedule,eta_max,eta_min,revival_interval,epochs,loss,sse,train_seconds,nonempty_buckets,utilization,total_revivals,selected\n');
    for i = 1:numel(tags)
        cfg = configs{i};
        v = values(i,:);
        fprintf(fid, '%s,%d,%s,%.12g,%.12g,%d,%d,%.12g,%.12g,%.6f,%d,%.12g,%d,%d\n', ...
            tags{i}, cfg.batch_size, cfg.schedule, cfg.eta_max, cfg.eta_min, ...
            cfg.revival_interval, v(1), v(2), v(3), v(4), v(5), v(6), v(7), double(i == selected_index));
    end
    status = fclose(fid);
    assert(status == 0);
end
