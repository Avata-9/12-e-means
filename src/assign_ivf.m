function [bucket, distance2] = assign_ivf(X, centers, block_size)
% Nearest centroid with bounded temporary memory and first-index tie breaking.
    n = size(X, 1);
    bucket = zeros(n, 1);
    distance2 = zeros(n, 1);
    center_t = double(centers)';
    center_sqnorm = sum(center_t.^2, 1);
    for first = 1:block_size:n
        rows = first:min(first+block_size-1, n);
        block = double(X(rows,:));
        d = sum(block.^2, 2) + center_sqnorm - 2*(block*center_t);
        [block_dist, block_ids] = min(d, [], 2);
        bucket(rows) = block_ids;
        distance2(rows) = max(0, block_dist);
    end
end
