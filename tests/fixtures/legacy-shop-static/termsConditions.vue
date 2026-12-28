<template>
  <div class="com-static-box">
    <NavBarView v-if="!dialogComStore?.dialogPares?.dialogFlag" title="Terms & Conditions"></NavBarView>
    <!-- <div class="com-pages-about"> -->
      <div class="body-div">
        <div class="page-header">
          <h1>Terms of Service</h1>
          <p>MedWish.com -- Your One-Stop Platform for Medical Devices</p>
        </div>

        <div class="container">

          <div class="intro">
            Welcome to MedWish. By accessing or using medwish.com and purchasing products through our platform, you agree to be bound by these Terms of Service. If you do not agree with any part of these terms, please do not use our website or services.
          </div>

          <!-- 1 -->
          <section class="policy">
            <h2><span class="section-num">1</span>About MedWish</h2>
            <p>MedWish is a B2B cross-border platform supplying medical equipment, devices, consumables, and turnkey hospital department solutions to hospitals, clinics, and healthcare distributors worldwide. These terms apply to all visitors, registered users, and business customers of medwish.com.</p>
          </section>

          <!-- 2 -->
          <section class="policy">
            <h2><span class="section-num">2</span>Accounts &amp; Eligibility</h2>
            <ul>
              <li>MedWish serves <strong>business and institutional buyers</strong>. By registering, you confirm that you are authorized to act on behalf of your organization.</li>
              <li>You are responsible for keeping your account credentials confidential and for all activities under your account.</li>
              <li>We may suspend or terminate accounts that provide false information, misuse the platform, or violate these terms.</li>
            </ul>
          </section>

          <!-- 3 -->
          <section class="policy">
            <h2><span class="section-num">3</span>Products, Orders &amp; Quotations</h2>
            <ul>
              <li>Product descriptions, images, and specifications are provided in good faith; for configured or made-to-order equipment, the confirmed quotation and sales contract prevail.</li>
              <li>An order is binding only after MedWish confirms acceptance and payment terms in writing. We reserve the right to decline orders (e.g., restricted destinations, regulatory constraints, or pricing errors), in which case any payment received will be refunded.</li>
              <li>Availability, lead times, shipping, returns, and cancellation are governed by our <strong>Shipping &amp; Delivery Policy</strong> and <strong>Return &amp; Refund Policy</strong>, which form part of these terms.</li>
            </ul>
          </section>

          <!-- 4 -->
          <section class="policy">
            <h2><span class="section-num">4</span>Pricing &amp; Payment</h2>
            <ul>
              <li>Prices are quoted in the currency stated in your quotation or on the product page, and are subject to change until an order is confirmed.</li>
              <li>Payment methods and terms (e.g., bank transfer, letter of credit, or other agreed channels) are defined in your sales contract.</li>
              <li>Applicable customs duties and import taxes are allocated according to the agreed Incoterm (EXW / FOB / CIF / DDP).</li>
            </ul>
          </section>

          <!-- 5 -->
          <section class="policy">
            <h2><span class="section-num">5</span>Regulatory Compliance</h2>
            <div class="note-box">
              Medical device regulations vary by country. The buyer is responsible for ensuring that the products ordered comply with local import, registration, and usage requirements in the destination country. MedWish provides available compliance documentation (e.g., CE certificates) to support your registration process.
            </div>
          </section>

          <!-- 6 -->
          <section class="policy">
            <h2><span class="section-num">6</span>Acceptable Use</h2>
            <p>You agree not to:</p>
            <ul>
              <li>Use the website for any unlawful purpose or to violate export control and sanctions regulations</li>
              <li>Scrape, copy, or reproduce site content, pricing, or product data for competing commercial purposes without written consent</li>
              <li>Interfere with the website's security or attempt unauthorized access to other accounts</li>
              <li>Submit false, misleading, or fraudulent information or orders</li>
            </ul>
          </section>

          <!-- 7 -->
          <section class="policy">
            <h2><span class="section-num">7</span>Intellectual Property</h2>
            <p>All content on medwish.com — including text, images, logos, product data, and design — is the property of MedWish or its licensors and is protected by intellectual property laws. You may not use our trademarks or content without prior written permission.</p>
          </section>

          <!-- 8 -->
          <section class="policy">
            <h2><span class="section-num">8</span>Disclaimers &amp; Limitation of Liability</h2>
            <ul>
              <li>The website and its content are provided "as is" without warranties of any kind, except as expressly stated in your sales contract or required by law.</li>
              <li>Product information is for procurement reference only and does not constitute medical advice.</li>
              <li>To the maximum extent permitted by law, MedWish's aggregate liability arising from or related to these terms shall not exceed the amount paid by you for the products giving rise to the claim.</li>
              <li>MedWish is not liable for indirect, incidental, or consequential damages, including lost profits, except where such limitation is prohibited by law.</li>
            </ul>
          </section>

          <!-- 9 -->
          <section class="policy">
            <h2><span class="section-num">9</span>Governing Law &amp; Disputes</h2>
            <ul>
              <li>These terms are governed by the laws applicable to the contracting entity stated in your sales contract.</li>
              <li>We encourage resolving disputes through good-faith negotiation first; unresolved disputes shall be submitted to the forum or arbitration body agreed in the sales contract.</li>
            </ul>
          </section>

          <!-- 10 -->
          <section class="policy">
            <h2><span class="section-num">10</span>Changes to These Terms &amp; Contact</h2>
            <ul>
              <li>We may update these terms from time to time. The version published on this page prevails, and continued use of the website constitutes acceptance of the updated terms.</li>
            </ul>
            <div class="contact-box">
              <p><strong>Email:</strong> <a href="mailto:info@medwish.com">info@medwish.com</a></p>
              <p style="margin-top:6px;"><strong>Website:</strong> <a href="https://www.medwish.com/index" target="_blank">medwish.com</a></p>
            </div>
          </section>

        </div>

        <div class="page-footer">
          &copy; MedWish. All rights reserved. | This policy may be updated from time to time; the version displayed on this page prevails.
        </div>
      </div>
    <!-- </div> -->
  </div>
</template>

<script setup lang="ts">
import NavBarView from "@/views/common/wrap/navBar.vue";
import useDialogComStore from '@/store/modules/dialogCom';
const dialogComStore = useDialogComStore();
const route = useRoute();
const router = useRouter();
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
  // 弹窗模式下不操作 head，避免污染所在页面的 seo 标签
  if(dialogComStore?.dialogPares?.dialogFlag) return;
  seoObj.value = {
    pageTittle: '',
    metaName: 'Terms And Conditions',
    metaDescription: 'Read the Terms and Conditions of Medwish.com. Learn about the platform rules, membership agreements, user responsibilities, and legal policies for our B2B medical equipment marketplace.',
    keyWords: 'Terms And Conditions',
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
.body-div  {
  color: #333;
  background: #f7f9fb;
  line-height: 1.7;
  font-size: 16px;
}
.page-header {
  background: linear-gradient(135deg, #008016 0%, #005e10 100%);
  color: #fff;
  padding: 56px 24px 44px;
  text-align: center;
}
.page-header h1 { font-size: 32px; font-weight: 700; letter-spacing: 0.5px; }
.page-header p { margin-top: 10px; font-size: 15px; opacity: 0.9; }
.container { max-width: 860px; margin: 0 auto; padding: 0 24px; }
.intro {
  background: #e6f4e8;
  border-left: 4px solid #00a61e;
  border-radius: 0 8px 8px 0;
  padding: 20px 24px;
  margin: -28px auto 40px;
  font-size: 15px;
  color: #1f4e26;
}
section.policy {
  background: #ffffff;
  border: 1px solid #e5e7eb;
  border-radius: 10px;
  padding: 28px 32px;
  margin-bottom: 24px;
}
section.policy h2 {
  color: #008016;
  font-size: 20px;
  font-weight: 700;
  margin-bottom: 16px;
  padding-bottom: 12px;
  border-bottom: 2px solid #e6f4e8;
  display: flex;
  align-items: center;
  gap: 10px;
}
.section-num {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 30px;
  height: 30px;
  background: #00a61e;
  color: #fff;
  border-radius: 50%;
  font-size: 15px;
  font-weight: 700;
  flex-shrink: 0;
}
section.policy p, section.policy li { color: #666; }
section.policy ul { padding-left: 22px; margin: 8px 0; }
section.policy li { margin-bottom: 6px; }
strong { color: #333; }
.note-box {
  background: #fff8e6;
  border: 1px solid #f2d98c;
  border-radius: 8px;
  padding: 14px 18px;
  margin-top: 14px;
  font-size: 14.5px;
  color: #7a5b12;
}
.contact-box {
  background: #e6f4e8;
  border-radius: 8px;
  padding: 18px 22px;
  margin-top: 14px;
}
.contact-box a { color: #008016; font-weight: 600; text-decoration: none; }
.contact-box a:hover { text-decoration: underline; }
.page-footer {
  text-align: center;
  padding: 36px 24px 48px;
  color: #999;
  font-size: 13px;
}
@media (max-width: 600px) {
  .page-header h1 { font-size: 24px; }
  section.policy { padding: 22px 20px; }
  section.policy h2 { font-size: 18px; }
}
</style>
