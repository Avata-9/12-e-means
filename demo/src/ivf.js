import { pad } from './presentation.js';

const PC = globalThis.IVF.search;
const AB = globalThis.IVF.training;
function pic(id) {
  return 'data:image/webp;base64,' + globalThis.IVF.photos[id];
}

const cn =
  '苹果 观赏鱼 婴儿 熊 河狸 床 蜜蜂 甲虫 自行车 瓶子 碗 男孩 桥 公交车 蝴蝶 骆驼 罐头 城堡 毛毛虫 牛 椅子 黑猩猩 时钟 云 蟑螂 沙发 螃蟹 鳄鱼 杯子 恐龙 海豚 大象 比目鱼 森林 狐狸 女孩 仓鼠 房屋 袋鼠 键盘 灯 割草机 豹 狮子 蜥蜴 龙虾 男子 枫树 摩托车 山峰 老鼠 蘑菇 橡树 橙子 兰花 水獭 棕榈树 梨 皮卡车 松树 平原 盘子 罂粟花 豪猪 负鼠 兔子 浣熊 鳐鱼 道路 火箭 玫瑰 海洋 海豹 鲨鱼 鼩鼱 臭鼬 摩天楼 蜗牛 蛇 蜘蛛 松鼠 有轨电车 向日葵 甜椒 桌子 坦克 电话 电视 老虎 拖拉机 火车 鳟鱼 郁金香 海龟 衣柜 鲸 柳树 狼 女子 蠕虫'.split(
    ' ',
  );
function label(id) {
  return cn[PC.labels[id]];
}
function decode(s, T = Uint16Array) {
  let b = atob(s),
    a = new Uint8Array(b.length);
  for (let j = 0; j < a.length; j++) a[j] = b.charCodeAt(j);
  return new T(a.buffer);
}
const truth = decode(PC.truth);
const pool = PC.methods.map((key, i) => {
  let ends = [0],
    ordered = decode(PC.order[i]),
    bucket = new Uint16Array(50000);
  PC.counts[i].forEach((count, k) => {
    let end = ends[k] + count;
    for (let j = ends[k]; j < end; j++) bucket[ordered[j]] = k;
    ends.push(end);
  });
  return {
    ends,
    bucket,
    ordered,
    scan: decode(PC.scans[i]),
    distance: decode(PC.dists[i], Float32Array),
    near: decode(PC.nearD[i], Float32Array),
    indices: decode(PC.offsets[i], Uint32Array),
    top: decode(PC.ranks[i]),
  };
});
function prefix(id, method, n) {
  if (n < 1) return [];
  let a = pool[method],
    k = 10 * a.indices[id * 50 + n - 1];
  return Array.from(a.top.subarray(k, k + 10)).filter((x) => x !== 65535);
}
function getTruth(id) {
  return Array.from(truth.subarray(id * 10, id * 10 + 10));
}
function projection(q, m) {
  const points = PC.xy[m],
    u = PC.xyQ[q],
    both = points.concat([u]);
  const xs = both.map((p) => p[0]),
    ys = both.map((p) => p[1]),
    x0 = Math.min(...xs),
    x1 = Math.max(...xs),
    y0 = Math.min(...ys),
    y1 = Math.max(...ys);
  const place = ([x, y]) => ({
    x: 14 + ((x - x0) * 672) / (x1 - x0),
    y: 248 - ((y - y0) * 234) / (y1 - y0),
  });
  const pts = points.map((p, id) => ({ ...place(p), id, size: PC.counts[m][id] }));
  const a = pool[m];
  const nearest = Array.from(a.scan.subarray(q * 50, q * 50 + 50), (id, j) => ({
    ...pts[id],
    d: a.near[q * 50 + j],
  }));
  const base = pts
    .map(
      (p) =>
        '<circle data-b="' +
        p.id +
        '" cx="' +
        p.x.toFixed(2) +
        '" cy="' +
        p.y.toFixed(2) +
        '" r="' +
        (1.55 + Math.sqrt(p.size) * 0.15).toFixed(2) +
        '"><title>桶 #' +
        pad(p.id) +
        ' · ' +
        p.size +
        ' 张</title></circle>',
    )
    .join('');
  return { ...place(u), base, points: nearest };
}

export { cn, pic, label, pool, prefix, getTruth, projection, PC, AB };
