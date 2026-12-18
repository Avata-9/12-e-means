const icons = {
  layers4: 'M3 7l9-5 9 5-9 5zM3 12l9 5 9-5M3 17l9 5 9-5',
  sliders: 'M3 7h4m4 0h10M3 17h10m4 0h4M7 4h4v6H7zM13 14h4v6h-4z',
  book: 'M3 4h6l3 2 3-2h6v15h-6l-3 2-3-2H3z M12 6v15',
  full: 'M9 4H4v5m11-5h5v5m0 6v5h-5M4 15v5h5',
  arrow: 'M3 12h17m-6-6 6 6-6 6',
  prev: 'M5 5v14M19 5 9 12l10 7Z',
  next: 'M19 5v14M5 5l10 7-10 7Z',
  left: 'M15 5l-7 7 7 7',
  right: 'M9 5l7 7-7 7',
  check: 'M4 12l5 5L20 6',
  play: 'M6 4v16l13-8Z',
  pause: 'M8 5v14M16 5v14',
  restart: 'M4 10a8.6 8.6 0 1 1 1 7 M3 4v7h7',
  grid: 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  close: 'M5 5l14 14M5 19L19 5',
};
const ico = (k) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${icons[k]}"/></svg>`;
const seq = (n) => Array.from({ length: n }, (_, i) => i),
  pad = (n) => String(n).padStart(3, '0'),
  fmt = (n, p = 0) => n.toLocaleString('en-US', { minimumFractionDigits: p, maximumFractionDigits: p });
const tabs = ['检索演示', '桶相册', '速度与收敛', '召回表现'],
  titles = ['以图找图', '桶内相册', '训练用了多久？', '找回的是同一批图吗？'],
  methods = ['k-means', 'e-means'],
  probes = [1, 5, 10, 20, 50];
const modalTitles = {
  layers: '图上画了什么？',
  settings: '调整实验',
  notes: '读图指南',
  samples: '选择测试图 · 10,000 张',
  matrix: '全测试集 · 五档评测',
  top: '完整近邻对照',
  pic: '图库原图',
  records: 'CIFAR-100 · 逐轮记录',
};
export { ico, seq, pad, fmt, tabs, titles, methods, probes, modalTitles };
