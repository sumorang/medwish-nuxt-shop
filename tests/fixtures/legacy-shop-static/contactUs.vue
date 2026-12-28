<template>
  <div class="com-static-box">
    <NavBarView title="Contact Us"></NavBarView>
    <div class="com-pages-about">
      <div class="contact-us-cont">
        <div class="contact-title">
          <h3>Contact Us</h3>
          <p v-if="appStore.winW > proxy?.$winW">Any question ? Just write us a message!</p>
          <p v-else>Any question ?<br />Just write us a message!</p>
        </div>
        <div class="contact-main-content">
          <div class="contact-left">
            <div class="hous-box">
              <img src="@/assets/images/hours.png" />
            </div>
            <div class="contact-left-tite">
              <h3>Contact Information</h3>
              <p>Say something to start a live chat!</p>
            </div>
            <div class="contact-left-item-box">
              <div class="contact-left-item">
                <i class="icon-shop icon-shop-phone"></i>
                <a style="text-decoration: underline;" href="tel:+862013073336659" title="+86 13073336659">0086 13073336659</a>
                {{ appStore.winW > proxy?.$winW ? '&nbsp;/&nbsp;' : '' }}
                <a style="text-decoration: underline;" href="tel:008651256382825" title="0086-512-56382825">0086-512-56382825</a>
              </div>
              <div class="contact-left-item">
                <i class="icon-shop icon-shop-email"></i>
                <a href="mailto:info@medwish.com">info@medwish.com</a>
              </div>
              <div class="contact-left-item">
                <i class="icon-shop icon-shop-whatsapp"></i>
                <a
                  @click.stop="() => {
                    trackWhatsAppClick(); // 埋点 - WhatsApp点击
                  }"
                  rel="nofollow"
                  :href="proxy?.comLinkOutObj[0]?.dictValue"
                  target="_blank"
                >
                  +8613073336659
                </a>
              </div>
              <div class="contact-left-item">
                <i class="icon-shop icon-shop-skype"></i>
                <a rel="nofollow" href="skype:vivianqian1991?chat" target="_blank">vivianqian1991</a>
              </div>
              <div class="contact-left-item">
                <el-icon><Location /></el-icon>
                <a rel="nofollow" href="skype:vivianqian1991?chat" target="_blank">
                  Aoyang International Building,Yangshe Town,Zhangjiagang,Jiangsu Province
                </a>
              </div>
            </div>
            <div class="clearfix social-box">
              <div class="social-btn" @click="fnGoUrl(proxy?.comLinkOutObj[2]?.dictValue)">
                <i class="icon-shop icon-shop-bot-f"></i>
              </div>
              <div class="social-btn" @click="fnGoUrl(proxy?.comLinkOutObj[3]?.dictValue)">
                <i class="icon-shop icon-shop-bot-photo"></i>
              </div>
              <div class="social-btn" @click="fnGoUrl(proxy?.comLinkOutObj[4]?.dictValue)">
                <i class="icon-shop icon-shop-bot-x"></i>
              </div>
            </div>
          </div>
          <!-- 表单 -->
          <div class="message-form-cont">
            <MessageForm v-if="appStore.winW > proxy?.$winW" :key="refreshMessageFormPcIndex" @refreshMessageForm="refreshMessageForm"></MessageForm>
            <MessageFormWrap v-else :key="refreshMessageFormIndex" @refreshMessageForm="refreshMessageForm"></MessageFormWrap>
          </div>
        </div>
        <!-- <p
          :style="appStore.winW > proxy?.$winW ? 'width: 70%;' : 'width: 96%;'"
          style="margin: 0 auto;font-size: 12px;color: #999999;line-height: 20px;text-align: center;padding: 0;"
        >
          The website is jointly operated by Medwish (Aoyang International Building, Yangshe Town, Zhangjiagang, Jiangsu Province) and BLUE STAR
          TRADING LIMITED (RM C, 6/F, World Trust Tower, 50 Stanley Street, Central, HK).
        </p> -->
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import NavBarView from "@/views/common/wrap/navBar.vue";
import MessageForm from './components/messageForm.vue';
import MessageFormWrap from './components/messageFormWrap.vue';
import { trackWhatsAppClick } from "@/utils/track";
import useAppStore from '@/store/modules/app';
import useUserStore from '@/store/modules/user';
const appStore = useAppStore();
const userStore = useUserStore();
const route = useRoute();
const router = useRouter();

const instance = getCurrentInstance() as ComponentInternalInstance;
const proxy = instance.proxy as any;

const refreshMessageFormIndex = ref(0);
const refreshMessageFormPcIndex = ref(0);
const refreshMessageForm = () => {
  refreshMessageFormIndex.value++;
  refreshMessageFormPcIndex.value++;
}
// 跳转
const fnGoUrl = (url) => {
  if (url) window.open(url, '_blank')
}
// seo
const seoObj = ref({} as any);
let schemaScript: HTMLScriptElement | null = null;
let keywordsMeta: HTMLMetaElement | null = null;
let descriptionMeta: HTMLMetaElement | null = null;
// 手动在 <title> 后插入/更新 meta 标签（vue-meta 生成的标签只能追加到 head 末尾）
const fnUpsertMeta = (name: string, content: string) => {
  // 先清理 head 中已存在的同名 meta（含其他页面泄漏的），保证全局只有一份
  document.head.querySelectorAll(`meta[name="${name}"]`).forEach((item) => item.remove());
  const el = document.createElement('meta');
  el.name = name;
  el.setAttribute('data-seo-manual', '1');
  el.content = content || '';
  const titleEl = document.head.querySelector('title');
  document.head.insertBefore(el, titleEl ? titleEl.nextSibling : document.head.firstChild);
  return el;
};
const fnGetSeoData = async () => {
  seoObj.value = {
    pageTittle: '',
    metaName: 'Contact Us',
    metaDescription: 'Contact Medwish.com for professional B2B medical equipment sourcing, wholesale hospital furniture, global logistics, and customized hospital turnkey project solutions.',
    keyWords: 'Contact Us',
  };
  //
  if(seoObj.value?.pageTittle) document.title = seoObj.value?.pageTittle + ' | Medwish.com';
  else document.title = (route?.meta?.title as string) || 'Medwish.com';
  // keywords/description 手动插入到 <title> 后面，保证在 head 中位置靠前
  keywordsMeta?.remove();
  descriptionMeta?.remove();
  descriptionMeta = fnUpsertMeta('description', seoObj.value?.metaDescription);
  keywordsMeta = fnUpsertMeta('keywords', seoObj.value?.keyWords);
  // Schema
  const dynamicSchema: Record<string, any> = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "ContactPage",
        "url": window.location.href,
        "name": seoObj.value?.metaName || '',
        "keywords": seoObj.value?.keyWords || '',
        "description": seoObj.value?.metaDescription || '',
        "isPartOf": {
          "@type": "WebSite",
          "name": "Medwish.com",
          "url": "https://www.medwish.com"
        },
      },
      // 企业组织
      {
        "@type": "Organization",
        "name": "MedWish",
        "url": "https://www.medwish.com",
        "logo": "https://www.medwish.com/favicon.ico",
        "contactPoint": {
          "@type": "ContactPoint",
          "telephone": "+86-13073336659",
          "email": "info@medwish.com",
          "availableLanguage": ["English", "Chinese", "Spanish"],
          "contactType": "customer service"
        },
        "certification": ["CE","ISO 13485","FDA"],
        "description": 'MedWish is a leading global B2B supplier of medical devices, providing hospitals worldwide with one-stop solutions that include hospital furniture and medical equipment supply, logistics, payment, financing, hospital construction, and after-sales services. The company holds CE, ISO, and FDA certifications.',
        "address": {
          "@type": "PostalAddress",
          "streetAddress": "Aoyang International Building",
          "addressLocality": "Zhangjiagang",
          "addressRegion": "Jiangsu",
          "postalCode": "215600",
          "addressCountry": "CN"
        },
        "sameAs": [
          "https://www.facebook.com/medicalequipmentmarketplace",
          "https://www.youtube.com/@medwishchina"
        ],
        "industry": "Medical Device Supply",
        "foundingLocation": "Suzhou, China"
      }
    ],
  };

  // 手动触发插入Schema，放在 description meta 后面
  schemaScript?.remove();
  document.head.querySelectorAll('script[type="application/ld+json"][data-seo-manual]').forEach((item) => item.remove());
  schemaScript = document.createElement('script');
  schemaScript.type = 'application/ld+json';
  schemaScript.setAttribute('data-seo-manual', '1');
  schemaScript.textContent = JSON.stringify(dynamicSchema);
  document.head.insertBefore(schemaScript, descriptionMeta ? descriptionMeta.nextSibling : null);
}
//
onMounted(async () => {
  await fnGetSeoData();
});
onUnmounted(() => {
  keywordsMeta?.remove();
  descriptionMeta?.remove();
  schemaScript?.remove();
  keywordsMeta = null;
  descriptionMeta = null;
  schemaScript = null;
});
</script>

<style lang="scss" scoped>
.com-pages-about {
  overflow: visible;
  p {
    padding: 0;
  }
}
.contact-us-cont {
  width: 1200px;
  margin: 0 auto;
  max-width: 100%;
  overflow: visible;

}
.contact-title {
  font-weight: 500;
  font-size: 18px;
  color: #717171;
  line-height: 21px;
  text-align: center;
  box-sizing: border-box;
  padding: 10px 0 32px;
  h3 {
    font-weight: bold;
    font-size: 36px;
    color: #008016;
    line-height: 42px;
    text-transform: capitalize;
    margin-bottom: 16px;
  }
}
.contact-main-content {
  background: #FFFFFF;
  box-shadow: 0px 0 60px 30px rgba(0,0,0,0.03);
  border-radius: 10px;
  box-sizing: border-box;
  padding: 10px;
  overflow: hidden;
  .contact-left {
    float: left;
    width: 41%;
    height: auto;
    background: var(--theme-green);
    border-radius: 10px;
    box-sizing: border-box;
    padding: 40px 40px 36px;
  }
  .message-form-cont {
    float: right;
    width: calc(59% - 10px);
  }
}
.contact-left {
  min-height: 603px;
  position: relative;
  &::before {
    content: "";
    position: absolute;
    z-index: 1;
    bottom: 71px;
    right: 70px;
    width: 138px;
    height: 138px;
    background: rgba(255,249,249,0.13);
    border-radius: 50%;
  }
  &::after {
    content: "";
    position: absolute;
    z-index: 1;
    right: -89px;
    bottom: -89px;
    width: 269px;
    height: 269px;
    background: rgba(255,255,255,0.12);
    border-radius: 50%;
  }
  .hous-box {
    position: absolute;
    z-index: 3;
    right: 40px;
    bottom: 40px;
    width: 52px;
    height: 52px;
    img {
      height: 100%;
    }
  }
  .contact-left-tite {
    font-size: 18px;
    color: #C9C9C9;
    line-height: 21px;
    text-align: left;
    padding-bottom: 70px;
    h3 {
      font-weight: bold;
      font-size: 28px;
      color: #FFFFFF;
      line-height: 33px;
      text-transform: capitalize;
    }
  }
  .social-box {
    position: absolute;
    bottom: 6px;
    left: 40px;
    .social-btn {
      background-color: #fff;
      i {
        color: #000;
      }
    }
  }
}
.contact-left-item-box {
  .contact-left-item {
    cursor: pointer;
    margin-top: 38px;
    display: flex;
    font-size: 16px;
    color: #FFFFFF;
    line-height: 19px;
    text-align: left;
    i {
      font-size: 16px;
      margin-right: 20px;
    }
  }
}
.social-box {
  padding-bottom: 20px;
  .social-btn {
    cursor: pointer;
    float: left;
    width: 24px;
    height: 24px;
    background: #1890FF;
    overflow: hidden;
    margin-right: 10px;
    margin-bottom: 10px;
    border-radius: 50%;
    display: flex;
    justify-content: center;
    align-items: center;
    i {
      font-size: 18px;
      color: #fff;
    }
    &:last-child {
      margin-right: 0;
    }
  }
}

@media (max-width: 1000px) {
  .contact-left {
    .contact-left-tite {
      padding-bottom: 40px;
    }
  }
}

@media (max-width: 850px) {
  .contact-main-content {
    .contact-left {
      float: none;
      width: 100%;
      margin-bottom: 10px;
      min-height: 460px;
      .contact-left-tite {
        padding-bottom: 0;
      }
    }
    .message-form-cont {
      float: none;
      width: 100%;
    }
  }
}
@media (max-width: 850px) {
  .contact-title {
    padding: 15px 0 25px;
    h3 {
      display: none;
    }
  }
  .contact-main-content {
    padding: 0;
    .contact-left {
      padding: 0.26rem 0.1rem 0.42rem;
      text-align: center;
      &::before {
        width: 1.31rem;
        height: 1.31rem;
        right: 0.8rem;
        bottom: 0.72rem;
      }
      &::after {
        width: 3.23rem;
        height: 3.23rem;
        right: -1.27rem;
        bottom: -1.33rem;
      }
      .hous-box {
        position: relative;
        right: 0;
        bottom: 0;
        width: 0.62rem;
        height: 0.62rem;
        opacity: 0.5;
        margin: 0 auto 8px;
      }
      .contact-left-tite {
        font-size: 0.24rem;
        color: #C9C9C9;
        line-height: 1.2;
        text-align: center;
        h3 {
          font-size: 0.45rem;
          color: #FFFFFF;
          line-height: 1.2;
        }
      }
      .social-box {
        margin-top: 0.6rem;
        position: relative;
        left: 0;
        bottom: 0;
        padding: 0;
        text-align: center;
        font-size: 0;
        .social-btn {
          float: none;
          vertical-align: top;
          width: 0.61rem;
          height: 0.61rem;
          margin: 0.13rem 0.28rem 0;
          display: inline-flex;
          justify-content: center;
          align-items: center;
          i {
            font-size: 0.4rem;
          }
        }
      }
    }
    .message-form-cont {
      padding-bottom: 1.05rem;
      position: relative;
      &::after {
        content: "";
        position: absolute;
        bottom: 0;
        left: 1.6rem;
        width: 2.18rem;
        height: 1.05rem;
        background: url(../../../assets/images/fly.png) center no-repeat;
        background-size: cover;
      }
    }
  }
  .contact-left-item-box {
    .contact-left-item {
      flex-direction: column;
      justify-content: center;
      align-items: center;
      margin-top: 0.38rem;
      font-size: 0.28rem;
      color: #FFFFFF;
      line-height: 1.2;
      text-align: center;
      i {
        font-size: 0.56rem;
        margin: 0.07rem;
      }
    }
  }
}
</style>
