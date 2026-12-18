<script>
import { ref, computed, onMounted, reactive, watch, nextTick, shallowRef, provide } from 'vue';
import { ico, seq, pad, fmt, tabs, titles, methods, probes, modalTitles } from './presentation.js';
import { M, cap, round, vec, plus, near, experiment, drawBoard } from './simulation.js';
import { cn, pic, label, pool, prefix, getTruth, projection, PC, AB } from './ivf.js';
import RecallView from './views/RecallView.vue';
import BucketView from './views/BucketView.vue';
import QueryView from './views/QueryView.vue';
import TrainingView from './views/TrainingView.vue';
import LossView from './views/LossView.vue';
import SimulationView from './views/SimulationView.vue';
export default {
  components: { RecallView, BucketView, QueryView, TrainingView, LossView, SimulationView },
  setup() {
    const page = ref(0),
      q = ref(2),
      m = ref(1),
      limit = ref(10),
      step = ref(10),
      preview = ref(true),
      playing = ref(false),
      rate = ref(1),
      focus = ref(0),
      dialog = ref(),
      modal = ref(''),
      chosen = ref([]),
      epoch = ref(25),
      time = ref(false),
      zoom = ref(true);
    const defaults = { K: 6, B: 72, alpha: 0.36, cos: true, scene: 0, seed: 42, revive: true };
    const config = reactive({ ...defaults }),
      selected = ref(0),
      dim = ref(0),
      zones = ref(true),
      paths = ref(true),
      rays = ref(false),
      running = ref(false),
      normalStep = ref(4),
      revStep = ref(5),
      rev = computed(() => page.value === 5),
      threshold = ref(102),
      early = ref(false);
    const baseData = computed(() => experiment(config)),
      splitData = experiment(defaults, true),
      sim = computed(() => (rev.value ? splitData : baseData.value));
    const labStep = computed({
      get: () => (rev.value ? revStep.value : normalStep.value),
      set: (v) => {
        (rev.value ? revStep : normalStep).value = v;
      },
    });
    const frame = computed(() => sim.value.frames[labStep.value]),
      event = computed(() => splitData.events[0]),
      det = computed(() => frame.value.pair[1].details[selected.value]);
    const alphaPath = computed(() =>
      sim.value.frames
        .slice(1)
        .map((f) => `${4 + (562 * (f.t - 1)) / (sim.value.T - 1)},${63 - (57 * f.weight) / config.alpha}`)
        .join(' '),
    );
    let delay,
      stopAt = Infinity,
      anim,
      drawn,
      previous = -1,
      prevSim;
    function stopLab() {
      clearTimeout(delay);
      running.value = false;
    }
    function jump(n) {
      stopLab();
      labStep.value = cap(n, 0, sim.value.T);
    }
    function resetLab() {
      jump(0);
      selected.value = 0;
      drawn = null;
      previous = -1;
      threshold.value = 102;
    }
    function restore() {
      Object.assign(config, defaults);
      resetLab();
    }
    function tickLab() {
      if (!running.value) return;
      labStep.value = Math.min(sim.value.T, labStep.value + 1);
      if (labStep.value >= Math.min(stopAt, sim.value.T)) return stopLab();
      delay = setTimeout(tickLab, (frame.value.pair[1].ev.length ? 1950 : 790) / rate.value);
    }
    function toggle() {
      if (running.value) return stopLab();
      if (labStep.value === sim.value.T) labStep.value = 0;
      running.value = true;
      stopAt = Infinity;
      delay = setTimeout(tickLab, 310);
    }
    function replayEvent() {
      jump(3);
      running.value = true;
      stopAt = 9;
      delay = setTimeout(tickLab, 500);
    }
    function renderLab(immediate = false) {
      cancelAnimationFrame(anim);
      if (![4, 5].includes(page.value)) return;
      let f = frame.value,
        d = sim.value,
        before = drawn,
        ts = performance.now();
      const enabled =
        !immediate &&
        !!before &&
        prevSim === d &&
        previous === f.t - 1 &&
        !matchMedia('(prefers-reduced-motion: reduce)').matches;
      let options = { paths: paths.value, zones: zones.value, rays: rays.value },
        ms = Math.min(520, 520 / rate.value);
      function paint(now) {
        let u = enabled ? cap((now - ts) / ms, 0, 1) : 1,
          v = 1 - (1 - u) ** 3;
        drawn = f.pair.map((a, i) =>
          a.c.map((p, j) =>
            u === 1 || a.ev.some((x) => x.j === j) ? p : plus(before[i][j], p, 1 - v, v),
          ),
        );
        for (let s = 0; s < 2; s++)
          drawBoard(
            document.getElementById('c' + s),
            d,
            f,
            s,
            options,
            drawn[s],
            rev.value,
            rev.value ? 5 : selected.value,
          );
        if (u < 1) anim = requestAnimationFrame(paint);
      }
      previous = f.t;
      prevSim = d;
      paint(ts);
    }
    function selectCenter(i, e) {
      if (rev.value) return;
      const r = e.target.getBoundingClientRect(),
        s = Math.min(r.width / 2, r.height);
      selected.value = near(
        [(e.clientX - r.left - r.width / 2) / s + 1, (e.clientY - r.top - r.height / 2) / s + 0.5],
        frame.value.pair[i].c,
      )[0];
    }
    watch([page, frame, selected, zones, paths, rays], () => renderLab(), { flush: 'post' });
    onMounted(() => {
      renderLab(true);
      window.addEventListener('resize', () => renderLab(true));
      document.fonts.ready.then(() => renderLab(true));
      document.addEventListener('keydown', (e) => {
        if (
          ![4, 5].includes(page.value) ||
          dialog.value.open ||
          e.ctrlKey ||
          e.altKey ||
          e.metaKey ||
          ['SELECT', 'INPUT'].includes(e.target.tagName)
        )
          return;
        if (e.code === 'Space') {
          e.preventDefault();
          toggle();
        }
        if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
          e.preventDefault();
          jump(labStep.value + (e.key === 'ArrowRight' ? 1 : -1));
        }
      });
      document.addEventListener('visibilitychange', () => {
        if (document.hidden) stopLab();
      });
    });
    const batchPos = computed(() => (frame.value.t ? ((frame.value.t - 1) % sim.value.batches) + 1 : 0));
    const sentence = computed(() => {
      const d = sim.value,
        f = frame.value,
        t = f.t,
        b = d.batches,
        n = d.B,
        left = (b - batchPos.value) * n;
      if (rev.value) {
        if (t < 5) return ['看左上角的 C6。', '它离点群太远，前五批都没有点分给它。'];
        if (t === 5)
          return [
            '第 5 批，C6 换了位置。',
            '把 C' + (event.value.src + 1) + ' 一分为二。再走一批，看看两个中心怎么分工。',
          ];
        return ['现在，C6 分到了 ' + f.pair[1].cnt[5] + ' 个点。', '关闭复活时，C6 仍然没有样本。'];
      }
      if (t === 0) return ['两边的起点完全重合。', '按右方向键，把同一批 ' + n + ' 个点交给两种算法。'];
      if (t === d.T)
        return ['六轮结束。', '两边各读了 4,320 个点。打开收敛曲线，可以看到差距在哪一批开始缩小。'];
      if (t === b) return ['整轮读完了。', 'k-means 刚完成第一次更新，e-means 已经更新了 ' + b + ' 次。'];
      if (t < b)
        return ['还差 ' + left + ' 个点。', '等这轮的 720 个点都分好，k-means 才会第一次移动中心。'];
      if (f.pair[1].ev.length)
        return ['刚刚发生了一次分裂。', '右侧有中心的计数过低，虚线连接它的新旧位置。'];
      const delta = (f.pair[1].loss / f.pair[0].loss - 1) * 100;
      if (Math.abs(delta) < 0.1) return ['两条曲线已经很近了。', '这批结束时，两侧损失相差不到 0.1%。'];
      return [
        '第 ' + Math.ceil(t / b) + ' 轮，已读 ' + batchPos.value * n + ' 个点。',
        '此刻 e-means 的全量损失比 k-means ' +
          (delta > 0 ? '高 ' : '低 ') +
          Math.abs(delta).toFixed(1) +
          '%。',
      ];
    });
    const line1 = computed(() => {
      let f = frame.value,
        a = f.pair[0],
        b = f.pair[1];
      if (rev.value)
        return f.t < 5
          ? 'C6 没有样本，EMA 计数逐批衰减。'
          : f.t === 5
            ? '第 5 批触发复活，C6 从空白区移到最大簇旁。'
            : '同一数据流中，比较两侧 C6 分到的样本。';
      if (!f.t) return '相同样本、相同初始中心，下一批开始分配。';
      return `同样处理 ${fmt(f.t * sim.value.B)} 个样本，k-means 更新 ${a.changes} 次，e-means 更新 ${b.changes} 次。`;
    });
    const line2 = computed(() => {
      if (rev.value) return '中心利用率按全量重新分配后的非空簇计算。下方可查看第 5 批的分裂记录。';
      let f = frame.value,
        [a, b] = f.pair,
        delta = (1 - b.loss / a.loss) * 100;
      return (
        (f.t
          ? `此时 e-means 的 Loss ${Math.abs(delta) < 0.005 ? '与基线相近' : (delta > 0 ? '低 ' : '高 ') + Math.abs(delta).toFixed(2) + '%'}。`
          : '') + '两侧均用 720 个样本评估。点击中心，向下查看 EMA 计算。'
      );
    });
    const limits = computed(() => {
      let all = sim.value.frames.flatMap((f) => f.pair.map((a) => a.loss)),
        lo = Math.min(...all) * 0.975,
        hi = Math.max(...all);
      return { lo, hi };
    });
    const goal = computed(
      () => limits.value.lo + ((limits.value.hi - limits.value.lo) * threshold.value) / 1000,
    );
    const reached = computed(() =>
      [0, 1].map((i) => sim.value.frames.find((f) => f.pair[i].loss <= goal.value)),
    );
    const ratio = computed(() => {
      let [a, b] = reached.value;
      if (!a || !b) return '两边都达标后再比较。';
      if (a.t === b.t) return '两边在同一批达标。';
      return `e-means ${a.t > b.t ? '少' : '多'}读了 ${fmt(Math.abs(a.t - b.t) * sim.value.B)} 个点。`;
    });
    const dual = computed(() => {
      let max = early.value ? sim.value.batches : sim.value.T,
        end = sim.value.frames.slice(0, max + 1),
        lo = limits.value.lo * 0.88,
        hi = limits.value.hi * 1.04;
      const x = (t) => 90 + (759 * t) / max,
        pos = (l) => 350 - (320 * (l - lo)) / (hi - lo);
      let lines = seq(2).map((i) =>
        end
          .map(
            (f, j) => (j === 0 ? 'M90 ' : i ? 'L' + x(j) + ' ' : 'H' + x(j) + 'V') + pos(f.pair[i].loss),
          )
          .join(' '),
      );
      return {
        x,
        pos,
        max,
        lines,
        y: pos(goal.value),
        xs: seq(early.value ? 6 : 7).map((i) => {
          let t = (max * i) / (early.value ? 5 : 6);
          return { x: x(t), v: fmt(t * sim.value.B) };
        }),
        ys: seq(5).map((i) => ({ y: 350 - i * 80, v: round(lo + ((hi - lo) * i) / 4, 3) })),
        lo,
        hi,
      };
    });
    function pickLoss(e) {
      const y = new DOMPoint(e.clientX, e.clientY).matrixTransform(
        e.currentTarget.getScreenCTM().inverse(),
      ).y;
      let a = dual.value.lo + ((350 - y) * (dual.value.hi - dual.value.lo)) / 320;
      threshold.value = cap(
        Math.round(((a - limits.value.lo) * 1000) / (limits.value.hi - limits.value.lo)),
        0,
        1000,
      );
    }

    const sample = computed(() => ({
      id: q.value,
      pic: pic(50000 + q.value),
      cn: label(50000 + q.value),
    }));
    const field = computed(() => projection(q.value, m.value)),
      queue = computed(() => field.value.points.slice(0, limit.value));
    const current = computed(() => queue.value[step.value - 1]),
      count = computed(() => queue.value.slice(0, step.value).reduce((a, b) => a + b.size, 0));
    const exact = computed(() => getTruth(q.value)),
      rank = computed(() => prefix(q.value, m.value, step.value));
    function totalHits(mi, n) {
      return prefix(q.value, mi, n).filter((id) => exact.value.includes(id)).length;
    }
    const hits = computed(() => totalHits(m.value, step.value)),
      added = computed(() => hits.value - totalHits(m.value, step.value - 1));
    const callout = computed(() => {
      let a = current.value;
      if (!a) return {};
      let dir = a.x > field.value.x ? 1 : -1,
        dx = a.x + dir * 42,
        y = a.y > 145 ? Math.max(a.y - 52, 25) : Math.min(237, a.y + 52),
        tx = cap(dir > 0 ? dx + 14 : dx - 114, 2, 598);
      return {
        x: tx,
        y,
        line: 'M' + a.x + ' ' + a.y + ' L' + dx + ' ' + y + ' H' + (dir > 0 ? tx : tx + 100),
      };
    });
    const activeBucket = ref(0),
      bucketInput = ref(''),
      bucketPage = ref(0),
      galleryPage = ref(0),
      bySize = ref(false),
      browseAll = ref(false);
    const bucketItems = computed(() => {
      const a = pool[m.value],
        k = activeBucket.value;
      return Array.from(a.ordered.subarray(a.ends[k], a.ends[k + 1]));
    });
    const bucketChoices = computed(() => {
      const ids = browseAll.value ? seq(1000) : queue.value.map((x) => x.id);
      if (bySize.value) ids.sort((a, b) => PC.counts[m.value][b] - PC.counts[m.value][a] || a - b);
      return ids;
    });
    function selectBucket(k, move = true) {
      activeBucket.value = k;
      bucketPage.value = 0;
      bucketInput.value = '';
      if (!bucketChoices.value.includes(k)) browseAll.value = true;
      if (move) galleryPage.value = Math.max(0, Math.floor(bucketChoices.value.indexOf(k) / 20));
    }
    function showBucket(k) {
      pause();
      browseAll.value = false;
      bySize.value = false;
      selectBucket(k ?? current.value?.id ?? queue.value[0].id);
      go(1);
    }
    function locate() {
      let v = String(bucketInput.value).trim();
      if (/^\d{1,3}$/.test(v)) selectBucket(+v);
    }
    function reorder() {
      selectBucket(bucketChoices.value[0]);
    }
    const filterText = ref(''),
      filterPage = ref(0);
    const queryIds = computed(() => {
      const str = filterText.value.toLowerCase().trim();
      if (/^\d+$/.test(str)) return +str < 10000 ? [+str] : [];
      return seq(10000).filter(
        (id) =>
          !str ||
          label(50000 + id).includes(str) ||
          PC.classes[PC.labels[50000 + id]].includes(str.replaceAll(' ', '_')),
      );
    });
    watch(filterText, () => (filterPage.value = 0));
    function chooseQuery(id) {
      change('q', id);
      close();
    }
    function change(key, val) {
      pause();
      preview.value = false;
      ({ q, m, limit })[key].value = val;
      step.value = limit.value;
      if (page.value === 1) {
        browseAll.value = false;
        selectBucket(queue.value[0].id);
      }
    }
    function details(id) {
      chosen.value = id;
      open('pic');
    }
    function go(i) {
      stopLab();
      pause();
      page.value = i;
      window.scrollTo(0, 0);
    }
    function open(t) {
      stopLab();
      pause();
      if (t === 'samples') {
        filterText.value = '';
        filterPage.value = 0;
      }
      modal.value = t;
      if (!dialog.value.open) dialog.value.showModal();
      dialog.value.scrollTop = 0;
    }
    function close() {
      dialog.value.close();
    }
    const metric = ref(0),
      idx = computed(() => probes.indexOf(limit.value));
    const measures = computed(() => PC.curves.map((s) => s[idx.value]));
    const rc = computed(() => {
      const work = metric.value === 1,
        ticks = work ? [0, 1000, 2000, 3000, 4000, 5000] : [40, 50, 60, 70, 80, 90, 100];
      const y = (d) => (work ? 291 - (d.avg * 265) / 5000 : 291 - ((100 * d.r - 40) * 265) / 60);
      const x = (j) => 81 + 172 * j;
      return {
        lines: PC.curves.map((a) =>
          a.map((d, j) => ({ x: x(j), y: y(d), v: work ? fmt(d.avg, 1) : fmt(d.r * 100, 3) + '%' })),
        ),
        ys: ticks.map((t) => ({
          label: work ? fmt(t) : t + '%',
          y: work ? 291 - (t * 265) / 5000 : 291 - ((t - 40) * 265) / 60,
        })),
      };
    });
    function look(i) {
      change('m', i);
      go(0);
    }
    const gain = computed(() => 100 * (measures.value[1].r - measures.value[0].r));
    const extra = computed(() => 100 * (measures.value[2].avg / measures.value[0].avg - 1));
    const rel = computed(() => 100 * (measures.value[1].avg / measures.value[0].avg - 1));

    let timer;
    function pause() {
      clearTimeout(timer);
      playing.value = false;
    }
    function seek(n) {
      preview.value = false;
      pause();
      step.value = Math.max(0, Math.min(limit.value, n));
    }
    function tick() {
      if (!playing.value) return;
      step.value++;
      if (step.value >= limit.value) pause();
      else timer = setTimeout(tick, (limit.value === 50 ? 390 : 880) / rate.value);
    }
    function play() {
      if (playing.value) return pause();
      if (preview.value || step.value === limit.value) step.value = 0;
      preview.value = false;
      playing.value = true;
      timer = setTimeout(tick, step.value ? 100 : 530);
    }
    function cycle() {
      let speeds = [0.5, 1, 2, 4];
      rate.value = speeds[(speeds.indexOf(rate.value) + 1) % 4];
    }
    function fullscreen() {
      if (document.fullscreenElement) document.exitFullscreen();
      else
        document.documentElement.requestFullscreen?.().catch(() => alert('请使用浏览器的 F11 全屏键。'));
    }
    const mode = ref(0),
      trialIdx = ref(0),
      detailMethod = ref(1);
    const names = ['k-means', 'e-means', 'e-means · 无复活'],
      colors = ['#006655', '#c54018', '#615780'];
    const totals = AB.runs.map((s) => s.at(-1));
    const deltaPct = (a, b) => fmt(100 * Math.abs(a / b - 1), 2);
    const stats = {
      ratio: fmt(totals[0][4] / totals[1][4], 2),
      gain: deltaPct(totals[1][1], totals[0][1]),
      rev: AB.runs[1].reduce((sum, r) => sum + r[6], 0),
      first: AB.runs[1].slice(0, 6).reduce((s, r) => s + r[6], 0),
      drop: deltaPct(totals[1][1], totals[2][1]),
      cost: deltaPct(totals[1][4], totals[2][4]),
    };
    const trial = computed(() => AB.trials[trialIdx.value]);
    const allRows = computed(() => AB.runs.map((s) => s[epoch.value]));
    const lateRev = ref(false);
    const revRows = computed(() => AB.runs[1].slice(lateRev.value ? 6 : 1));
    function chooseMode(i) {
      mode.value = i;
      if (i === 0 && zoom.value && epoch.value === 0) epoch.value = 1;
    }
    function changeZoom(v) {
      zoom.value = v;
      if (v && epoch.value === 0) epoch.value = 1;
    }
    function pick(n) {
      epoch.value = cap(n, 0, 25);
      if (epoch.value === 0) zoom.value = false;
      if (epoch.value < 6) lateRev.value = false;
    }
    const chart = computed(() => {
      const detail = zoom.value,
        seconds = time.value;
      const start = detail ? 1 : 0,
        lo = detail ? 0.112 : 0.11,
        hi = detail ? 0.122 : 0.19;
      const Y = (v) => 282 - (256 * (v - lo)) / (hi - lo);
      const X = (r) =>
        80 +
        724 *
          (seconds
            ? detail
              ? Math.log(r[4] / 2) / Math.log(3500 / 2)
              : r[4] / 3500
            : (r[0] - start) / (25 - start));
      const lines = AB.runs.map((s, i) => {
        let pts = s.slice(start).map((r) => ({ x: X(r), y: Y(r[1]), e: r[0] }));
        return {
          i,
          pts,
          line: pts.map((p) => p.x + ',' + p.y).join(' '),
          sel: pts.find((p) => p.e === epoch.value),
        };
      });
      const ticks = seconds
        ? detail
          ? [2, 5, 10, 25, 50, 100, 250, 500, 1000, 3500]
          : [0, 500, 1000, 1500, 2000, 2500, 3000, 3500]
        : [start, 5, 10, 15, 20, 25];
      return {
        lines,
        xs: ticks.map((t) => ({ x: X([t, 0, 0, 0, t]), label: fmt(t) })),
        ys: seq(detail ? 6 : 5).map((i) => {
          const v = lo + i * (detail ? 0.002 : 0.02);
          return { y: Y(v), label: v.toFixed(detail ? 3 : 2) };
        }),
      };
    });
    function scrub(e) {
      const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(
        e.currentTarget.getScreenCTM().inverse(),
      );
      let dist = Infinity,
        n = epoch.value;
      for (const line of chart.value.lines)
        for (const t of line.pts) {
          const d = (p.x - t.x) ** 2 + (time.value ? (p.y - t.y) ** 2 : 0);
          if (d < dist) {
            dist = d;
            n = t.e;
          }
        }
      pick(n);
    }

    onMounted(() => {
      document.addEventListener('keydown', (e) => {
        if (dialog.value.open || e.altKey || e.ctrlKey || e.metaKey || e.target.matches('input,select'))
          return;
        if (
          e.code === 'Space' &&
          page.value === 0 &&
          (!e.target.closest('button') ||
            playing.value ||
            e.target.matches('.primary') ||
            !e.target.matches(':focus-visible'))
        ) {
          e.preventDefault();
          play();
        }
        if (['ArrowRight', 'ArrowLeft'].includes(e.key)) {
          let delta = e.key === 'ArrowLeft' ? -1 : 1;
          if (page.value === 0) {
            e.preventDefault();
            seek(step.value + delta);
          }
          if (page.value === 3) {
            e.preventDefault();
            change('limit', probes[cap(idx.value + delta, 0, 4)]);
          }
          if (page.value === 2) {
            e.preventDefault();
            if (mode.value === 2) trialIdx.value = cap(trialIdx.value + delta, 0, 7);
            else pick(epoch.value + delta);
          }
        }
      });
      document.addEventListener('visibilitychange', () => {
        if (document.hidden) pause();
      });
    });
    const view = {
      PC,
      pool,
      pic,
      label,
      metric,
      idx,
      measures,
      rc,
      extra,
      rel,
      gain,
      look,
      activeBucket,
      bucketInput,
      bucketPage,
      galleryPage,
      bySize,
      browseAll,
      bucketItems,
      bucketChoices,
      selectBucket,
      locate,
      reorder,
      filterText,
      filterPage,
      queryIds,
      chooseQuery,
      batchPos,
      sentence,
      config,
      selected,
      dim,
      zones,
      paths,
      rays,
      running,
      rev,
      sim,
      frame,
      event,
      det,
      alphaPath,
      jump,
      resetLab,
      restore,
      toggle,
      replayEvent,
      selectCenter,
      line1,
      line2,
      goal,
      reached,
      dual,
      pickLoss,
      threshold,
      early,
      ratio,
      vec,
      round,
      ico,
      methods,
      probes,
      exact,
      tabs,
      titles,
      modalTitles,
      page,
      m,
      q,
      focus,
      sample,
      field,
      queue,
      current,
      callout,
      limit,
      step,
      count,
      hits,
      added,
      rank,
      preview,
      playing,
      rate,
      modal,
      chosen,
      dialog,
      epoch,
      zoom,
      time,
      AB,
      mode,
      chart,
      colors,
      names,
      trial,
      trialIdx,
      totals,
      stats,
      chooseMode,
      changeZoom,
      detailMethod,
      scrub,
      deltaPct,
      allRows,
      lateRev,
      revRows,
      fmt,
      pad,
      go,
      open,
      close,
      details,
      fullscreen,
      showBucket,
      change,
      play,
      seek,
      cycle,
      pick,
      totalHits,
    };
    provide('lab', view);
    return view;
  },
};
</script>

<template>
  <header class="mastpaper">
    <div class="wrap mast spread">
      <button class="groupCredit" @click="go(4)" title="回到聚类对照"><em>By</em> Group12</button>
      <nav>
        <button
          v-for="(p, i) in [4, 2, 5, 0, 3]"
          @click="go(p)"
          :class="{ on: page === p || (page === 6 && p === 2) || (page === 1 && p === 0) }"
        >
          <span>0{{ i + 1 }}</span
          >{{ ['聚类', '收敛', '复活', '检索', '召回'][i] }}
        </button>
      </nav>
      <div class="row end">
        <button class="link" @click="open('notes')">读图指南</button
        ><button class="icon" title="全屏" @click="fullscreen" v-html="ico('full')"></button>
      </div>
    </div>
  </header>

  <main class="wrap" :key="page">
    <SimulationView v-if="page === 4 || page === 5" />
    <LossView v-else-if="page === 6" />
    <TrainingView v-else-if="page === 2" />

    <template v-else>
      <div v-if="page !== 3" class="heading spread chead">
        <div class="titles">
          <h1>{{ page === 0 ? '以图找图' : '桶内相册' }}</h1>
          <span class="state real">CIFAR-100 · 实测回放</span>
        </div>
        <div class="row options">
          <div class="option row">
            <label>索引</label>
            <div class="switch">
              <button v-for="(a, i) in names" :class="{ active: m === i }" @click="change('m', i)">
                {{ a }}
              </button>
            </div>
          </div>
          <div class="option row">
            <label>扫描桶数</label>
            <div class="switch probes">
              <button v-for="n in probes" :class="{ active: limit === n }" @click="change('limit', n)">
                {{ n }}
              </button>
            </div>
          </div>
        </div>
      </div>
      <QueryView v-if="page === 0" />
      <BucketView v-if="page === 1" />

      <RecallView v-if="page === 3" />
    </template>
    <footer class="spread">
      <span>{{
        [
          '北太天元 · 5 档实测，中间步按原向量复算。PCA 仅供展示。',
          'PhaseC · 50,000 张图库原图 · 按距中心排序',
          '北太天元 · PhaseC 训练记录 · 2026-12-18',
          'PhaseC · 15 组检索评测 · 每组 10,000 次查询',
          '二维合成样本　·　两侧使用相同的起点和样本顺序。',
          '二维合成样本　·　固定空簇示例。',
          '二维合成样本　·　同一组初始中心。',
        ][page]
      }}</span
      ><button @click="open('notes')">数值方法　／　第 12 组</button>
    </footer>
  </main>
  <dialog ref="dialog" @click.self="close">
    <div class="spread dialogtop">
      <h2>{{ modalTitles[modal] }}</h2>
      <button class="icon" @click="close" aria-label="关闭"><i v-html="ico('close')"></i></button>
    </div>
    <div class="modalcontent">
      <template v-if="modal === 'layers'"
        ><div>
          <label class="layerline"
            ><input type="checkbox" v-model="zones" />最近中心分区<small
              >每个区域里的点都离同一个中心最近。</small
            ></label
          >
          <label class="layerline"
            ><input type="checkbox" v-model="paths" />中心轨迹<small
              >空心圆是起点，黑线连起历次更新。</small
            ></label
          >
          <label class="layerline"
            ><input type="checkbox" v-model="rays" />本批分配连线<small
              >连向这批样本分配时的中心。</small
            ></label
          >
          <p class="fine">
            斜线标出了选中中心的区域。{{
              rev ? '本页跟踪 C6。' : '点选任一区域，就能在两幅图里跟踪同一个编号。'
            }}
          </p>
          <div class="spread alphaFoot">
            <button
              class="link"
              @click="
                zones = true;
                paths = true;
                rays = false;
              "
            >
              恢复默认图层</button
            ><button class="primary" @click="close">完成</button>
          </div>
        </div></template
      >
      <template v-if="modal === 'settings'"
        ><div class="param">
          <label
            >样本分布<select v-model.number="config.scene" @change="resetLab">
              <option v-for="(d, i) in ['分离簇', '重叠簇', '长尾簇']" :value="i">{{ d }}</option>
            </select></label
          >
          <label
            >聚类中心 K<select v-model.number="config.K" @change="resetLab">
              <option v-for="n in [4, 6, 8]" :value="n">{{ n }}</option>
            </select></label
          >
          <label
            >批大小<select v-model.number="config.B" @change="resetLab">
              <option v-for="n in [36, 72, 144]" :value="n">{{ n }}</option>
            </select></label
          >
          <label
            >初始步长 α　{{ round(config.alpha, 2)
            }}<input
              type="range"
              min=".05"
              max=".95"
              step=".01"
              v-model.number="config.alpha"
              @input="resetLab"
          /></label>
          <label>余弦步长调度<input type="checkbox" v-model="config.cos" @change="resetLab" /></label>
          <label
            >每 5 批复活死簇<input type="checkbox" v-model="config.revive" @change="resetLab"
          /></label>
          <label
            >随机种子<select v-model.number="config.seed" @change="resetLab">
              <option v-for="n in [42, 17, 88, 2026]" :value="n">{{ n }}</option>
            </select></label
          >
        </div>
        <p class="fine alphaFoot">
          改动参数后，两边从同一组中心重新开始。开启余弦调度，步长会逐渐降到 0.03。
        </p>
        <div class="spread alphaFoot">
          <button class="link" @click="restore">恢复默认</button
          ><button
            class="primary"
            @click="
              close();
              jump(0);
              toggle();
            "
          >
            从头运行
          </button>
        </div></template
      >
      <template v-if="modal === 'notes'"
        ><section class="notes">
          <h2>先看聚类页的 C1。</h2>
          <p>
            按一下 →，两边读入同一批点。e-means 已经移动了中心，k-means
            还停在原地。按「到本轮末」，就能看到 k-means 第一次更新。
          </p>
          <h3>圆点、十字和斜线</h3>
          <p>
            每幅图有 720
            个点，颜色最鲜亮的是当前批次。黑底十字标出中心，斜线区里所有的点都离这个中心最近。点选别的区域，下面的算式就会跟着换。
          </p>
          <h3>损失和更新节拍</h3>
          <p>
            损失是 720
            个点到各自最近中心的平方距离的平均值。小条形从左到右代表一轮里的不同批次。长条表示这一批结束后更新中心，颜色加深表示这一批已完成。
          </p>
          <h3>为什么右边能先动？</h3>
          <p>
            k-means 等全部点分好，再把每个中心移到簇内样本的平均位置。e-means 每批重算一次计数 N 和向量和
            S 的指数移动平均（EMA），然后用 S / N 得到新中心。
          </p>
          <p>
            起始 N = 1，S 等于初始坐标。启用余弦调度时，共 T 批，第 t 批的权重为 αₜ = 0.03 + (α₁ − 0.03)
            [1 + cos(π(t − 1)/(T − 1))] / 2。二维坐标的 x 范围为 0 到 2，y 向下，从 0 到 1。
          </p>
          <h3>遇到空簇怎么办？</h3>
          <p>
            在二维示例中，k-means 保留原位置。e-means
            若开启复活，每五批查一次计数。某簇的计数不到平均值的十分之一，就把计数最大的簇一分为二。两个中心沿
            x 轴各移 0.025，计数平分，再用新坐标重算向量和。
          </p>
          <p>
            正式实验用固定步长 0.1，每批最多 2,048 张。分裂时取供体在本批最远成员与中心之差的
            5%，把两份中心沿这个方向反向移动。若无可用方向，则对一个坐标施加微扰。
          </p>
          <h3>键盘</h3>
          <p>空格播放或暂停，← 和 → 后退或前进一批。切换页面时，进度会保留。</p>
          <h3>数据来自哪里？</h3>
          <p>
            聚类、收敛和复活页的二维样本由浏览器生成。收敛页的 CIFAR-100 实测对比了 k-means、e-means
            和关闭复活的 e-means。三组均使用相同的 50,000 条训练向量和 1,000 个初始中心。训练计时采用 12
            月 18 日 PhaseC 复现包中的 CSV。GitHub 上 B 早期计时为 187.48 秒和 128.86 秒，复现包为 67.44
            秒和 119.93 秒，三组损失曲线不变。
          </p>
          <h3>怎样读检索和召回？</h3>
          <p>
            在检索页点击查询图即可按编号或类别换图。面板中的 1、5、10、20、50
            桶直接回放北太天元导出的排序，动画中间步按原始向量的平方 L2
            距离复算，同距优先编号较小的图片。少量完全相同的向量会出现并列，五档保留原始次序。播放速度和模型耗时无关。
          </p>
          <p>
            中心和查询图均投影到训练向量的前两个主成分，横纵轴分别缩放。选桶仍按原始 512
            维距离。点击灰点可查看相册，点击高亮点可定位扫描步骤。绿色对号表示训练行号同时进入两组前 10
            名。单图命中数除以 10 后，再对 10,000 张测试图取均值，就得到召回页的 Recall@10。
          </p>
        </section></template
      >

      <template v-if="modal === 'samples'">
        <div class="spread cselector">
          <input
            autofocus
            type="search"
            placeholder="输入编号 0–9999 或类别名"
            aria-label="按编号或类别查找"
            @keydown.esc.prevent="close()"
            @keydown.enter.prevent="queryIds.length === 1 && chooseQuery(queryIds[0])"
            v-model="filterText"
          />
          <button class="link" @click="chooseQuery(Math.floor(Math.random() * 10000))">
            随机抽一张 ↗
          </button>
          <div class="row tight">
            <button
              class="icon"
              :disabled="filterPage === 0"
              @click="filterPage--"
              aria-label="上一页测试图"
              v-html="ico('left')"
            ></button
            ><small
              >{{ queryIds.length ? filterPage + 1 : 0 }} / {{ Math.ceil(queryIds.length / 18) }}</small
            ><button
              class="icon"
              :disabled="(filterPage + 1) * 18 >= queryIds.length"
              @click="filterPage++"
              aria-label="下一页测试图"
              v-html="ico('right')"
            ></button>
          </div>
        </div>
        <div class="cshort">
          <span>试试看</span
          ><button
            v-for="(t, i) in ['首张样例', '逐步找回', '单图桶', '算法分歧']"
            @click="
              change('m', [0, 1, 2, 1][i]);
              change('limit', [1, 10, 1, 10][i]);
              chooseQuery([0, 2, 168, 4076][i]);
            "
          >
            {{ t }} #{{ [0, 2, 168, 4076][i] }}
          </button>
        </div>
        <p v-if="!queryIds.length" class="abunits">
          没有匹配的测试图。可以试试“海豹”、mountain 或 0–9999 的整数。
        </p>
        <div class="cphotos">
          <button
            v-for="id in queryIds.slice(filterPage * 18, filterPage * 18 + 18)"
            @click="chooseQuery(id)"
            :aria-pressed="id === q"
          >
            <img :src="pic(50000 + id)" :alt="label(50000 + id)" /><span
              >{{ label(50000 + id) }} <small>#{{ id }}</small></span
            >
          </button>
        </div>
      </template>
      <template v-if="modal === 'top'">
        <p class="ctopcap">
          {{ names[m] }} · 已扫描 {{ step }} 个桶 · {{ fmt(count) }} 张候选图 · 命中 {{ hits }} / 10
        </p>
        <div v-for="side in [0, 1]" class="top">
          <h3>
            {{ side ? '全量暴力检索' : 'IVF 检索' }}
            <small>{{ side ? '固定真值' : '按距离从小到大排列' }}</small>
          </h3>
          <div class="strip">
            <button class="result" v-for="id in side ? exact : rank" @click="details(id)">
              <img :src="pic(id)" :alt="label(id)" /><span
                v-if="side ? rank.includes(id) : exact.includes(id)"
                class="check"
                v-html="ico('check')"
              ></span
              ><span class="code">#{{ id }}</span>
            </button>
          </div>
          <p class="abunits" v-if="!side && rank.length < 10">
            {{ step ? '候选不足 10 张，按实际数量展示。' : '尚未扫描，请先播放或选择进度。' }}
          </p>
        </div>
      </template>
      <div v-if="modal === 'pic'" class="bigpic">
        <img :src="pic(chosen)" :alt="label(chosen)" />
        <h2>{{ label(chosen) }} · #{{ chosen }}</h2>
        <p>
          {{ names[m] }}　/　桶 #{{ pad(pool[m].bucket[chosen]) }}　/　距中心平方 L2 为
          {{ pool[m].distance[chosen].toFixed(6) }}
        </p>
        <p>
          当前 IVF
          {{
            rank.includes(chosen) ? '第 ' + (rank.indexOf(chosen) + 1) + ' 名' : '未进入前 10'
          }}　·　暴力检索
          {{ exact.includes(chosen) ? '第 ' + (exact.indexOf(chosen) + 1) + ' 名' : '未进入前 10' }}
        </p>
        <button
          @click="
            close();
            showBucket(pool[m].bucket[chosen]);
          "
          class="link rust"
        >
          查看所在桶 <i v-html="ico('arrow')"></i>
        </button>
      </div>
      <template v-if="modal === 'matrix'">
        <p class="ctopcap">
          每组 10,000 次查询。k-means 采用早前缓存的计时，两套 e-means
          来自后续运行。用时受预热和负载影响，仅供观察，不能直接比较算法快慢。
        </p>
        <div class="table">
          <table class="raw">
            <thead>
              <tr>
                <th>扫描桶数</th>
                <th>方法</th>
                <th>Recall@10</th>
                <th>平均候选</th>
                <th>候选 P95</th>
                <th>平均毫秒</th>
              </tr>
            </thead>
            <tbody>
              <template v-for="(n, j) in probes"
                ><tr
                  v-for="(series, i) in PC.curves"
                  :class="{ marked: n === limit }"
                  @click="
                    change('limit', n);
                    close();
                  "
                >
                  <td>{{ n }}</td>
                  <td :style="{ color: colors[i] }">{{ names[i] }}</td>
                  <td>{{ fmt(100 * series[j].r, 3) }}%</td>
                  <td>{{ fmt(series[j].avg, 2) }}</td>
                  <td>{{ fmt(series[j].p95, 2) }}</td>
                  <td>{{ fmt(series[j].ms, 3) }}</td>
                </tr></template
              >
            </tbody>
          </table>
        </div>
      </template>

      <template v-if="modal === 'records'">
        <div class="switch recSwitch">
          <button
            v-for="(name, i) in names"
            :class="{ active: detailMethod === i }"
            @click="detailMethod = i"
          >
            {{ name }}
          </button>
        </div>
        <p class="rcaption">选择轮次，在图中查看同一轮的三组结果。用时单位为秒。</p>
        <div class="table">
          <table class="raw">
            <thead>
              <tr>
                <th>轮次</th>
                <th>损失</th>
                <th>SSE</th>
                <th>本轮用时</th>
                <th>累计用时</th>
                <th>非空桶</th>
                <th>复活次数</th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="r in AB.runs[detailMethod]"
                :class="{ marked: epoch === r[0] }"
                @click="
                  pick(r[0]);
                  close();
                "
              >
                <td>
                  <button>{{ r[0] }}</button>
                </td>
                <td>{{ r[1].toFixed(12) }}</td>
                <td>{{ fmt(r[2], 5) }}</td>
                <td>{{ fmt(r[3], 3) }}</td>
                <td>{{ fmt(r[4], 3) }}</td>
                <td>{{ fmt(r[5]) }}</td>
                <td>{{ r[6] ?? '—' }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </template>
    </div>
  </dialog>
</template>
