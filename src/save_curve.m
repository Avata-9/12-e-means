function save_curve(curve)
    save_numeric_csv('outputs/kmeans_loss.csv', ...
        'epoch,loss,sse,seconds,cumulative_seconds,nonempty_buckets', curve);
end
