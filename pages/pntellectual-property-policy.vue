<script setup lang="ts">
import {
  STATIC_PAGE_DESCRIPTIONS,
  STATIC_PAGE_JSONLD_NAMES,
} from '~/config/static-pages-seo'

const description = STATIC_PAGE_DESCRIPTIONS['/pntellectual-property-policy']

definePageMeta({
  seo: {
    title: "Intellectual Property Policy",
    description,
  },
  shopLayout: {
    navBarTitle: "Pntellectual Property Policy",
  },
})

useStaticPageJsonLd({
  name: STATIC_PAGE_JSONLD_NAMES['/pntellectual-property-policy'],
  description,
})
</script>

<template>
  <div class="com-static-box" data-testid="static-page-pntellectual-property-policy">
<div class="body-div">
        <div class="page-header">
          <h1>Intellectual Property Policy</h1>
          <p>MedWish.com -- Your One-Stop Platform for Medical Devices</p>
        </div>

        <div class="container">

          <div class="intro">
            MedWish respects intellectual property rights — ours, our partners', and yours. This policy explains the ownership of content on medwish.com, how our materials may (and may not) be used, and how to report suspected IP infringement.
          </div>

          <!-- 1 -->
          <section class="policy">
            <h2><span class="section-num">1</span>Our Intellectual Property</h2>
            <ul>
              <li>All content on medwish.com — including text, product descriptions, images, videos, graphics, logos, page design, and website code — is owned by MedWish or licensed to us, and is protected by copyright, trademark, and other intellectual property laws.</li>
              <li><strong>MedWish</strong>, the MedWish logo, and related brand elements are trademarks of MedWish. They may not be used in any manner likely to cause confusion, or in any way that disparages MedWish, without our prior written permission.</li>
            </ul>
          </section>

          <!-- 2 -->
          <section class="policy">
            <h2><span class="section-num">2</span>Permitted &amp; Prohibited Use</h2>
            <p><strong>Without prior written consent, you may:</strong></p>
            <ul>
              <li>Browse the website and share links to public pages for legitimate business purposes</li>
            </ul>
            <p><strong>You may not:</strong></p>
            <ul>
              <li>Copy, reproduce, republish, or redistribute product images, descriptions, or other site content on other websites, marketplaces, catalogs, or marketing materials</li>
              <li>Scrape, crawl, or harvest content, product data, or pricing information by automated means</li>
              <li>Remove or alter any copyright, trademark, or proprietary notices</li>
              <li>Use the MedWish name or logo in a way that suggests endorsement, partnership, or affiliation without authorization</li>
            </ul>
            <div class="note-box">
              Distributors and partners: if you need product images, specifications, or brand assets for your sales materials, contact us at <a href="mailto:info@medwish.com" style="color:#7a5b12;font-weight:600;">info@medwish.com</a> — we provide authorized marketing materials to approved partners.
            </div>
          </section>

          <!-- 3 -->
          <section class="policy">
            <h2><span class="section-num">3</span>Third-Party Intellectual Property</h2>
            <ul>
              <li>Brand names, trademarks, and product images of third-party manufacturers displayed on medwish.com remain the property of their respective owners and are used to identify genuine products we supply.</li>
              <li>Reference to any third-party trademark does not imply endorsement by the trademark owner unless expressly stated.</li>
            </ul>
          </section>

          <!-- 4 -->
          <section class="policy">
            <h2><span class="section-num">4</span>Content You Submit to Us</h2>
            <ul>
              <li>If you submit content to MedWish (e.g., product reviews, feedback, images, or customization specifications), you retain ownership of that content.</li>
              <li>By submitting, you grant MedWish a non-exclusive, royalty-free license to use, reproduce, and display that content for operating and improving our services (e.g., displaying your review on the product page). We will not use your confidential business information beyond the purpose for which you provided it.</li>
              <li>You are responsible for ensuring that anything you submit does not infringe the rights of others.</li>
            </ul>
          </section>

          <!-- 5 -->
          <section class="policy">
            <h2><span class="section-num">5</span>Reporting IP Infringement</h2>
            <p>If you believe content on medwish.com infringes your copyright, trademark, or other intellectual property rights, please send a notice to <a href="mailto:info@medwish.com" style="color:#008016;font-weight:600;">info@medwish.com</a> with the subject line <strong>"IP Infringement Notice"</strong>, including:</p>
            <ol>
              <li>Your name, organization, and contact information</li>
              <li>Identification of the intellectual property right you claim is infringed (e.g., registration number, jurisdiction)</li>
              <li>The URL(s) or description of the allegedly infringing content on our website</li>
              <li>A statement that you are the rights owner or are authorized to act on the owner's behalf</li>
              <li>Your physical or electronic signature</li>
            </ol>
            <p>We review complete notices within <strong>5 business days</strong> and may remove or disable access to the reported content while the claim is investigated.</p>
          </section>

          <!-- 6 -->
          <section class="policy">
            <h2><span class="section-num">6</span>Counter-Notification</h2>
            <p>If you believe content was removed by mistake or misidentification, you may submit a counter-notice to <a href="mailto:info@medwish.com" style="color:#008016;font-weight:600;">info@medwish.com</a> explaining the basis of your objection, together with your contact information and supporting evidence. We will review it and, where appropriate, restore the content or work with both parties toward resolution.</p>
          </section>

          <!-- 7 -->
          <section class="policy">
            <h2><span class="section-num">7</span>Enforcement</h2>
            <ul>
              <li>We may suspend or terminate the accounts of users who repeatedly infringe intellectual property rights.</li>
              <li>Unauthorized use of MedWish content or trademarks may result in legal action, including claims for damages and injunctive relief, to the extent permitted by applicable law.</li>
            </ul>
          </section>

          <!-- 8 -->
          <section class="policy">
            <h2><span class="section-num">8</span>Contact Us</h2>
            <p>For IP licensing requests, brand asset authorization, or infringement reports:</p>
            <div class="contact-box">
              <p><strong>Email:</strong> <a href="mailto:info@medwish.com">info@medwish.com</a></p>
              <p style="margin-top:6px;"><strong>Website:</strong> <a href="https://www.medwish.com/index" target="_blank">medwish.com</a></p>
              <p style="margin-top:6px; color:#666;">For faster handling of infringement reports, please use the subject line "IP Infringement Notice".</p>
            </div>
          </section>

        </div>

        <div class="page-footer">
          &copy; MedWish. All rights reserved. | This policy may be updated from time to time; the version displayed on this page prevails.
        </div>
      <!-- </div> -->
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
section.policy ol { padding-left: 22px; margin: 8px 0; }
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
