<template>
  <div class="video-box swiper-box" v-if="bannerList && bannerList.length > 0">
    <swiper
      @swiper="setVideoSwiper"
      class="swiperVideo"
      ref="swiperVideo"
      :modules="swiperVideoModules"
      :slides-per-view="appStoreWinW > $winW ? 3 : 1"
      :space-between="0"
      :loop="false"
      :autoplay="{ delay: 3000, stopOnLastSlide: false, disableOnInteraction: false, pauseOnMouseEnter: false }"
      :navigation="{ nextEl: '.nav-stair-btn.right', prevEl: '.nav-stair-btn.left' }"
      :pagination="{ clickable: true }"
      :key="swiperVideoKey"
    >
      <swiper-slide v-for="(item, index) in bannerList" :key="index" @click="fnGoBack(item.activityUrl)">
        <div class="video-item">
          <div class="video-url">
            <video
              :ref="`swiperVideo${index}`"
              v-if="item?.value"
              :src="item?.value"
              controls
              @play="fnPlay(index)"
              @pause="fnPause(index)"
              @ended="fnEnded(index)"
            ></video>
          </div>
        </div>
      </swiper-slide>
    </swiper>
    <div class="nav-stair-btn left" v-if="bannerList && bannerList.length > 0">
      <el-icon><ArrowLeftBold /></el-icon>
    </div>
    <div class="nav-stair-btn right" v-if="bannerList && bannerList.length > 0">
      <el-icon><ArrowRightBold /></el-icon>
    </div>
  </div>
</template>

<script>
import { Autoplay, Navigation, Pagination, Scrollbar, A11y } from 'swiper';
import { Swiper, SwiperSlide } from 'swiper/vue';
import 'swiper/css';
import 'swiper/css/navigation';
import 'swiper/css/pagination';
import 'swiper/css/scrollbar';
// import 'swiper/css/Direction';

export default {
  components: {
    Swiper,
    SwiperSlide,
  },
  props: ["appStoreWinW", "bannerList"],
  data() {
    return {
      // bannerList: [],
      swiperVideoKey: 0,
      videoSwiper: null,
      swiperVideoAct: '', // 播放视频标识
    };
  },
  setup() {
    return {
      swiperVideoModules: [Autoplay, Navigation, Pagination, Scrollbar, A11y],
    };
  },
  watch: {
    bannerList: {
      handler(val) {
        this.swiperVideoKey++
      },
      deep: true
    },
    swiperVideoAct: {
      handler(val) {
        if(val || val === 0) {
          this.videoSwiper?.autoplay?.stop();
        } else {
          this.videoSwiper?.autoplay?.start();
        }
      },
      deep: true
    }
  },
  methods: {
    setVideoSwiper(swiper) {
      this.videoSwiper = swiper;
    },
    fnPlay(index) {
      if((this.swiperVideoAct || this.swiperVideoAct === 0) && this.swiperVideoAct === index) return;
      let swiperVideoActBef = this.swiperVideoAct;
      //
      this.swiperVideoAct = index;
      //
      if(swiperVideoActBef || swiperVideoActBef === 0) {
        this.$refs['swiperVideo' + swiperVideoActBef][0]?.pause();
      }
    },
    fnPause(index) {
      if((this.swiperVideoAct || this.swiperVideoAct === 0) && this.swiperVideoAct === index) {
        this.swiperVideoAct = '';
      }
    },
    fnEnded(index) {
      if((this.swiperVideoAct || this.swiperVideoAct === 0) && this.swiperVideoAct === index) {
        this.swiperVideoAct = '';
      }
    }
  }
};
</script>

<style lang="scss" scoped>
:deep.video-box {
  position: relative;
  .video-item {
    box-sizing: border-box;
    padding: 10px;
    font-size: 12px;
    .video-url {
      background-color: #000;
      height: 245px;
      overflow: hidden;
      img, video {
        width: 100%;
        height: 100%;
        object-fit: contain;
      }
    }
  }
  .swiper {
    padding-bottom: 40px;
    .swiper-pagination-bullet {
      width: 12px;
      height: 12px;
      background-color: #bdbdbd;
    }
  }
  .nav-stair-btn {
    cursor: pointer;
    display: inline-block;
    vertical-align: top;
    margin-top: 6px;
    width: 40px;
    height: 40px;
    border-radius: 50%;
    font-size: 20px;
    color: #000;
    background-color: #fff;
    display: flex;
    justify-content: center;
    align-items: center;
    position: absolute;
    z-index: 9;
    top: 50%;
    left: -20px;
    margin-top: -40px;
    &.right {
      left: auto;
      right: -20px;
    }
    // &.swiper-button-disabled {
    //   opacity: 0.5;
    // }
  }
}
@media (max-width: 1500px) {
  :deep.video-box {
    .video-item {
      font-size: calc(100vw / 15);
      .video-url {
        height: 2.45em;
      }
    }
  }
}
@media (max-width: $winW) {
  :deep.video-box {
    .video-item {
      font-size: 12px;
      .video-url {
        height: 3.85rem;
      }
    }
  }
}
</style>
