<script setup lang="ts">
import {
  STATIC_PAGE_DESCRIPTIONS,
  STATIC_PAGE_JSONLD_NAMES,
} from '~/config/static-pages-seo'

const description = STATIC_PAGE_DESCRIPTIONS['/logistics-terms']

definePageMeta({
  seo: {
    title: "Logistics Terms",
    description,
  },
  shopLayout: {
    navBarTitle: "Logistics Terms",
  },
})

useStaticPageJsonLd({
  name: STATIC_PAGE_JSONLD_NAMES['/logistics-terms'],
  description,
})
</script>

<template>
  <div class="com-static-box" data-testid="static-page-logistics-terms">
<div class="body-div">
        <div class="page-header">
          <h1>Logistics Terms</h1>
          <p>MedWish.com -- Your One-Stop Platform for Medical Devices</p>
        </div>

        <div class="container">

          <div class="intro">
            These Logistics Terms define how freight, documentation, insurance, and risk are handled for MedWish shipments. They supplement our Shipping &amp; Delivery Policy and apply to all orders unless otherwise agreed in your sales contract.
          </div>

          <!-- 1 -->
          <section class="policy">
            <h2><span class="section-num">1</span>Incoterms &amp; Responsibility Split</h2>
            <p>MedWish supports the following Incoterms&reg; (ICC 2020). Responsibility for freight, insurance, duties, and risk transfers as follows:</p>
            <div class="table-wrap">
              <table>
                <tr>
                  <th>Term</th>
                  <th>MedWish Covers</th>
                  <th>Buyer Covers</th>
                  <th>Risk Transfers</th>
                </tr>
                <tr>
                  <td><strong>EXW</strong> (Ex Works)</td>
                  <td>Goods packed and available at our facility</td>
                  <td>All freight, insurance, export &amp; import clearance, duties</td>
                  <td>At our facility loading</td>
                </tr>
                <tr>
                  <td><strong>FOB</strong> (Free on Board)</td>
                  <td>Inland transport to port, export clearance, loading on vessel</td>
                  <td>Ocean freight, insurance, import clearance, duties</td>
                  <td>Once goods are on board at origin port</td>
                </tr>
                <tr>
                  <td><strong>CIF</strong> (Cost, Insurance &amp; Freight)</td>
                  <td>FOB scope + ocean freight + minimum insurance to destination port</td>
                  <td>Import clearance, duties, and onward transport</td>
                  <td>Once goods are on board at origin port</td>
                </tr>
                <tr>
                  <td><strong>DDP</strong> (Delivered Duty Paid)</td>
                  <td>Full door-to-door: freight, insurance, export &amp; import clearance, duties &amp; taxes</td>
                  <td>Unloading at the named destination (unless otherwise agreed)</td>
                  <td>At the named destination</td>
                </tr>
              </table>
            </div>
            <div class="note-box">
              The applicable Incoterm is stated in your quotation or sales contract and prevails over this general reference. DDP availability depends on the destination country's import regulations — confirm with your account manager.
            </div>
          </section>

          <!-- 2 -->
          <section class="policy">
            <h2><span class="section-num">2</span>Carrier &amp; Route Selection</h2>
            <ul>
              <li>Unless otherwise agreed, MedWish selects reputable carriers and routes appropriate to the cargo (equipment size, weight, temperature sensitivity, urgency).</li>
              <li>Buyer-nominated carriers or freight forwarders are accepted under EXW/FOB terms; booking and coordination details are handled through your account manager.</li>
              <li>Transit time estimates are provided in good faith and are not guaranteed; see the Shipping &amp; Delivery Policy for typical timeframes.</li>
            </ul>
          </section>

          <!-- 3 -->
          <section class="policy">
            <h2><span class="section-num">3</span>Shipping Documents</h2>
            <p>Each shipment is accompanied by export-standard documentation:</p>
            <ul>
              <li>Commercial invoice and packing list</li>
              <li>Bill of lading (sea), air waybill (air), or express tracking number</li>
              <li>Certificate of origin</li>
              <li>Product compliance documents where applicable (e.g., CE certificate, free sale certificate)</li>
              <li>Additional documents required by the destination country can be arranged upon request and confirmed in the sales contract</li>
            </ul>
          </section>

          <!-- 4 -->
          <section class="policy">
            <h2><span class="section-num">4</span>Cargo Insurance</h2>
            <ul>
              <li>Under <strong>CIF</strong> and <strong>DDP</strong> terms, MedWish arranges cargo insurance as described in the sales contract (CIF default is minimum coverage per Incoterms&reg; 2020; extended coverage available on request).</li>
              <li>Under <strong>EXW</strong> and <strong>FOB</strong> terms, insurance is the buyer's responsibility — we strongly recommend full-value coverage for medical equipment.</li>
              <li>Insurance claims follow the insurer's procedures; MedWish will assist with documentation (damage reports, photos, survey reports) needed for claims.</li>
            </ul>
          </section>

          <!-- 5 -->
          <section class="policy">
            <h2><span class="section-num">5</span>Special Cargo Handling</h2>
            <ul>
              <li><strong>Heavy &amp; oversized equipment:</strong> wooden-crate packing, lifting points marked; crane/forklift requirements communicated before dispatch.</li>
              <li><strong>Temperature-sensitive items:</strong> cold-chain packaging with temperature monitoring where required; transit conditions confirmed per product specification.</li>
              <li><strong>Dangerous goods / items with batteries:</strong> shipped in compliance with IATA/IMDG regulations; availability and surcharges vary by route and are confirmed before booking.</li>
              <li><strong>Installation-requiring equipment:</strong> unloading and positioning at destination are the buyer's responsibility unless installation service is included in the contract.</li>
            </ul>
          </section>

          <!-- 6 -->
          <section class="policy">
            <h2><span class="section-num">6</span>Destination Handling, Demurrage &amp; Storage</h2>
            <ul>
              <li>Buyers are responsible for timely customs clearance and pickup at destination (except under DDP). Please prepare import documents in advance.</li>
              <li>Demurrage, detention, storage, or re-delivery charges arising from delayed clearance or pickup — or from incomplete/incorrect import documents provided by the buyer — are the buyer's responsibility.</li>
              <li>Failure to collect goods within the free storage period may result in the goods being handled per the carrier's or port's procedures, with associated costs borne by the buyer.</li>
            </ul>
          </section>

          <!-- 7 -->
          <section class="policy">
            <h2><span class="section-num">7</span>Force Majeure &amp; Route Disruption</h2>
            <ul>
              <li>MedWish is not liable for delays or non-performance caused by events beyond reasonable control: natural disasters, port congestion or strikes, war, epidemics, government actions, or carrier failures.</li>
              <li>In such cases we will notify you promptly, share available documentation, and work with you on alternatives (re-routing, mode change, or rescheduling); cost changes are agreed in writing before proceeding.</li>
            </ul>
          </section>

          <!-- 8 -->
          <section class="policy">
            <h2><span class="section-num">8</span>Delivery Exceptions &amp; Claims</h2>
            <ul>
              <li>Inspect goods upon delivery and note any damage or shortage on the delivery receipt before signing; report to MedWish within <strong>7 days</strong> with photos (see Return &amp; Refund Policy).</li>
              <li>Concealed damage discovered after unpacking must be reported as soon as found, with packaging retained for carrier/insurer inspection.</li>
              <li>Non-delivery cases (lost shipment) are investigated with the carrier; MedWish keeps you updated until resolution (replacement or refund per the agreed terms).</li>
            </ul>
          </section>

          <!-- 9 -->
          <section class="policy">
            <h2><span class="section-num">9</span>Contact Us</h2>
            <p>For freight quotes, shipping documents, insurance arrangements, or logistics issues:</p>
            <div class="contact-box">
              <p><strong>Email:</strong> <a href="mailto:info@medwish.com">info@medwish.com</a></p>
              <p style="margin-top:6px;"><strong>Website:</strong> <a href="https://www.medwish.com/index" target="_blank">medwish.com</a></p>
              <p style="margin-top:6px; color:#666;">Your dedicated MedWish account manager is also available for shipment-specific inquiries.</p>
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
