<script setup lang="ts">
import {
  STATIC_PAGE_DESCRIPTIONS,
  STATIC_PAGE_JSONLD_NAMES,
} from '~/config/static-pages-seo'

const description = STATIC_PAGE_DESCRIPTIONS['/shipping-policy']

definePageMeta({
  seo: {
    title: "Shipping Policy",
    description,
    keywords: "Shipping Policy",
  },
  shopLayout: {
    navBarTitle: "Shipping Policy",
  },
})

useStaticPageJsonLd({
  name: STATIC_PAGE_JSONLD_NAMES['/shipping-policy'],
  description,
})
</script>

<template>
  <div class="com-static-box" data-testid="static-page-shipping-policy">
<div class="body-div">
        <div class="page-header">
          <h1>Shipping &amp; Delivery Policy</h1>
          <p>MedWish.com -- Your One-Stop Platform for Medical Devices</p>
        </div>

        <div class="container">

          <div class="intro">
            MedWish is committed to delivering medical equipment and consumables to hospitals, clinics, and healthcare distributors worldwide — with reliable logistics, compliant packaging, and transparent communication at every step.
          </div>

          <!-- 1 -->
          <section class="policy">
            <h2><span class="section-num">1</span>Shipping Coverage</h2>
            <p>We ship to most international markets, with established freight routes covering:</p>
            <ul>
              <li><strong>Africa</strong> — major ports and inland destinations via partner carriers</li>
              <li><strong>Middle East</strong> — including the UAE and Saudi Arabia</li>
              <li><strong>Southeast Asia</strong></li>
              <li><strong>Latin America</strong> — including a dedicated service lane for Mexico</li>
            </ul>
            <div class="note-box">
              Remote or restricted destinations may require additional handling time or may not be serviceable. Please confirm deliverability with your MedWish account manager before placing an order.
            </div>
          </section>

          <!-- 2 -->
          <section class="policy">
            <h2><span class="section-num">2</span>Order Processing Time</h2>
            <ul>
              <li><strong>In-stock items:</strong> dispatched within <strong>3–7 business days</strong> after order confirmation and payment clearance.</li>
              <li><strong>Configured / made-to-order equipment</strong> (e.g., hospital turnkey packages, customized setups): lead time is confirmed in your sales contract.</li>
              <li>Orders are processed Monday–Friday (GMT+8), excluding public holidays in China.</li>
            </ul>
          </section>

          <!-- 3 -->
          <section class="policy">
            <h2><span class="section-num">3</span>Shipping Methods &amp; Estimated Transit Times</h2>
            <div class="table-wrap">
              <table>
                <tr>
                  <th>Method</th>
                  <th>Typical Use</th>
                  <th>Estimated Transit Time</th>
                </tr>
                <tr>
                  <td>Sea freight (FCL/LCL)</td>
                  <td>Large equipment, bulk orders, full-container hospital solutions</td>
                  <td>25–45 days, varies by destination port</td>
                </tr>
                <tr>
                  <td>Air freight</td>
                  <td>Urgent or medium-weight equipment</td>
                  <td>7–15 days</td>
                </tr>
                <tr>
                  <td>International express (DHL / UPS / FedEx)</td>
                  <td>Small parcels, spare parts, samples, consumables</td>
                  <td>3–8 business days</td>
                </tr>
              </table>
            </div>
            <div class="note-box">
              Transit times are estimates from departure and exclude customs clearance at destination. Delays caused by customs inspections, port congestion, or force majeure are beyond MedWish's control; we will keep you informed throughout.
            </div>
          </section>

          <!-- 4 -->
          <section class="policy">
            <h2><span class="section-num">4</span>Shipping Costs &amp; Trade Terms</h2>
            <ul>
              <li>Shipping costs are quoted per order based on weight/volume, destination, and selected method.</li>
              <li>We support common Incoterms including <strong>EXW, FOB, CIF and DDP</strong> (Delivered Duty Paid — we handle freight, import duties and taxes for a door-to-door experience). The applicable term is stated in your sales contract.</li>
              <li><strong>Customs duties, import taxes and clearance fees:</strong> under DDP terms these are covered by MedWish; under other terms they are the buyer's responsibility. Medical device import regulations vary by country — we recommend confirming local registration/import requirements before ordering.</li>
            </ul>
          </section>

          <!-- 5 -->
          <section class="policy">
            <h2><span class="section-num">5</span>Packaging &amp; Compliance</h2>
            <ul>
              <li>Equipment is packed to export standards (reinforced cartons, wooden crates for heavy machinery, shock and moisture protection as required).</li>
              <li>Cold-chain and sterile items are packed in compliance with applicable medical transport requirements.</li>
              <li>Documentation provided with each shipment: commercial invoice, packing list, certificate of origin, and CE documentation where applicable.</li>
            </ul>
          </section>

          <!-- 6 -->
          <section class="policy">
            <h2><span class="section-num">6</span>Order Tracking</h2>
            <p>A tracking number or bill of lading is provided once your order ships. For sea and air freight, your account manager will share milestone updates (departure, arrival, clearance) until delivery.</p>
          </section>

          <!-- 7 -->
          <section class="policy">
            <h2><span class="section-num">7</span>Receiving &amp; Inspection</h2>
            <ul>
              <li>Please inspect goods <strong>upon delivery</strong> and note any visible damage on the carrier's delivery receipt before signing.</li>
              <li>Any damage, shortage, or discrepancy must be reported to MedWish within <strong>7 days</strong> of receipt, with photos and the delivery receipt, so we can file a carrier claim and arrange remedy.</li>
              <li>Title and risk of loss transfer per the agreed Incoterm.</li>
            </ul>
          </section>

          <!-- 8 -->
          <section class="policy">
            <h2><span class="section-num">8</span>Returns &amp; Restrictions</h2>
            <p>Due to the regulated nature of medical devices:</p>
            <ul>
              <li>Returns are accepted only for <strong>damaged, defective, or incorrectly shipped items</strong> reported within the 7-day window above, subject to MedWish's approval.</li>
              <li>Used items, sterile products with opened packaging, and custom-configured equipment are <strong>non-returnable</strong>.</li>
              <li>Cross-border returns may be restricted by local medical device regulations; contact us before shipping anything back.</li>
            </ul>
          </section>

          <!-- 9 -->
          <section class="policy">
            <h2><span class="section-num">9</span>Contact Us</h2>
            <p>For shipping questions, freight quotes, or delivery issues:</p>
            <div class="contact-box">
              <p><strong>Email:</strong> <a href="mailto:info@medwish.com">info@medwish.com</a></p>
              <p style="margin-top:6px;"><strong>Website:</strong> <a href="https://www.medwish.com/index" target="_blank">medwish.com</a></p>
              <p style="margin-top:6px; color:#666;">Your dedicated MedWish account manager is also available for order-specific inquiries.</p>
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

<style scoped>
.body-div {
  color: #333;
  background: #f7f9fb;
  line-height: 1.7;
  font-size: 16px;
}
/* Header */
.page-header {
  background: linear-gradient(135deg, #008016 0%, #005e10 100%);
  color: #fff;
  padding: 56px 24px 44px;
  text-align: center;
}
.page-header h1 { font-size: 32px; font-weight: 700; letter-spacing: 0.5px; }
.page-header p { margin-top: 10px; font-size: 15px; opacity: 0.9; }
.container { max-width: 860px; margin: 0 auto; padding: 0 24px; }
/* Intro banner */
.intro {
  background: #e6f4e8;
  border-left: 4px solid #00a61e;
  border-radius: 0 8px 8px 0;
  padding: 20px 24px;
  margin: -28px auto 40px;
  font-size: 15px;
  color: #1f4e26;
}
/* Sections */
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
/* Table */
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
/* Highlight boxes */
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
/* Footer */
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
