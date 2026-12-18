<script>
import { inject } from 'vue';
export default {
  setup() {
    return inject('lab');
  },
};
</script>
<template>
  <div class="cview">
    <div class="spread clead">
      <div>
        <h1>多扫几个桶，能多找回多少？</h1>
        <p>10,000 张测试图 · 每张与暴力检索前 10 名按图库编号比对</p>
      </div>
      <div class="row">
        <label>扫描桶数</label>
        <div class="switch probes">
          <button v-for="n in probes" :class="{ active: limit === n }" @click="change('limit', n)">
            {{ n }}
          </button>
        </div>
      </div>
    </div>
    <div class="cstats">
      <article>
        <div class="spread abtools">
          <div class="abkey">
            <span v-for="(n, i) in names" :style="{ color: colors[i] }">{{
              i === 2 ? '无复活' : n
            }}</span>
          </div>
          <div class="switch">
            <button @click="metric = 0" :class="{ active: metric === 0 }">Recall@10</button
            ><button @click="metric = 1" :class="{ active: metric === 1 }">平均候选数</button>
          </div>
        </div>
        <svg
          class="cchart"
          viewBox="0 0 840 344"
          role="img"
          :aria-label="metric ? '平均候选数曲线' : '全量召回率曲线'"
        >
          <g v-for="t in rc.ys">
            <line x1="81" x2="769" :y1="t.y" :y2="t.y" stroke="#cdcabe" />
            <text x="65" :y="t.y + 6" text-anchor="end">{{ t.label }}</text>
          </g>
          <path :d="'M' + (81 + idx * 172) + ' 14v284'" stroke="#656f65" stroke-dasharray="4 4" />
          <g v-for="i in [2, 0, 1]" :stroke="colors[i]" :key="i">
            <polyline
              :points="rc.lines[i].map((p) => p.x + ',' + p.y).join(' ')"
              fill="none"
              stroke-linejoin="round"
              :stroke-width="3.5"
              :stroke-dasharray="i === 2 ? '10 6' : ''"
            />
            <g v-for="(p, j) in rc.lines[i]">
              <circle
                :cx="p.x"
                :cy="p.y"
                :r="(i === 1 ? 4 : 7) + (j === idx ? 2 : 0)"
                :fill="i === 1 ? colors[i] : '#faf7ef'"
                stroke-width="2.8"
              />
            </g>
          </g>
          <g v-for="(p, j) in rc.lines[0]" class="click" @click="change('limit', probes[j])">
            <text
              :x="p.x"
              y="328"
              text-anchor="middle"
              :style="{ fill: idx === j ? '#b83c16' : '#303a36', fontWeight: idx === j ? 750 : 500 }"
            >
              {{ probes[j] }} 桶
            </text>
            <rect :x="p.x - 63" y="0" width="126" height="339" fill="transparent">
              <title>{{ names.map((n, i) => n + ' ' + rc.lines[i][j].v).join(' · ') }}</title>
            </rect>
          </g>
        </svg>
        <div class="abnote">
          <b>同扫 {{ limit }} 个桶</b
          ><span
            >与 k-means 相比，有复活的 e-means 召回率{{ gain > 0 ? '高' : '低' }}
            {{ fmt(Math.abs(gain), 3) }} 个百分点，平均少看 {{ fmt(-rel, 2) }}% 的候选图。</span
          >
        </div>
      </article>
      <aside>
        <div class="spread">
          <h2>每次查询平均表现</h2>
          <button class="link" @click="open('matrix')">五档明细 <i v-html="ico('arrow')"></i></button>
        </div>
        <div class="clist">
          <div class="crow"><span>方法</span><span>召回率</span><span>候选图</span></div>
          <button
            v-for="(r, i) in measures"
            class="crow"
            :style="{ color: colors[i] }"
            @click="look(i)"
            title="在检索页查看这套索引"
          >
            <span>{{ names[i] }}</span
            ><b>{{ fmt(r.r * 100, 3) }}%</b><b>{{ fmt(r.avg, 1) }}</b>
          </button>
        </div>
        <div class="cread">
          <strong>+{{ fmt(extra, 1) }}%</strong>
          <h3>无复活组多扫了多少？</h3>
          <p>
            这一档中，无复活组召回率最高。它有 {{ PC.single[2] }} 个桶只有一张图，查询更常落到大桶，平均比
            k-means 多扫描 {{ fmt(measures[2].avg - measures[0].avg, 1) }} 张图。
          </p>
        </div>
      </aside>
    </div>
    <div class="abfine">
      <span
        >横轴为五个实测档位，连线只表示趋势。平均候选数按实际扫描桶的成员数求和，再对全部查询取平均。</span
      ><button
        @click="
          go(0);
          seek(limit);
        "
        class="link rust"
      >
        查看单图 #{{ q }} <i v-html="ico('arrow')"></i>
      </button>
    </div>
  </div>
</template>
