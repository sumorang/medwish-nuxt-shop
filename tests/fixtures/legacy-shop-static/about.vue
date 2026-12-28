<template>
  <div class="com-static-box">
    <NavBarView title="About MedWish.com"></NavBarView>
    <div class="pages-about-content">
      <div class="top-image-cont">
        <img src="@/assets/images/static/about.jpg" alt="medical equipment supplier" title="medical equipment supplier" />
      </div>
      <div class="pages-about-cont">
        <div class="top-card-cont">
          <div class="top-card-box">
            <div class="icon">
              <i class="transition-3 icon-shop icon-shop-entangle"></i>
            </div>
            <h3>Our Vision</h3>
            <p>Be a health ambassador</p>
          </div>
          <div class="top-card-box">
            <div class="icon">
              <i class="transition-3 icon-shop icon-shop-medal"></i>
            </div>
            <h3>Our Mission</h3>
            <p>Make Medical Care Easier</p>
          </div>
        </div>
        <div class="center-cont">
          <h3 style="cursor: pointer;" @click="fnOenLink">About MedWish.com</h3>
          <h5>
            Jiangsu Medwish Network Technology Co., Ltd. is a subsidiary of Aegean Holdings Group, which independently operates MedWish.com, a global
            cross-border e-commerce platform for medical devices and equipment. It is a one-stop ecosystem platform for medical devices and equipment
            dedicated to supporting overseas hospital construction, and also a benchmark for China's medical device and equipment exports.
            <br />Based on nearly 20 years of industry experience, we have upgraded and restructured the traditional medical trade model to build a
            one-stop digital procurement and sales system for medical devices and equipment, connecting the entire online procurement chain for
            overseas hospitals and enabling integrated digital services for product selection, payment, logistics, installation and after-sales
            support, thus constructing a full-ecosystem service platform. Meanwhile, the platform integrates multiple capabilities such as
            cross-border finance, international logistics and a global after-sales service network. Guided by the accompanying service philosophy of
            "Where There is a Hospital, We Are Always There", we continuously upgrade the Work@MedWish.com ecosystem to provide long-term and stable
            full-cycle professional support for overseas hospitals. <br />Up to now, the platform has served150+ countries and regions and 4,500+
            overseas hospitals and medical institutions, and has carefully selected nearly 10,000 Chinese medical device and equipment
            manufacturers/brands to serve hospitals worldwide. As a local representative of medical device and equipment export platforms, we have
            been interviewed by CCTV, and maintain in-depth cooperation with health departments, international NGOs and the China-Africa Forum in many
            countries. Through reliable, professional and full-process platform services, we practice the mission of Make Medical Care Easier and
            strive to become a trusted long-term partner for global overseas hospital construction.
          </h5>
          <!-- <h5>
            Medwish.com provides one-stop solution for hospitals worldwide, including a full range of solutions for products, logistics, payments,
            financing, construction, and after-sales support.Become the world's most valuable medical industry platform and realize our dream of
            "making medical care easier"!
          </h5> -->
          <div style="text-align: center;">
            <div class="center-box">
              <div class="icon">
                <i class="transition-3 icon-shop icon-shop-earth"></i>
              </div>
              <h3>150+</h3>
              <p>Countries</p>
            </div>
            <div class="center-box">
              <div class="icon">
                <i class="transition-3 icon-shop icon-shop-cross"></i>
              </div>
              <h3>4500+</h3>
              <p>Hospitals</p>
            </div>
            <div class="center-box">
              <div class="icon">
                <i class="transition-3 icon-shop icon-shop-ubox"></i>
              </div>
              <h3>10k+</h3>
              <p>Manufacturer Brand</p>
            </div>
          </div>
        </div>
        <div class="bottom-cont">
          <h3>Our Values and Behaviors</h3>
          <div style="text-align: center;">
            <div class="com-column-box">
              <div class="bottom-box">
                <div class="top-box-cont">
                  <h3>Customer Focus, <br />People Oriented</h3>
                  <!-- <p>
                    Based on the position of the company, the team and the individual, clearly identify the corresponding internal and external
                    customers, and always stand together with the customers, "hand in hand, go forward", to be the health ambassador to make medical
                    care easier.
                  </p> -->
                  <p>
                    We identify and align with customers, partnering with clients to make medical care easier. Customer-centricity drives every
                    process to deliver exceptional experiences. Through open, inclusive engagement with clients, colleagues, and partners, we advance
                    shared goals with mutual respect.
                  </p>
                </div>
                <div class="bom-box-cont">
                  <img src="@/assets/images/static/aboutjpg1.png" alt="" />
                </div>
                <div class="bom-box-cont-fixed">
                  <img src="@/assets/images/static/aboutjpg1.png" alt="" />
                </div>
              </div>
              <div class="bottom-box">
                <div class="top-box-cont">
                  <h3>Being Honest <br />and Trust</h3>
                  <!-- <p>
                    We maintain openness internally and respect our peers externally, treating customers with integrity. Taking mutual benefit and
                    win-win cooperation to support the creation of a positive medical ecosystem.
                  </p> -->
                  <p>
                    Internally, we encourage open collaboration and shared ideas ,and maintain candid yet respectful dialogue. Foster
                    cross-departmental trust and goal-driven collaboration. Externally, We engage peers with respect, serve customers with integrity,
                    and champion win-win partnerships to build a positive medical ecosystem.
                  </p>
                </div>
                <div class="bom-box-cont">
                  <img src="@/assets/images/static/aboutjpg2.jpg" alt="" />
                </div>
                <div class="bom-box-cont-fixed">
                  <img src="@/assets/images/static/aboutjpg2.jpg" alt="" />
                </div>
              </div>
            </div>
            <div class="com-column-box">
              <div class="bottom-box">
                <div class="top-box-cont">
                  <h3>Being Innovative <br />and Agile</h3>
                  <!-- <p>
                    We are committed to technological innovation, organizational innovation, and business model exploration, continuously improving
                    our competitiveness to adapt to the rapidly changing market environment.
                  </p> -->
                  <p>
                    Drive innovation in technology, organization, and business models to sustain competitive excellence in dynamic markets. Embrace
                    uncertainty with optimism, transforming change into opportunity. Explore possibilities, learn continuously, and pursue optimal
                    solutions across broader horizons.
                  </p>
                </div>
                <div class="bom-box-cont">
                  <img src="@/assets/images/static/aboutjpg3.jpg" alt="" />
                </div>
                <div class="bom-box-cont-fixed">
                  <img src="@/assets/images/static/aboutjpg3.jpg" alt="" />
                </div>
              </div>
              <div class="bottom-box">
                <div class="top-box-cont">
                  <h3>
                    Mission committed<br />
                    & accountable
                  </h3>
                  <!-- <p>
                    We possess a sense of initiative and curiosity in our work, with positive and optimistic attitude, keep continuously improvement
                    to enhance overall organizational effectiveness.
                  </p> -->
                  <p>
                    Committed to delivering and taking responsibility: proactive, positive, aligns goals, works with the end in mind, iterates
                    continuously, treats 100% completion as duty—every issue gets a response and every task resolved. Pragmatic and accountable:
                    results-oriented, faces problems, breaks through obstacles, reliably completes work with quality and timeliness.
                  </p>
                </div>
                <div class="bom-box-cont">
                  <img src="@/assets/images/static/aboutjpg4.jpg" alt="" />
                </div>
                <div class="bom-box-cont-fixed">
                  <img src="@/assets/images/static/aboutjpg4.jpg" alt="" />
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
      <!-- <p
        :style="appStore.winW > proxy?.$winW ? 'width: 70%;' : 'width: 96%;'"
        style="margin: 0 auto;font-size: 12px;color: #999999;line-height: 20px;text-align: center;padding: 0;"
      >
        The website is jointly operated by Medwish (Aoyang International Building, Yangshe Town, Zhangjiagang, Jiangsu Province) and BLUE STAR TRADING
        LIMITED (RM C, 6/F, World Trust Tower, 50 Stanley Street, Central, HK).
      </p> -->
    </div>
  </div>
</template>

<script setup lang="ts">
import NavBarView from "@/views/common/wrap/navBar.vue";
import useAppStore from '@/store/modules/app';
const appStore = useAppStore();
const route = useRoute();
const router = useRouter();
//
const instance = getCurrentInstance() as ComponentInternalInstance;
const proxy = instance.proxy as any;
const { cmef_sample_book } = toRefs<any>(proxy?.useDict("cmef_sample_book"));
//
const fnOenLink = () => {
  if(cmef_sample_book.value && cmef_sample_book.value?.length > 0 && cmef_sample_book.value[0]?.label) {
    window.open(cmef_sample_book.value[0]?.label)
  }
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
    metaName: 'About Medwish.com',
    metaDescription: 'Learn about Medwish.com, a leading global B2B medical equipment marketplace. Discover our mission to simplify medical sourcing, integrate global logistics, and provide turnkey solutions for hospitals worldwide.',
    keyWords: 'About Medwish.com',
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
        "@type": "AboutPage",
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
:deep.pages-about-content {
  background: rgba(250, 250, 250, 0.5);
  padding-bottom: 80px;
  .top-image-cont {
    width: 100%;
    img {
      width: 100%;
      height: auto;
      display: block;
    }
  }
  .pages-about-cont {
    width: 1200px;
    margin: 0 auto;
  }
  .top-card-cont {
    text-align: center;
    margin-top: -95px;
    .top-card-box {
      display: inline-block;
      vertical-align: top;
      margin: 0 15px;
      margin-bottom: 20px;
      width: 391px;
      height: 190px;
      overflow: hidden;
      background: #FFFFFF;
      box-shadow: 0px 13px 19px 0px rgba(0,0,0,0.1);
      box-sizing: border-box;
      padding: 35px 40px;
      .icon {
        width: 100%;
        text-align: left;
        i {
          font-size: 48px;
          color: var(--theme-green);
        }
      }
      h3 {
        margin-top: 10px;
        font-weight: 900;
        font-size: 24px;
        color: #252B42;
        line-height: 1.34;
        text-align: left;
        text-transform: capitalize;
      }
      p {
        margin-top: 10px;
        font-weight: 500;
        font-size: 20px;
        color: #737373;
        line-height: 1.1;
        text-align: left;
        text-transform: capitalize;
      }
    }
  }
  .center-cont {
    padding: 80px 0;
    &>h3 {
      margin-bottom: 12px;
      font-weight: 900;
      font-size: 36px;
      color: #252B42;
      line-height: 1.58;
      text-align: center;
    }
    &>h5 {
      width: 83%;
      margin: 0 auto;
      margin-bottom: 37px;
      font-weight: 500;
      font-size: 14px;
      color: #737373;
      line-height: 1.72;
      text-align: center;
    }
    .center-box {
      display: inline-block;
      vertical-align: top;
      margin: 0 18px;
      margin-top: 20px;
      box-sizing: border-box;
      padding: 30px 10px;
      width: 331px;
      height: 209px;
      overflow: hidden;
      background: #FFFFFF;
      box-shadow: 0px 5px 10px rgba(0, 0, 0, 0.05);
      .icon {
        width: 100%;
        text-align: center;
        i {
          font-size: 48px;
          color: var(--theme-green);
        }
      }
      h3 {
        margin-top: 10px;
        font-weight: 900;
        font-size: 40px;
        color: #252B42;
        line-height: 1.43;
        text-align: center;
      }
      p {
        margin-top: 10px;
        font-weight: bold;
        font-size: 16px;
        color: #737373;
        line-height: 1.5;
        text-align: center;
      }
    }
  }
  .bottom-cont {
    padding: 28px 0 52px 0;
    &>h3 {
      margin-bottom: 4px;
      font-weight: 900;
      font-size: 36px;
      color: #252B42;
      line-height: 1.58;
      text-align: center;
    }
    .com-column-box {
      display: inline-block;
      vertical-align: top;
    }
    .bottom-box {
      display: inline-block;
      vertical-align: top;
      margin: 0 22.5px;
      margin-top: 20px;
      width: 232px;
      height: auto;
      overflow: hidden;
      background: #FFFFFF;
      box-shadow: 0px 5px 10px rgba(0, 0, 0, 0.05);
      .top-box-cont {
        width: 100%;
        height: 290px;
        overflow: hidden;
        box-sizing: border-box;
        padding: 30px 16px 0 16px;
        h3 {
          margin-bottom: 15px;
          font-weight: bold;
          font-size: 16px;
          color: #252B42;
          line-height: 1.5;
          text-align: left;
        }
        p {
          font-weight: 400;
          font-size: 12px;
          color: #737373;
          line-height: 1.3;
          text-align: left;
        }
      }
      .bom-box-cont,
      .bom-box-cont-fixed {
        background-color: #dbe2d0;
        width: 100%;
        height: 138px;
        overflow: hidden;
        img {
          width: 100%;
          height: auto;
          display: block;
        }
      }
      .bom-box-cont-fixed {
        display: none;
      }
    }
  }
}
@media (max-width: 1200px) {
  :deep.pages-about-content {
    padding-bottom: 50px;
    .pages-about-cont {
      width: 100%;
    }
  }
}
@media (max-width: 850px) {
  :deep.pages-about-content {
    .top-card-cont {
      margin-top: 60px;
      .top-card-box {
        width: calc(100% - 96px);
      }
    }
    .center-cont>h5 {
      width: 90%;
    }
  }
}
@media (max-width: 1120px) {
  :deep.pages-about-content {
    .bottom-cont {
      padding-left: 22.5px;
      padding-right: 22.5px;
    }
    .bottom-cont .com-column-box {
      display: flex;
    }
    .bottom-cont .bottom-box {
      flex: 1;
      width: 100%;
      position: relative;
      .top-box-cont {
        height: auto;
        padding-bottom: 38px;
      }
      .bom-box-cont,
      .bom-box-cont-fixed {
        width: 100%;
        height: auto;
      }
      .bom-box-cont {
        position: absolute;
        bottom: 0;
        left: 0;
        right: 0;
        width: 100%;
      }
      .bom-box-cont-fixed {
        display: block;
        opacity: 0;
      }
    }
  }
}
@media (max-width: $winW) {
  :deep.pages-about-content {
    .top-image-cont {
      display: none !important;
    }
    .center-cont .center-box {
      width: calc(100% - 64px);
      margin-left: 15px;
      margin-right: 15px;
    }
    .top-card-cont {
      margin-top: 0;
      padding-top: 2.8rem;
      padding-bottom: 0.3rem;
      background-image: url("@/assets/images/static/aboutWrap.png");
      background-position: top center;
      background-size: 100% auto;
      background-repeat: no-repeat;
      .top-card-box {
        padding: 26px 20px;
        height: auto;
      }
    }
    .top-card-cont .top-card-box h3 {
      font-size: 22px;
    }
    .top-card-cont .top-card-box p {
      font-size: 16px;
    }
    .center-cont {
      padding: 40px 0;
      h3 {
        font-size: 22px;
      }
      p {
        font-size: 14px;
      }
    }
    .center-cont > h5 {
      margin-bottom: 10px;
    }
    .bottom-cont {
      padding-top: 10px;
      padding-bottom: 40px;
      h3 {
        font-size: 22px;
      }
    }

  }
}
@media (max-width: 600px) {
  :deep.pages-about-content {
    .bottom-cont {
      padding-left: 0;
      padding-right: 0;
    }
    .bottom-cont .com-column-box {
      display: block;
    }
    .bottom-cont .bottom-box {
      width: calc(100% - 64px);
      margin-left: 15px;
      margin-right: 15px;
    }
  }
}
</style>
