<template>
  <!-- 金融 -->
  <div class="financing-services">
    <NavBarView title="Financing Service"></NavBarView>
    <div class="financing-services-top">
      <h1 v-if="appStore.winW > proxy?.$winW">MEDICAL FINANCING SERVICE</h1>
      <h1 v-else>MEDICAL FINANCING<br />SERVICE</h1>
      <p v-if="appStore.winW > proxy?.$winW">
        Financial solutions to medical equipment, hospital construction projects,<br />and hospital gas supply projects.
      </p>
      <p v-else>Financial solutions to medical equipment, <br />hospital construction projects,<br />and hospital gas supply projects.</p>
      <div class="btn-cont">
        <div class="cursor btn-item" @click="router.push('/financing-services-form')">Apply Now</div>
        <div class="cursor btn-item plain" @click="scrollToSection('rates')">See Rates & terms</div>
      </div>
    </div>
    <div class="financing-services-introduce">
      <h2>INTRODUCTION TO FINANCING SERVICE</h2>
      <p>For all the purchasing orders on Medwish.com, we provide two types of financing services, order financing, and project financing.</p>
      <p>Their differences are explicated below. Provided that you are faced with cash flow issues and do not have enough available</p>
      <p>funds to purchase or for Hospital Construction, please view the following flowchart.</p>
      <div class="cursor btn-a" @click="router.push('/financing-services-form')">APPLY NOW</div>
    </div>
    <div class="financing-services-advantages">
      <div class="title-box">OUR ADVANTAGES</div>
      <div class="advantages-item-box">
        <div class="advantages-item">
          <h4>Solve cash flow problems</h4>
          <p>
            The operations of your hospitals, clinics will involve taking money in and expenses. Cash flow is key to the success of your business. Get
            the money for buying medical equipment, or start a new project now.
          </p>
        </div>
        <div class="advantages-item">
          <h4>No Pledge</h4>
          <p>
            When you have good credit, you deserve a low-interest, fixed-rate requirements. A pledged asset mortgage (PAM) is not needed. Audited
            financial statements, reports or Project feasibility reports are important evaluations.
          </p>
        </div>
        <div class="advantages-item">
          <h4>Fast Approval</h4>
          <p>
            Get quick access to funds with our easy and secure online application process. Our financing process is simple, so you can get approved
            fast for financing amount up to $ 1 million in as little as two weeks.
          </p>
        </div>
        <div class="advantages-item">
          <h4>Low Interest</h4>
          <p>
            Choose the financing service type you may need, and our interesting rate is among the lowest in the medical industry, from 7% to 13%,
            depending on the order or the project you may choose.
          </p>
        </div>
      </div>
    </div>
    <div class="financing-services-table" id="rates">
      <div class="title-box">FINANCING OPTIONS</div>
      <div class="ty-wysiwyg-content">
        <table class="table">
          <tbody>
            <tr class="tr1">
              <td></td>
              <td>Order Financing</td>
              <td>Project Financing</td>
            </tr>
            <tr class="tr2">
              <td>Financing Credit Limit</td>
              <td>$ 50,000-1,000,000</td>
              <td>$ 1,000,000-unlimited</td>
            </tr>
            <tr class="tr3">
              <td>Application Processing Time</td>
              <td>14-21 days</td>
              <td>60 days</td>
            </tr>
            <tr class="tr4">
              <td>Credit Period (after shipment)</td>
              <td>90-120 days</td>
              <td>181-730 days</td>
            </tr>
            <tr class="tr5">
              <td>Interest Rate (annual)</td>
              <td>7%-12%,depending on the Order</td>
              <td>9%-13%,depending on the project</td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import NavBarView from "@/views/common/wrap/navBar.vue";
import useAppStore from '@/store/modules/app';
import useUserStore from '@/store/modules/user';
const appStore = useAppStore();
const userStore = useUserStore();
const route = useRoute();
const router = useRouter();

const instance = getCurrentInstance() as ComponentInternalInstance;
const proxy = instance.proxy as any;

// 锚点
const scrollToSection = (sectionId: any) => {
  const section = document.getElementById(sectionId);
  if (section) {
    section.scrollIntoView({ behavior: 'smooth' });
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
    metaName: 'Financing Services',
    metaDescription: 'Explore flexible medical equipment financing options on Medwish.com. We provide customized B2B order financing and hospital turnkey project financing to ease cash flow for healthcare facilities worldwide.',
    keyWords: 'Financing Services',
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
        "@type": "WebPage",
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
.financing-services-top {
  padding: 40px 0;
  background: url(@/assets/images/static/banner_fn_background.jpg) center no-repeat;
  background-size: cover;
  font-size: 16px;
  line-height: 1.5;
  color: #fff;
  text-align: center;

  h1 {
    font-size: 24px;
    line-height: 1.2;
    font-weight: bold;
  }

  .btn-cont {
    display: flex;
    flex-direction: column;
    align-items: center;
    margin: 0 auto;
    padding-bottom: 10px;

    .btn-item {
      margin-top: 30px;
      width: 296px;
      height: 68px;
      box-sizing: border-box;
      padding: 20px;
      border: 2px solid #eb4427;
      background-color: #eb4427;
      font-size: 20px;
      line-height: 24px;
      color: #fff;
      border-radius: 8px;

      &.plain {
        background-color: transparent;
        border-color: #fff;
      }
    }
  }
}

.financing-services-introduce {
  box-sizing: border-box;
  padding: 40px 15px;
  background: url(@/assets/images/static/bg_homepage1.jpg) center no-repeat;
  background-size: cover;
  font-size: 16px;
  line-height: 1.4;
  color: #999;
  text-align: center;

  h2 {
    font-size: 24px;
    line-height: 1.1;
    color: #333;
    margin: 20px 0;
  }

  p {
    padding: 6px 0;
  }

  .btn-a {
    display: inline-block;
    vertical-align: top;
    margin-top: 20px;
    box-sizing: border-box;
    padding: 20px 50px;
    background-color: var(--theme-green);
    font-size: 16px;
    line-height: 1.375;
    color: #fff;
    border-radius: 8px;
  }
}

.financing-services-advantages {
  box-sizing: border-box;
  padding: 40px 15px 50px;
  background: #fff;

  .title-box {
    font-size: 24px;
    line-height: 27px;
    padding-bottom: 20px;
    text-align: center;
  }

  .advantages-item {
    min-height: 100px;
    box-sizing: border-box;
    padding-left: 100px;
    background-image: url(@/assets/images/static/icon_fn_1.png?1711960112);
    background-position: top left;
    background-repeat: no-repeat;
    background-size: 80px auto;
    font-size: 16px;
    line-height: 1.2;
    color: #999;
    text-align: left;

    &:nth-child(3) {
      background-image: url(@/assets/images/static/icon_fn_2.png?1711960112);
    }

    &:nth-child(4) {
      background-image: url(@/assets/images/static/icon_fn_3.png?1711960112);
    }

    &:nth-child(5) {
      background-image: url(@/assets/images/static/icon_fn_4.png?1711960112);
    }

    h4 {
      color: #333;
      margin: 10px 0;
    }

    p {
      padding: 6px 0;
    }
  }
}

.financing-services-table {
  background: url(@/assets/images/static/bg_homepage1.jpg) top center no-repeat;
  background-size: 100% auto;
  padding: 40px 15px 20px;

  .title-box {
    padding: 20px 0;
    font-size: 24px;
    line-height: 1.1;
    color: #333;
    text-align: center;
  }
}

.ty-wysiwyg-content {
  background-color: #fff;
  border: 1px solid var(--theme-green);
  border-radius: 8px;
  box-sizing: border-box;
  padding: 15px;

  table {
    display: block;
    overflow: auto;
    border-collapse: collapse;
    border-spacing: 0;

    .tr2,
    .tr3,
    .tr4 {
      border-bottom: 1px solid rgba(59, 135, 44, 0.4);
    }

    .tr2 td:nth-child(2),
    .tr3 td:nth-child(2),
    .tr4 td:nth-child(2) {
      border-left: 1px solid rgba(59, 135, 44, 0.4);
      border-right: 1px solid rgba(59, 135, 44, 0.4);
      color: #008916 !important;
    }

    .tr1 td:nth-child(2) {
      border-left: 1px solid rgba(59, 135, 44, 0.4);
      border-right: 1px solid rgba(59, 135, 44, 0.4);
    }

    .tr5 td:nth-child(2) {
      border-left: 1px solid rgba(59, 135, 44, 0.4);
      border-right: 1px solid rgba(59, 135, 44, 0.4);
      color: #008916 !important;
    }

    .tr2 td:nth-child(3),
    .tr3 td:nth-child(3),
    .tr4 td:nth-child(3),
    .tr5 td:nth-child(3) {
      color: #008916 !important;
    }

    td {
      padding: 5px;
      font-size: 14px;
    }
  }
}

@media (min-width: $winW) {
  .financing-services-top {
    .btn-cont {
      flex-direction: row;
      justify-content: center;
      .btn-item {
        margin-left: 20px;
        margin-right: 20px;
      }
    }
  }
  .advantages-item-box {
    width: 1440px;
    max-width: calc(100% - 40px);
    margin: 0 auto;
    .advantages-item {
      display: inline-block;
      vertical-align: top;
      width: calc(50% - 15px);
      margin-top: 20px;
      margin-bottom: 20px;
      &:nth-child(2n) {
        margin-left: 30px;
      }
    }
  }
  .ty-wysiwyg-content {
    width: 1440px;
    max-width: calc(100% - 40px);
    margin: 20px auto;
    table {
      width: 100%;
      display: table;
      td {
        box-sizing: border-box;
        padding: 15px 25px;
      }
    }
  }
}
</style>
