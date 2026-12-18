<script>
import { inject } from 'vue';
export default {
  setup() {
    return inject('lab');
  },
};
</script>
<template>
  <div class="folio" :class="{ revival: rev }">
    <div class="spreads">
      <article class="print" v-for="(a, i) in frame.pair" :key="i" :class="{ verm: i }">
        <div class="printName">
          <div>
            <h1 v-if="!rev">{{ methods[i] }}</h1>
            <h1 v-else>{{ i ? '复活 C6' : 'C6 不动' }}</h1>
            <p>
              {{
                rev
                  ? i
                    ? 'e-means 开启复活，第 5 批分裂。'
                    : 'e-means 关闭复活，C6 留在原地。'
                  : i
                    ? '每读 ' + sim.B + ' 个点，就更新一次。'
                    : '读完一整轮，才更新中心。'
              }}
            </p>
          </div>
          <div class="bigTick">
            <strong :key="rev ? a.used : a.changes">{{ rev ? a.used : a.changes }}</strong
            ><span>{{ rev ? '个非空簇' : '次更新' }}</span>
          </div>
        </div>
        <canvas
          class="cloud"
          :id="'c' + i"
          @click="selectCenter(i, $event)"
          :aria-label="methods[i] + ' 最近中心分区'"
        ></canvas>
        <div class="pressFoot">
          <div>
            <span>全量损失</span><strong>{{ round(a.loss, 5) }}</strong>
          </div>
          <svg v-if="!rev" viewBox="0 0 176 36" role="img" aria-label="本轮中心更新时间" class="beats">
            <title>每格代表一批。长条表示更新中心，深色表示已完成。</title>
            <g v-for="k in sim.batches">
              <rect
                :x="((k - 1) * 176) / sim.batches + 2"
                :y="i || k === sim.batches ? 4 : 15"
                :width="176 / sim.batches - 4"
                :height="i || k === sim.batches ? 28 : 6"
                rx="1.3"
                fill="currentColor"
                :opacity="k <= batchPos ? 1 : 0.17"
              />
            </g>
          </svg>
          <div v-else>
            <span>C6 成员</span><strong>{{ a.cnt[5] }}</strong>
          </div>
        </div>
      </article>
    </div>
    <div class="toolsline spread">
      <div class="row notation">
        <span><em class="sampleDot"></em>本批样本</span
        ><span v-if="paths"><em class="orig"></em>初始位置</span
        ><span><em class="plusSign">+</em>聚类中心</span>
      </div>
      <div class="row righttools">
        <span class="meta"
          >{{ rev ? '固定样例' : ['分离簇', '重叠簇', '长尾簇'][config.scene] }}　/　{{
            sim.K
          }}
          个中心　/　720 个点</span
        ><button class="link" @click="open('layers')"><i v-html="ico('layers4')"></i>图层</button
        ><button v-if="!rev" class="link" @click="open('settings')">
          <i v-html="ico('sliders')"></i>参数
        </button>
      </div>
    </div>
    <div class="transport">
      <div class="row tbtn">
        <button title="重新开始" @click="jump(0)" class="miniPlay"><i v-html="ico('restart')"></i></button
        ><button title="上一批" @click="jump(frame.t - 1)" :disabled="!frame.t">
          <i v-html="ico('prev')"></i></button
        ><button
          class="disk"
          :aria-label="running ? '暂停' : '播放'"
          @click="toggle"
          :title="running ? '暂停' : '播放'"
        >
          <i v-html="ico(running ? 'pause' : frame.t === sim.T ? 'restart' : 'play')"></i></button
        ><button title="下一批" @click="jump(frame.t + 1)" :disabled="frame.t === sim.T">
          <i v-html="ico('next')"></i>
        </button>
      </div>
      <div class="clock">
        <div>
          <b>{{ frame.t ? '第 ' + frame.t + ' 批' : '起点' }}</b
          ><span>共 {{ sim.T }} 批</span>
        </div>
        <div class="ruler">
          <div class="bars4">
            <i
              v-for="j in sim.T + 1"
              :class="{ major: (j - 1) % sim.batches === 0, past: j <= frame.t + 1 }"
            ></i>
          </div>
          <span :style="{ left: (frame.t / sim.T) * 100 + '%' }"></span
          ><input
            type="range"
            :value="frame.t"
            min="0"
            :max="sim.T"
            @input="jump(+$event.target.value)"
            aria-label="拖动批次"
          />
        </div>
        <div>
          <b>{{ round(frame.t / sim.batches, 2) }} 轮</b><span>共 6 轮</span>
        </div>
      </div>
      <button class="tempo" @click="cycle" title="切换播放速度">{{ rate }}×</button>
      <button class="cue" v-if="rev" @click="replayEvent">
        重放分裂 <i v-html="ico('restart')"></i>
      </button>
      <button
        class="cue"
        v-else
        @click="
          jump(
            frame.t === sim.T
              ? 0
              : Math.min(sim.T, (Math.floor(frame.t / sim.batches) + 1) * sim.batches),
          )
        "
      >
        {{ frame.t === sim.T ? '回到起点' : '到本轮末' }} <i v-html="ico('arrow')"></i>
      </button>
    </div>
    <div class="readout spread">
      <p>
        <strong>{{ sentence[0] }}</strong
        >{{ sentence[1] }}
      </p>
      <div v-if="rev" class="row">
        <button class="link" @click="jump(4)">分裂前</button
        ><button class="link" @click="jump(5)">第 5 批</button
        ><button class="link" @click="jump(10)">一轮后</button>
      </div>
      <button v-else @click="go(6)" class="link arrowlink">
        对比收敛曲线 <i v-html="ico('arrow')"></i>
      </button>
    </div>
  </div>
  <section class="study" v-if="!rev">
    <div class="spread">
      <div class="row">
        <h2>C{{ selected + 1 }} 是怎样移动的？</h2>
        <button class="tip" @click="open('notes')">EMA</button>
      </div>
      <div class="switch">
        <button v-for="n in sim.K" :class="{ active: selected === n - 1 }" @click="selected = n - 1">
          C{{ n }}
        </button>
      </div>
    </div>
    <template v-if="frame.t">
      <div class="weights">
        <div>
          <p>
            C{{ selected + 1 }} 在这一批分到了 <b>{{ det.n }}</b> 个点。
          </p>
          <p>
            新数据的权重是 <b>{{ round(frame.weight * 100, 1) }}%</b>，旧的计数和向量和保留
            <b>{{ round((1 - frame.weight) * 100, 1) }}%</b>。
          </p>
        </div>
        <div class="twocolor">
          <div class="spread"><span>历史</span><span>本批</span></div>
          <div><i :style="{ width: (1 - frame.weight) * 100 + '%' }"></i></div>
        </div>
      </div>
      <div class="calc">
        <div>
          <span>计数</span>
          <div class="eq">N′ = (1 − α) N + α n</div>
          <p>
            {{ round(1 - frame.weight, 3) }} × {{ round(det.N, 3) }} + {{ round(frame.weight, 3) }} ×
            {{ det.n }}
          </p>
          <b>{{ round(det.N1, 4) }}</b>
        </div>
        <div>
          <div class="row">
            <span>向量和</span>
            <div class="switch">
              <button v-for="a in [0, 1]" :class="{ active: dim === a }" @click="dim = a">
                {{ a ? 'y' : 'x' }}
              </button>
            </div>
          </div>
          <div class="eq">S′ = (1 − α) S + α s</div>
          <p>
            {{ round(1 - frame.weight, 3) }} × {{ round(det.S[dim], 3) }} + {{ round(frame.weight, 3) }} ×
            {{ round(det.s[dim], 3) }}
          </p>
          <b>{{ round(det.S1[dim], 4) }}</b>
        </div>
        <div>
          <span>新坐标</span>
          <div class="eq">c′ = S′ / N′</div>
          <p>{{ vec(det.S1) }} ÷ {{ round(det.N1, 3) }}</p>
          <b>{{ vec(det.u, 4) }}</b>
        </div>
      </div>
      <p class="fine">
        代入值只显示三位小数。{{
          frame.pair[1].ev.length ? '这一批还发生了死簇复活，画布上是分裂后的坐标。' : ''
        }}
      </p></template
    >
    <div v-else class="weights">初始计数取 1，向量和就是中心的初始坐标。按 → 读入第一批样本。</div>
    <div class="schedule">
      <div>
        <h3>{{ config.cos ? '余弦调度' : '固定步长' }}</h3>
        <p>
          α = {{ round(frame.weight, 3) }}　{{ config.cos ? '从 ' + config.alpha + ' 递减到 0.03' : '' }}
        </p>
      </div>
      <svg viewBox="0 0 570 68">
        <path d="M4 63H566" stroke="#c7c4b9" />
        <polyline :points="alphaPath" stroke="#bf411e" stroke-width="3" fill="none" />
        <circle
          :cx="4 + (562 * (Math.max(1, frame.t) - 1)) / (sim.T - 1)"
          :cy="63 - (57 * frame.weight) / config.alpha"
          r="5"
          fill="#ae421f"
        />
      </svg>
    </div>
  </section>
  <section v-else class="study">
    <h2>为什么是 C6？</h2>
    <div class="calc">
      <div>
        <span>第 5 批结束时</span>
        <p>它的计数低于平均值的十分之一。</p>
        <b>{{ round(event.old) }} &lt; {{ round(event.cutoff) }}</b>
      </div>
      <div>
        <span>最大簇 C{{ event.src + 1 }}</span>
        <p>把它的计数分成两半，两个中心各挪 0.025。</p>
        <b>{{ round(event.mass, 2) }} ÷ 2 = {{ round(event.mass / 2, 2) }}</b>
      </div>
      <div>
        <span>当前第 {{ frame.t }} 批</span>
        <p>用两套中心重新分配，C6 分到的样本数</p>
        <b>{{ frame.pair[0].cnt[5] }}　→　{{ frame.pair[1].cnt[5] }}</b>
      </div>
    </div>
    <p class="fine">
      两边使用相同的 720 个点，批大小为 72，α 固定为 0.36。右侧每 5
      批检查一次。虚线标记中心重新放置的位置。
    </p>
    <button
      class="link rust"
      @click="
        chooseMode(1);
        go(2);
      "
    >
      查看 CIFAR-100 复活实测 <i v-html="ico('arrow')"></i>
    </button>
  </section>
</template>
