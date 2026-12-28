<template>
  <div class="com-static-box">
    <NavBarView v-if="!dialogComStore?.dialogPares?.dialogFlag" title="Privacy Policy"></NavBarView>
    <!-- <div class="com-pages-about"> -->
      <div class="body-div">
        <div class="page-header">
          <h1>Privacy Policy</h1>
          <p>MedWish.com -- Your One-Stop Platform for Medical Devices</p>
        </div>

        <div class="container">

          <div class="intro">
            MedWish respects your privacy. This policy explains what information we collect through medwish.com, how we use it, who we share it with, and the choices you have. By using our website and services, you agree to the practices described here.
          </div>

          <!-- 1 -->
          <section class="policy">
            <h2><span class="section-num">1</span>Information We Collect</h2>
            <div class="table-wrap">
              <table>
                <tr>
                  <th>Category</th>
                  <th>Examples</th>
                </tr>
                <tr>
                  <td>Account &amp; business information</td>
                  <td>Company name, contact person, email, phone number, job role, country/region</td>
                </tr>
                <tr>
                  <td>Order &amp; transaction information</td>
                  <td>Products purchased, delivery address, payment details (processed via secure payment channels), communication records</td>
                </tr>
                <tr>
                  <td>Inquiry &amp; support information</td>
                  <td>Messages, quotations requests, and after-sales correspondence</td>
                </tr>
                <tr>
                  <td>Technical &amp; usage data</td>
                  <td>IP address, device and browser type, pages visited, cookies and similar technologies</td>
                </tr>
              </table>
            </div>
            <p style="margin-top:14px;">As a B2B platform, the information we collect is primarily business contact information, not personal consumer data.</p>
          </section>

          <!-- 2 -->
          <section class="policy">
            <h2><span class="section-num">2</span>How We Use Your Information</h2>
            <ul>
              <li>Process and deliver orders, provide quotations, and manage after-sales service</li>
              <li>Communicate with you about orders, inquiries, and account matters</li>
              <li>Send product updates and marketing communications <strong>(you can opt out at any time)</strong></li>
              <li>Improve our website, products, and customer experience</li>
              <li>Comply with legal, regulatory, tax, and export control obligations</li>
              <li>Prevent fraud and protect the security of our platform</li>
            </ul>
          </section>

          <!-- 3 -->
          <section class="policy">
            <h2><span class="section-num">3</span>Cookies &amp; Tracking</h2>
            <ul>
              <li>We use cookies to keep you signed in, remember preferences, and analyze website traffic.</li>
              <li>Analytics cookies help us understand which products and pages matter to our customers; you can control cookies through your browser settings, though some features may not work without them.</li>
            </ul>
          </section>

          <!-- 4 -->
          <section class="policy">
            <h2><span class="section-num">4</span>How We Share Information</h2>
            <p>We do <strong>not sell</strong> your information. We share it only with:</p>
            <ul>
              <li><strong>Logistics and freight partners</strong> — to deliver your orders</li>
              <li><strong>Payment processors and banks</strong> — to complete transactions</li>
              <li><strong>Service providers</strong> (e.g., hosting, email, analytics) — bound by confidentiality obligations</li>
              <li><strong>Authorities</strong> — where required by law, regulation, customs, or legal process</li>
            </ul>
          </section>

          <!-- 5 -->
          <section class="policy">
            <h2><span class="section-num">5</span>International Transfers</h2>
            <p>MedWish operates globally, and your information may be processed in China or other countries where we or our service providers operate. We take appropriate safeguards to protect your information consistent with this policy and applicable law.</p>
          </section>

          <!-- 6 -->
          <section class="policy">
            <h2><span class="section-num">6</span>Data Security &amp; Retention</h2>
            <ul>
              <li>We apply technical and organizational measures (access controls, encryption in transit, least-privilege access) to protect your information.</li>
              <li>We retain information only as long as needed for the purposes above, or as required by law (e.g., transaction records for tax and audit purposes). After that, it is securely deleted or anonymized.</li>
            </ul>
          </section>

          <!-- 7 -->
          <section class="policy">
            <h2><span class="section-num">7</span>Your Rights &amp; Choices</h2>
            <ul>
              <li><strong>Access / correct / delete</strong> your account and contact information by emailing us</li>
              <li><strong>Opt out of marketing</strong> at any time via the unsubscribe link or by contacting us</li>
              <li><strong>Object to or restrict</strong> certain processing where applicable law grants you that right</li>
            </ul>
            <div class="note-box">
              If you are located in the EU/EEA or another jurisdiction with specific data protection rights (e.g., GDPR), you may also lodge a complaint with your local data protection authority.
            </div>
          </section>

          <!-- 8 -->
          <section class="policy">
            <h2><span class="section-num">8</span>Children &amp; Third-Party Links</h2>
            <ul>
              <li>Our services are directed at businesses and are not intended for individuals under 18. We do not knowingly collect data from minors.</li>
              <li>Our website may link to third-party sites; their privacy practices are governed by their own policies, and we are not responsible for them.</li>
            </ul>
          </section>

          <!-- 9 -->
          <section class="policy">
            <h2><span class="section-num">9</span>Changes &amp; Contact</h2>
            <ul>
              <li>We may update this policy from time to time; the version published on this page prevails. Material changes will be communicated via the website or email.</li>
            </ul>
            <div class="contact-box">
              <p><strong>Email:</strong> <a href="mailto:info@medwish.com">info@medwish.com</a></p>
              <p style="margin-top:6px;"><strong>Website:</strong> <a href="https://www.medwish.com/index" target="_blank">medwish.com</a></p>
              <p style="margin-top:6px; color:#666;">For privacy requests (access, correction, deletion), please include "Privacy Request" in the subject line.</p>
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
    metaName: 'Privacy Policy',
    metaDescription: 'Read the Privacy Policy of Medwish.com to learn how we collect, protect, and process your personal data and transaction information in accordance with global standards.',
    keyWords: 'Privacy Policy',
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
.body-div {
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
.table-wrap { overflow-x: auto; margin-top: 12px; }
table {
  width: 100%;
  border-collapse: collapse;
  font-size: 14.5px;
}
th {
  background: #008016;
  color: #fff;
  text-align: left;
  padding: 12px 14px;
  font-weight: 600;
}
th:first-child { border-radius: 8px 0 0 0; }
th:last-child { border-radius: 0 8px 0 0; }
td { padding: 12px 14px; border-bottom: 1px solid #e5e7eb; color: #666; }
tr:nth-child(even) td { background: #fafcf9; }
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
