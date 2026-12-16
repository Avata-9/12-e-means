function save_numeric_csv(path, header, values)
    % Write columns with explicit precision, independent of writematrix defaults.
    fid = fopen(path, 'w');
    assert(fid >= 0);
    if ~isempty(header)
        fprintf(fid, '%s\n', header);
    end
    for first = 1:1024:size(values,1)
        rows = first:min(first+1023,size(values,1));
        text = num2str(double(values(rows,:)), '%.12g,');
        for row = 1:size(text,1)
            line = strrep(text(row,:), ' ', '');
            fprintf(fid, '%s\n', line(1:end-1));
        end
    end
    status = fclose(fid);
    assert(status == 0);
end
