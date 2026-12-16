function [centers, counts, sum_vectors, revived] = emeans_revive( ...
    centers, counts, sum_vectors, block, ids, threshold, split_scale)
    revived = 0;
    dead = find(counts < mean(counts)*threshold);
    d = size(centers, 2);
    for i = 1:numel(dead)
        target = dead(i);
        [~, donor] = max(counts);
        old_center = centers(donor,:);
        members = find(ids == donor);
        if ~isempty(members)
            differences = block(members,:) - old_center;
            [~, farthest] = max(sum(differences.^2, 2));
            delta = split_scale*differences(farthest,:);
        else
            delta = zeros(1, d);
        end
        if norm(delta) == 0
            coordinate = mod(target + revived - 1, d) + 1;
            delta(coordinate) = 1e-3*max(norm(old_center), 1e-3);
        end
        new_count = counts(donor)/2;
        centers(donor,:) = old_center - delta;
        centers(target,:) = old_center + delta;
        counts(donor) = new_count;
        counts(target) = new_count;
        sum_vectors(donor,:) = new_count*centers(donor,:);
        sum_vectors(target,:) = new_count*centers(target,:);
        revived = revived + 1;
    end
end
