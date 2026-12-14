function save_numeric_csv(path, header, values)
    % Write columns with explicit precision, independent of writematrix defaults.
    fid = fopen(path, 'w');
    assert(fid >= 0);
    if ~isempty(header)
        fprintf(fid, '%s\n', header);
    end
    fmt = [repmat('%.12g,', 1, size(values,2)-1), '%.12g\n'];
    for first = 1:1024:size(values,1)
        rows = first:min(first+1023,size(values,1));
        fprintf(fid, fmt, double(values(rows,:)'));
    end
    status = fclose(fid);
    assert(status == 0);
end
