<script setup lang="ts">
import {
  STATIC_PAGE_DESCRIPTIONS,
  STATIC_PAGE_JSONLD_NAMES,
} from '~/config/static-pages-seo'

defineOptions({ name: 'CertificationsPage' })

const description = STATIC_PAGE_DESCRIPTIONS['/certifications']

definePageMeta({
  seo: {
    title: 'Certifications',
    description,
    keywords: 'Certifications',
  },
  shopLayout: {
    navBarTitle: 'Certifications',
  },
})

useStaticPageJsonLd({
  name: STATIC_PAGE_JSONLD_NAMES['/certifications'],
  description,
})
</script>

<template>
  <div class="com-static-box" data-testid="static-page-certifications">
    <div class="body-div">
      <div class="page-header">
        <h1>Certifications</h1>
        <p>MedWish.com -- Your One-Stop Platform for Medical Devices</p>
      </div>

      <div class="container">

        <div class="intro">
          Medical devices are regulated products — and for good reason. This page explains the certifications behind MedWish products, the documents we provide with each order, and how we support your local registration and import compliance.
        </div>

        <!-- 1 -->
        <section class="policy">
          <h2><span class="section-num">1</span>Our Quality Commitment</h2>
          <ul>
            <li>Products on MedWish are sourced from qualified manufacturers and undergo pre-shipment inspection before dispatch.</li>
            <li>We work with manufacturers whose quality systems and product certifications meet the requirements of the destination market.</li>
            <li>Certificates and test reports are traceable to the specific product and batch supplied.</li>
          </ul>
        </section>

        <!-- 2 -->
        <section class="policy">
          <h2><span class="section-num">2</span>Key Certifications &amp; Standards</h2>
          <p>Depending on the product, MedWish products carry the following certifications and comply with the corresponding standards:</p>
          <div class="cert-grid">
            <div class="cert-card">
              <h3>CE Marking (MDR)</h3>
              <p>Conformity with the European Medical Device Regulation for products destined for the EU market, issued by notified bodies where required.</p>
            </div>
            <div class="cert-card">
              <h3>ISO 13485</h3>
              <p>Quality management system certification for medical device design and manufacturing, held by our partner manufacturers.</p>
            </div>
            <div class="cert-card">
              <h3>ISO 9001</h3>
              <p>General quality management system certification covering manufacturing and service processes.</p>
            </div>
            <div class="cert-card">
              <h3>Country-Specific Registrations</h3>
              <p>Product registrations or listings required by destination markets (e.g., SFDA, ANVISA, COFEPRIS) are supported where applicable.</p>
            </div>
          </div>
          <div class="note-box">
            Certifications vary by product model and manufacturer. The certification status of the exact item you order is stated in your quotation, and the corresponding certificates are available upon request — please confirm certification requirements for your market before ordering.
          </div>
        </section>

        <!-- 3 -->
        <section class="policy">
          <h2><span class="section-num">3</span>Documentation Provided With Orders</h2>
          <p>MedWish provides the following compliance documents with your shipment, as applicable to the product:</p>
          <ul>
            <li>CE certificate and Declaration of Conformity</li>
            <li>Free Sale Certificate (FSC)</li>
            <li>ISO 13485 / ISO 9001 certificates of the manufacturer</li>
            <li>Test reports and technical documentation where required</li>
            <li>Certificate of origin, commercial invoice, and packing list (see Logistics Terms)</li>
            <li>User manuals and labeling in English; other languages available upon request</li>
          </ul>
        </section>

        <!-- 4 -->
        <section class="policy">
          <h2><span class="section-num">4</span>Certificate Verification</h2>
          <ul>
            <li>All certificates provided by MedWish are authentic and issued by the relevant certification bodies; copies are verifiable with the issuing body.</li>
            <li>If your local authority or tender process requires verification, legalized/apostilled copies can be arranged — lead time and fees are confirmed per order.</li>
            <li>To verify a certificate you received from us, email <a href="mailto:info@medwish.com" style="color:#008016;font-weight:600;">info@medwish.com</a> with the certificate number and your order reference.</li>
          </ul>
        </section>

        <!-- 5 -->
        <section class="policy">
          <h2><span class="section-num">5</span>Local Registration Support</h2>
          <ul>
            <li>Medical device registration requirements differ by country. MedWish supports your local registration by providing product dossiers, technical files, and certificates available for the ordered items.</li>
            <li>The buyer remains responsible for holding the import license and completing registration in the destination country, as stated in our Terms of Service.</li>
            <li>For tender projects and hospital turnkey packages, your account manager can coordinate the full documentation package required for submission.</li>
          </ul>
        </section>

        <!-- 6 -->
        <section class="policy">
          <h2><span class="section-num">6</span>Contact Us</h2>
          <p>For certificate copies, verification requests, or registration documentation support:</p>
          <div class="contact-box">
            <p><strong>Email:</strong> <a href="mailto:info@medwish.com">info@medwish.com</a></p>
            <p style="margin-top:6px;"><strong>Website:</strong> <a href="https://www.medwish.com/index" target="_blank">medwish.com</a></p>
            <p style="margin-top:6px; color:#666;">Please include your order number or product model so we can provide the matching documents.</p>
          </div>
        </section>

      </div>

      <div class="page-footer">
        &copy; MedWish. All rights reserved. | This page may be updated from time to time; the version displayed on this page prevails.
      </div>
    </div>
  </div>
</template>

<style scoped>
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
/* Cert cards */
.cert-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 14px;
  margin-top: 12px;
}
.cert-card {
  border: 1px solid #e5e7eb;
  border-radius: 10px;
  padding: 18px 20px;
  background: #fbfdfb;
}
.cert-card h3 {
  color: #008016;
  font-size: 16px;
  margin-bottom: 6px;
}
.cert-card p { font-size: 14px; color: #666; }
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
  .cert-grid { grid-template-columns: 1fr; }
}
</style>
