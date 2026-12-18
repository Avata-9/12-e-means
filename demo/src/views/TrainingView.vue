<script>
import { inject } from 'vue';
export default {
  setup() {
    return inject('lab');
  },
};
</script>
<template>
  <section class="ab">
    <div class="abnav spread">
      <div class="abtabs">
        <button
          v-for="(t, i) in ['训练对照', '复活效果', '参数筛选']"
          :aria-pressed="mode === i"
          @click="chooseMode(i)"
        >
          {{ t }}
        </button>
      </div>
      <div class="switch">
        <button @click="go(6)">二维实验</button><button class="active">CIFAR-100 实测</button>
      </div>
    </div>
    <div :key="mode" class="abinner">
      <div class="abtitle">
        <template v-if="mode === 0">
          <h1>
            训练 25 轮，<span class="abtime"
              >从 <em class="green">{{ fmt(totals[0][4], 2) }}</em> 秒到
              <em class="rust">{{ fmt(totals[1][4], 2) }}</em> 秒</span
            >
          </h1>
          <p>
            同一批 50,000 张训练图，1,000 个相同的初始中心。e-means 的最终损失比 k-means 低
            {{ stats.gain }}%。
          </p>
        </template>
        <template v-else-if="mode === 1">
          <h1>
            <em class="rust">{{ stats.rev }}</em> 次复活，前五轮就占了 <em>{{ stats.first }}</em> 次
          </h1>
          <p>
            只改变复活开关。开启后，最终损失降低 {{ stats.drop }}%，这次记录的训练用时减少
            {{ stats.cost }}%。
          </p>
        </template>
        <template v-else>
          <h1>八组试验，为什么选 <em class="rust">η = 0.1</em> ？</h1>
          <p>每组只跑 5 轮，按全训练集损失从低到高排列。正式配置从启用复活的方案中选出。</p>
        </template>
      </div>
      <div class="abgrid">
        <article v-if="mode === 0" class="abplot">
          <div class="spread abtools">
            <div class="abkey">
              <span v-for="(n, i) in names" :style="{ color: colors[i] }">{{
                i === 2 ? '无复活' : n
              }}</span>
            </div>
            <div class="row tight">
              <div class="switch">
                <button :class="{ active: !time }" @click="time = false">轮次</button
                ><button :class="{ active: time }" @click="time = true">用时</button>
              </div>
              <div class="switch">
                <button :class="{ active: !zoom }" @click="changeZoom(false)">全程</button
                ><button :class="{ active: zoom }" @click="changeZoom(true)">放大</button>
              </div>
            </div>
          </div>
          <div class="spread abunits">
            <span>平均平方 L2 距离 ↓</span
            ><span
              >{{ time ? (zoom ? '累计训练秒数 · 对数轴' : '累计训练秒数') : '训练轮次'
              }}{{ zoom ? ' · 从第 1 轮起' : '' }}</span
            >
          </div>
          <svg
            class="abchart"
            viewBox="0 0 846 320"
            role="img"
            aria-label="三组训练损失，选择数据点查看该轮记录"
            @click="scrub"
            @pointermove="$event.buttons === 1 && scrub($event)"
          >
            <g v-for="t in chart.ys">
              <line x1="80" x2="804" :y1="t.y" :y2="t.y" stroke="#d4d1c6" />
              <text x="65" :y="t.y + 5" text-anchor="end">{{ t.label }}</text>
            </g>
            <g v-for="t in chart.xs">
              <text :x="t.x" y="310" text-anchor="middle">{{ t.label }}</text>
            </g>
            <line
              v-if="!time"
              :x1="chart.lines[0].sel.x"
              :x2="chart.lines[0].sel.x"
              y1="15"
              y2="282"
              stroke="#7a766e"
              stroke-dasharray="4 4"
            />
            <g v-for="l in chart.lines" :stroke="colors[l.i]">
              <polyline
                :points="l.line"
                fill="none"
                :stroke-dasharray="l.i === 2 ? '8 6' : null"
                stroke-linejoin="round"
                stroke-width="3.4"
              />
              <circle
                v-for="p in l.pts"
                :cx="p.x"
                :cy="p.y"
                :r="time && !zoom ? 1.6 : 3.1"
                :fill="colors[l.i]"
              >
                <title>{{ names[l.i] }} · 第 {{ p.e }} 轮 · {{ AB.runs[l.i][p.e][1].toFixed(8) }}</title>
              </circle>
              <circle :cx="l.sel.x" :cy="l.sel.y" r="6" fill="#faf7ef" stroke-width="3.5" />
            </g>
          </svg>
          <div class="abnote">
            <b>第 5 轮</b
            ><span
              >e-means 用 {{ fmt(AB.runs[1][5][4], 2) }} 秒将损失降到
              {{ AB.runs[1][5][1].toFixed(6) }}，首次低于 k-means 第 25 轮。</span
            ><button class="link rust" @click="pick(5)">定位 <i v-html="ico('arrow')"></i></button>
          </div>
        </article>
        <article v-else-if="mode === 1" class="abplot">
          <div class="spread abtools">
            <h2>每轮复活次数</h2>
            <div class="switch">
              <button :class="{ active: !lateRev }" @click="lateRev = false">全程</button
              ><button
                :class="{ active: lateRev }"
                @click="
                  lateRev = true;
                  pick(Math.max(epoch, 6));
                "
              >
                后 20 轮
              </button>
            </div>
          </div>
          <div class="spread abunits">
            <span>{{
              lateRev
                ? '第 6 至 25 轮共复活 ' + (stats.rev - stats.first) + ' 次。'
                : '每 5 批检查一次，计数低于平均值 1/10 的中心触发复活。'
            }}</span
            ><button class="link green" @click="go(5)">二维分裂过程 <i v-html="ico('arrow')"></i></button>
          </div>
          <div class="abcolumns">
            <button
              v-for="r in revRows"
              @click="pick(r[0])"
              :aria-pressed="epoch === r[0]"
              :title="'第 ' + r[0] + ' 轮 · ' + r[6] + ' 次'"
            >
              <b>{{ r[6] }}</b
              ><i
                :style="{
                  height: (r[6] / Math.max(...revRows.map((a) => a[6]))) * 76 + '%',
                  minHeight: r[6] ? '1px' : '0',
                }"
              ></i
              ><span>{{ r[0] }}</span>
            </button>
          </div>
          <div class="abnote">
            <b>100% 利用率</b
            ><span
              >每轮全量分配后，三组的 1,000 个桶都非空。仅看非空桶比例，无法判断复活是否改善了聚类。</span
            >
          </div>
        </article>
        <article v-else class="abplot">
          <div class="abtrial abthead">
            <span>每批样本</span><span>EMA 步长</span><span>复活间隔</span><span>第 5 轮损失 ↓</span
            ><span>复活次数</span><span>用时 / 秒</span>
          </div>
          <button
            v-for="(t, i) in AB.trials"
            class="abtrial"
            :aria-pressed="i === trialIdx"
            @click="trialIdx = i"
          >
            <span>{{ fmt(t.batch) }} <small v-if="t.selected">入选</small></span
            ><span>{{ t.schedule === 'cosine' ? '余弦' : '固定 ' + t.step }}</span
            ><span>{{ t.interval ? t.interval + ' 批' : '关闭' }}</span
            ><span>{{ t.rows[5][1].toFixed(6) }}</span
            ><span>{{ fmt(t.rows.reduce((s, x) => s + x[6], 0)) }}</span
            ><span>{{ fmt(t.rows[5][4], 2) }}</span>
          </button>
          <p class="abunits">
            余弦步长按 25 轮从 0.5 衰减至 0.05，此处只运行前 5 轮。调参与正式训练独立计时。
          </p>
        </article>
        <aside class="abside" v-if="mode !== 2">
          <div class="abstat">
            <strong>{{ mode === 0 ? stats.ratio + '×' : stats.drop + '%' }}</strong
            ><span>{{
              mode === 0 ? 'k-means 与 e-means 的\n25 轮训练用时之比' : '开启复活后\n最终损失降幅'
            }}</span>
          </div>
          <div class="spread abepoch">
            <h2>第 {{ epoch }} 轮</h2>
            <div class="row tight">
              <button
                class="icon"
                aria-label="上一轮"
                :disabled="epoch === 0"
                @click="pick(epoch - 1)"
                v-html="ico('left')"
              ></button
              ><button
                class="icon"
                aria-label="下一轮"
                :disabled="epoch === 25"
                @click="pick(epoch + 1)"
                v-html="ico('right')"
              ></button>
            </div>
          </div>
          <div class="abline"><span>方法</span><span>损失</span><span>累计秒数</span></div>
          <div v-for="(r, i) in allRows" class="abline" :style="{ color: colors[i] }">
            <span>{{ names[i] }}</span
            ><b>{{ r[1].toFixed(6) }}</b
            ><b>{{ fmt(r[4], 2) }}</b>
          </div>
          <div class="spread abfoot">
            <span>{{ mode === 1 ? '本轮复活 ' + allRows[1][6] + ' 次' : '非空桶均为 1,000 个' }}</span
            ><button class="link" @click="open('records')">逐轮记录 <i v-html="ico('arrow')"></i></button>
          </div>
        </aside>
        <aside class="abside" v-else>
          <div class="spread">
            <h2>第 {{ trialIdx + 1 }} 组 · {{ trial.selected ? '正式配置' : '对照配置' }}</h2>
            <span class="rust">{{ trial.interval ? '间隔 ' + trial.interval + ' 批' : '无复活' }}</span>
          </div>
          <p class="abunits">
            每批 {{ fmt(trial.batch) }} 个样本 ·
            {{ trial.schedule === 'constant' ? '固定步长 ' + trial.step : '余弦调度' }}
          </p>
          <div class="abline"><span>轮次</span><span>损失</span><span>本轮复活</span></div>
          <div class="abline" v-for="r in trial.rows">
            <span>{{ r[0] }}</span
            ><b>{{ r[1].toFixed(6) }}</b
            ><b>{{ fmt(r[6]) }}</b>
          </div>
          <div class="abfoot">
            固定步长 0.1 的方案在第 5 轮取得最低损失。正式实验用相同配置再跑 25 轮，并加做关闭复活的对照。
          </div>
        </aside>
      </div>
      <div class="abfine">
        <span v-if="mode === 0"
          >采用 PhaseC
          交接包的新计时。硬件条件未确认一致，倍数仅为记录之比，不含额外评估、写盘和建桶。</span
        ><span v-else-if="mode === 1"
          >每批 2,048 张，固定步长 0.1。供体中心沿本批最远成员的方向分裂，偏移量为差向量的 5%。</span
        ><span v-else>调参未使用测试集。表中选择只适用于本次测试的参数范围。</span>
        <button class="link" @click="chooseMode((mode + 1) % 3)">
          {{ ['复活效果', '参数筛选', '训练对照'][mode] }} <i v-html="ico('arrow')"></i>
        </button>
      </div>
    </div>
  </section>
</template>
