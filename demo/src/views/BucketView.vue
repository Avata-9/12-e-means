<script>
import { inject } from 'vue';
export default {
  setup() {
    return inject('lab');
  },
};
</script>
<template>
  <div class="cbar spread">
    <div class="row">
      <button class="link" @click="go(0)">← 返回检索</button><b>测试图 #{{ q }} · {{ sample.cn }}</b>
    </div>
    <div class="row">
      <div class="switch">
        <button
          :class="{ active: !browseAll }"
          @click="
            browseAll = false;
            reorder();
          "
        >
          查询相关</button
        ><button
          :class="{ active: browseAll }"
          @click="
            browseAll = true;
            reorder();
          "
        >
          全部 1,000 桶
        </button>
      </div>
      <button
        class="link"
        @click="
          bySize = !bySize;
          reorder();
        "
      >
        {{ bySize ? '按大小 ↓' : browseAll ? '按桶号 ↑' : '按距离 ↑' }}
      </button>
      <form @submit.prevent="locate">
        <input
          aria-label="桶号"
          type="number"
          min="0"
          max="999"
          required
          placeholder="桶号"
          v-model="bucketInput"
        /><button class="link">定位</button>
      </form>
    </div>
  </div>
  <div class="cbrowse">
    <article>
      <div class="spread">
        <h2>{{ browseAll ? '全部桶' : '最近的 ' + limit + ' 个桶' }}</h2>
        <div class="row tight">
          <button
            class="icon"
            :disabled="galleryPage === 0"
            @click="galleryPage--"
            aria-label="上一组桶"
            v-html="ico('left')"
          ></button
          ><small>{{ galleryPage + 1 }} / {{ Math.ceil(bucketChoices.length / 20) }}</small
          ><button
            class="icon"
            :disabled="(galleryPage + 1) * 20 >= bucketChoices.length"
            @click="galleryPage++"
            aria-label="下一组桶"
            v-html="ico('right')"
          ></button>
        </div>
      </div>
      <div class="cbgrid">
        <button
          v-for="id in bucketChoices.slice(galleryPage * 20, galleryPage * 20 + 20)"
          :aria-pressed="id === activeBucket"
          @click="selectBucket(id)"
        >
          <b>#{{ pad(id) }}</b
          ><i :style="{ width: (100 * PC.counts[m][id]) / 170 + '%' }"></i
          ><span>{{ PC.counts[m][id] }} 张</span>
        </button>
      </div>
      <p class="abunits">三种方法的桶号各自独立。切换方法后，按同一张查询图重新定位最近的桶。</p>
    </article>
    <article>
      <div class="spread">
        <h2>
          桶 #{{ pad(activeBucket) }} <small>{{ bucketItems.length }} 张 · 按距中心由近到远</small>
        </h2>
        <div class="row tight">
          <button
            class="icon"
            :disabled="!bucketPage"
            @click="bucketPage--"
            aria-label="上一页成员"
            v-html="ico('left')"
          ></button
          ><small>{{ bucketPage + 1 }} / {{ Math.ceil(bucketItems.length / 12) }}</small
          ><button
            class="icon"
            :disabled="(bucketPage + 1) * 12 >= bucketItems.length"
            @click="bucketPage++"
            aria-label="下一页成员"
            v-html="ico('right')"
          ></button>
        </div>
      </div>
      <div class="cmembers">
        <button
          v-for="id in bucketItems.slice(bucketPage * 12, bucketPage * 12 + 12)"
          @click="details(id)"
        >
          <img :src="pic(id)" :alt="label(id)" /><b>{{ label(id) }}</b
          ><small>#{{ id }}</small
          ><small>{{ pool[m].distance[id].toFixed(5) }}</small>
        </button>
      </div>
      <p class="abunits">数值为图片到桶中心的平方 L2 距离。点击图片可以查看它在本次查询中的排名。</p>
    </article>
  </div>
</template>
