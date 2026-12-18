<script>
import { inject } from 'vue';
export default {
  setup() {
    return inject('lab');
  },
};
</script>
<template>
  <section class="scene cscene">
    <div class="query">
      <div class="spread">
        <b>查询图像</b>
        <div class="row tight">
          <button @click="change('q', (q + 9999) % 10000)" title="上一张" class="icon">
            <i v-html="ico('left')"></i></button
          ><button class="icon" title="下一张" @click="change('q', (q + 1) % 10000)">
            <i v-html="ico('right')"></i>
          </button>
        </div>
      </div>
      <button class="queryphoto" @click="open('samples')" title="选择查询图">
        <img :src="sample.pic" :alt="sample.cn" /><span><i v-html="ico('grid')"></i>换图</span>
      </button>
      <div class="spread caption">
        <strong>{{ sample.cn }}</strong
        ><small>test / {{ sample.id }}</small>
      </div>
    </div>
    <div class="mapbox">
      <div class="spread maphead">
        <b>中心分布 <small>PCA 投影</small></b>
        <div class="key"><span>待扫描</span><span>已扫描</span><span>当前桶</span></div>
      </div>
      <svg
        class="map cmap"
        viewBox="0 0 700 262"
        role="img"
        aria-label="聚类中心和查询向量投影，按 512 维距离依次点亮"
      >
        <defs>
          <pattern id="plus" patternUnits="userSpaceOnUse" width="35" height="35">
            <path d="M15 17.5h5M17.5 15v5" stroke="#dcd9ce" stroke-width=".9" />
          </pattern>
        </defs>
        <rect width="700" height="262" fill="url(#plus)" />
        <g
          class="pcloud"
          v-html="field.base"
          @click="$event.target.dataset.b !== undefined && showBucket(+$event.target.dataset.b)"
        ></g>
        <g v-for="(pt, i) in field.points.slice(0, limit)" :key="pt.id">
          <line
            v-if="i < step"
            :x1="field.x"
            :y1="field.y"
            :x2="pt.x"
            :y2="pt.y"
            pointer-events="none"
            stroke="#b7401b"
            :opacity="i === step - 1 ? 1 : 0.6"
            :stroke-width="i === step - 1 ? 2 : 1"
          />
          <circle
            :cx="pt.x"
            :cy="pt.y"
            :r="i === step - 1 ? 6 : 4.5"
            :fill="i < step ? '#bd4320' : '#fffaf1'"
            :stroke="i < step ? '#fffaf1' : '#bd4320'"
            stroke-width="1.7"
            @click="seek(i + 1)"
            class="click"
          >
            <title>第 {{ i + 1 }} 桶 · #{{ pad(pt.id) }} · 平方 L2 距离 {{ pt.d.toFixed(6) }}</title>
          </circle>
        </g>
        <g :transform="'translate(' + field.x + ' ' + field.y + ')'">
          <circle r="9" fill="#183e39" stroke="#faf7ee" stroke-width="3" />
          <circle r="2" fill="#fff" />
        </g>
        <g v-if="step" :key="step" pointer-events="none">
          <circle
            :cx="current.x"
            :cy="current.y"
            r="10"
            stroke="#cc4b19"
            fill="none"
            stroke-width="1.7"
            class="ping"
          />
          <path :d="callout.line" fill="none" stroke="#b53d19" stroke-width="1.6" />
          <g :transform="'translate(' + callout.x + ' ' + callout.y + ')'">
            <rect width="100" height="32" y="-16" rx="3" fill="#b23f1c" />
            <text x="50" y="6" text-anchor="middle" fill="#fff" font-size="17" font-weight="680">
              桶 #{{ pad(current.id) }}
            </text>
          </g>
        </g>
      </svg>
      <div class="spread mapfoot">
        <span><em></em>{{ current ? '平方 L2 距离 ' + current.d.toFixed(5) : '按 512 维距离选桶' }}</span
        ><button @click="showBucket()" class="link rust">
          查看桶内图像 <i v-html="ico('arrow')"></i>
        </button>
      </div>
    </div>
    <aside class="readings">
      <div>
        <label>已扫描桶数</label>
        <div class="number">
          {{ step }}<small> / {{ limit }}</small>
        </div>
      </div>
      <div>
        <label>累计候选 · {{ fmt(count / 500, 2) }}% 图库</label>
        <div class="number">{{ fmt(count) }}<small> 张</small></div>
      </div>
      <div>
        <label>本图命中 · Top 10</label>
        <div class="number rust">{{ hits }}<small> / 10</small></div>
        <div class="marks"><span v-for="k in 10" :class="{ lit: k <= hits }"></span></div>
      </div>
    </aside>
  </section>
  <section class="playbar cplay">
    <button class="primary" @click="play">
      <i v-html="ico(playing ? 'pause' : step === limit ? 'restart' : 'play')"></i
      >{{
        playing
          ? '暂停'
          : preview
            ? '播放扫描'
            : step === limit
              ? '重新扫描'
              : step === 0
                ? '开始扫描'
                : '继续扫描'
      }}
    </button>
    <div class="steps row tight">
      <button class="icon" title="后退一桶 (←)" :disabled="!step" @click="seek(step - 1)">
        <i v-html="ico('prev')"></i></button
      ><button class="icon" title="前进一桶 (→)" :disabled="step === limit" @click="seek(step + 1)">
        <i v-html="ico('next')"></i>
      </button>
    </div>
    <div class="track">
      <div class="ticks">
        <i
          v-for="(a, i) in queue"
          @click="seek(i + 1)"
          :title="'第 ' + (i + 1) + ' 桶 · #' + pad(a.id) + ' · ' + a.size + ' 张'"
          :class="{ done: i < step, now: i === step - 1 }"
          :style="{ height: (a.size / 170) * 21 + 5 + 'px' }"
        ></i>
      </div>
      <input
        type="range"
        :max="limit"
        min="0"
        :value="step"
        @input="seek(+$event.target.value)"
        aria-label="扫描进度"
      />
    </div>
    <button class="rate" title="切换播放速度" @click="cycle">{{ rate }}×</button>
    <div class="status" :key="step" aria-live="polite">
      <b>{{
        step ? '#' + pad(current.id) + '　+' + current.size + ' 张' : '按距离选出 ' + limit + ' 个桶'
      }}</b
      ><small>{{
        step ? (added ? '找回 ' + added + ' 张新近邻' : '没有新增命中') : '尚未访问桶内图像'
      }}</small>
    </div>
  </section>
  <div class="comparehead spread ccompare">
    <h2>近邻对照 <small>前 5 名</small></h2>
    <button v-if="step === limit" class="link cmean" @click="go(3)">
      全测试集 · {{ limit }} 桶 Recall@10　{{ fmt(measures[m].r * 100, 3) }}%
      <i v-html="ico('arrow')"></i>
    </button>
    <div class="row">
      <span class="matchlabel"><i v-html="ico('check')"></i>两组前 10 名共有</span
      ><button @click="open('top')" class="link">完整 Top 10 <i v-html="ico('arrow')"></i></button>
    </div>
  </div>
  <div class="ranks cranks">
    <div v-for="side in [0, 1]" class="rank">
      <div class="spread sub">
        <b>{{ side ? '暴力检索' : 'IVF 检索' }}</b
        ><span>{{ side ? '全库 50,000 张' : step ? '候选 ' + fmt(count) + ' 张' : '待扫描' }}</span>
      </div>
      <transition-group tag="div" class="strip" name="swap"
        ><button
          v-for="(id, i) in (side ? exact : rank).slice(0, 5)"
          :key="id"
          @click="details(id)"
          class="result"
        >
          <img :src="pic(id)" :alt="label(id) + ' #' + id" /><span
            v-if="side ? rank.includes(id) : exact.includes(id)"
            class="check"
            v-html="ico('check')"
          ></span
          ><span class="code">#{{ id }}</span>
        </button></transition-group
      >
      <p v-if="!step && !side" class="empty">开始扫描后显示近邻</p>
    </div>
  </div>
</template>
