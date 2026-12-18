<script>
import { inject } from 'vue';
export default {
  setup() {
    return inject('lab');
  },
};
</script>
<template>
  <div class="chapter spread">
    <h1>谁先降到目标损失？</h1>
    <div class="switch">
      <button class="active">二维实验</button><button @click="go(2)">CIFAR-100 实测</button>
    </div>
  </div>
  <div class="spread benchname">
    <div>
      <h2>拖动目标线，看两边各读了多少个点。</h2>
      <p>{{ sim.K }} 个中心，每批 {{ sim.B }} 个点，一轮共 720 个点。</p>
    </div>
    <button class="link" @click="go(4)">返回聚类 <i v-html="ico('arrow')"></i></button>
  </div>
  <div class="analysis dual">
    <article>
      <div class="spread">
        <div class="row"><b class="green">● k-means</b><b class="rust">● e-means</b></div>
        <div class="switch">
          <button :class="{ active: !early }" @click="early = false">全程</button
          ><button :class="{ active: early }" @click="early = true">首轮</button>
        </div>
      </div>
      <svg
        viewBox="0 0 880 400"
        class="curve"
        style="touch-action: none"
        @pointerdown="
          $event.currentTarget.setPointerCapture($event.pointerId);
          pickLoss($event);
        "
        @pointermove="$event.buttons === 1 && pickLoss($event)"
      >
        <g v-for="a in dual.ys">
          <path :d="'M90 ' + a.y + 'H849'" stroke="#d1cebf" />
          <text x="79" :y="a.y + 6" text-anchor="end">{{ a.v }}</text>
        </g>
        <text v-for="a in dual.xs" :x="a.x" y="383" text-anchor="middle">{{ a.v }}</text>
        <g v-for="(l, i) in dual.lines">
          <path
            class="draw"
            pathLength="1"
            :d="l"
            :stroke="i ? '#b23e19' : '#20675d'"
            stroke-width="3.6"
            stroke-linejoin="round"
            fill="none"
          />
        </g>
        <path :d="'M90 ' + dual.y + 'H849'" stroke="#282922" stroke-width="1.6" stroke-dasharray="6 5" />
        <g v-for="(f, i) in reached">
          <template v-if="f && f.t <= dual.max">
            <line
              :x1="dual.x(f.t)"
              :x2="dual.x(f.t)"
              :y1="dual.pos(f.pair[i].loss)"
              y2="350"
              stroke="#88867d"
              stroke-dasharray="4 5"
            />
            <circle
              :cx="dual.x(f.t)"
              :cy="dual.pos(f.pair[i].loss)"
              r="7"
              :fill="i ? '#b23e19' : '#20675d'"
              stroke="#fff"
              stroke-width="2"
            />
          </template>
        </g>
      </svg>
      <div class="spread"><small>损失 · 平均平方距离</small><small>累计读入的样本数</small></div>
    </article>
    <aside class="record">
      <div class="spread">
        <b>目标损失</b><strong class="target">{{ round(goal, 5) }}</strong>
      </div>
      <input
        type="range"
        class="goal"
        aria-label="目标损失"
        min="0"
        max="1000"
        v-model.number="threshold"
      />
      <div class="cost" v-for="(f, i) in reached">
        <b :class="i ? 'rust' : 'green'">{{ methods[i] }}</b
        ><strong
          >{{ f ? fmt(f.t * sim.B) : '未达到' }}<small class="measure" v-if="f"> 个样本</small></strong
        >
        <p>
          {{
            f
              ? '第 ' + f.t + ' 批首次达标 · ' + round(f.t / sim.batches, 2) + ' 轮'
              : '六轮结束时仍未达标'
          }}
        </p>
      </div>
      <div class="ratio">{{ ratio }}</div>
      <p class="fine">
        每批结束后，用全部 720 个点算一次损失。横轴只统计训练时读入的样本，同一个点读两遍就计两次。
      </p>
    </aside>
  </div>
</template>
