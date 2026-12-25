<script setup lang="ts">
import aboutHero from '~/assets/images/static/about.jpg'
import aboutWrap from '~/assets/images/static/aboutWrap.png'
import valueCustomer from '~/assets/images/static/aboutjpg1.png'
import valueHonest from '~/assets/images/static/aboutjpg2.jpg'
import valueInnovative from '~/assets/images/static/aboutjpg3.jpg'
import valueMission from '~/assets/images/static/aboutjpg4.jpg'
import {
  STATIC_PAGE_DESCRIPTIONS,
  STATIC_PAGE_JSONLD_NAMES,
  STATIC_PAGE_JSONLD_TYPES,
} from '~/config/static-pages-seo'

defineOptions({ name: 'AboutMedwishPage' })

const description = STATIC_PAGE_DESCRIPTIONS['/about-medwish']
const { openExternal } = useShopNavigation()
const { sampleBookLink, loadSampleBookLink } = useSampleBookLink()

definePageMeta({
  seo: {
    title: 'About Medwish.com',
    description,
    keywords: 'About Medwish.com',
  },
  shopLayout: {
    navBarTitle: 'About MedWish.com',
  },
})

useStaticPageJsonLd({
  pageType: STATIC_PAGE_JSONLD_TYPES['/about-medwish'],
  name: STATIC_PAGE_JSONLD_NAMES['/about-medwish'],
  description,
})

const valueCards = [
  {
    title: ['Customer Focus,', 'People Oriented'],
    text: 'We identify and align with customers, partnering with clients to make medical care easier. Customer-centricity drives every process to deliver exceptional experiences. Through open, inclusive engagement with clients, colleagues, and partners, we advance shared goals with mutual respect.',
    image: valueCustomer,
  },
  {
    title: ['Being Honest', 'and Trust'],
    text: 'Internally, we encourage open collaboration and shared ideas ,and maintain candid yet respectful dialogue. Foster cross-departmental trust and goal-driven collaboration. Externally, We engage peers with respect, serve customers with integrity, and champion win-win partnerships to build a positive medical ecosystem.',
    image: valueHonest,
  },
  {
    title: ['Being Innovative', 'and Agile'],
    text: 'Drive innovation in technology, organization, and business models to sustain competitive excellence in dynamic markets. Embrace uncertainty with optimism, transforming change into opportunity. Explore possibilities, learn continuously, and pursue optimal solutions across broader horizons.',
    image: valueInnovative,
  },
  {
    title: ['Mission committed', '& accountable'],
    text: 'Committed to delivering and taking responsibility: proactive, positive, aligns goals, works with the end in mind, iterates continuously, treats 100% completion as duty—every issue gets a response and every task resolved. Pragmatic and accountable: results-oriented, faces problems, breaks through obstacles, reliably completes work with quality and timeliness.',
    image: valueMission,
  },
]

function onTitleClick() {
  if (sampleBookLink.value) {
    openExternal(sampleBookLink.value)
  }
}

onMounted(() => {
  void loadSampleBookLink()
})
</script>

<template>
  <div class="com-static-box about-contact-static" data-testid="static-page-about-medwish">
    <div class="pages-about-content">
      <div class="top-image-cont">
        <img :src="aboutHero" alt="medical equipment supplier" title="medical equipment supplier" />
      </div>
      <div class="pages-about-cont">
        <div class="top-card-cont" :style="{ '--about-wrap-url': `url(${aboutWrap})` }">
          <div class="top-card-box" data-testid="about-vision">
            <div class="icon">
              <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="9" cy="12" r="5.5" fill="none" stroke="currentColor" stroke-width="1.8"/><circle cx="15" cy="12" r="5.5" fill="none" stroke="currentColor" stroke-width="1.8"/></svg>
            </div>
            <h3>Our Vision</h3>
            <p>Be a health ambassador</p>
          </div>
          <div class="top-card-box" data-testid="about-mission">
            <div class="icon">
              <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8.5" r="5.5" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M8.5 13.2 7 22l5-2.4L17 22l-1.5-8.8" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg>
            </div>
            <h3>Our Mission</h3>
            <p>Make Medical Care Easier</p>
          </div>
        </div>

        <div class="center-cont">
          <h3 data-testid="about-sample-book-trigger" style="cursor: pointer;" @click="onTitleClick">About MedWish.com</h3>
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
          <div class="center-stats">
            <div class="center-box">
              <div class="icon">
                <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9.5" fill="none" stroke="currentColor" stroke-width="1.8"/><ellipse cx="12" cy="12" rx="4" ry="9.5" fill="none" stroke="currentColor" stroke-width="1.4"/><path d="M2.5 12h19M4 7.5h16M4 16.5h16" fill="none" stroke="currentColor" stroke-width="1.4"/></svg>
              </div>
              <h3>150+</h3>
              <p>Countries</p>
            </div>
            <div class="center-box">
              <div class="icon">
                <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="7" width="17" height="14" rx="1.5" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M12 10.5v7M8.5 14h7" stroke="currentColor" stroke-width="1.8"/><path d="M8.5 7V3.5h7V7" fill="none" stroke="currentColor" stroke-width="1.8"/></svg>
              </div>
              <h3>4,500+</h3>
              <p>Hospitals</p>
            </div>
            <div class="center-box">
              <div class="icon">
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 8.2 12 3l9 5.2v8L12 21l-9-4.8v-8Z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><path d="m3 8.2 9 5 9-5M12 13.2V21" fill="none" stroke="currentColor" stroke-width="1.5"/></svg>
              </div>
              <h3>10k+</h3>
              <p>Manufacturer Brand</p>
            </div>
          </div>
        </div>

        <div class="bottom-cont">
          <h3>Our Values and Behaviors</h3>
          <div class="values-grid">
            <div v-for="(pair, pairIndex) in [valueCards.slice(0, 2), valueCards.slice(2, 4)]" :key="pairIndex" class="com-column-box">
              <div v-for="card in pair" :key="card.title[0]" class="bottom-box">
                <div class="top-box-cont">
                  <h3>{{ card.title[0] }} <br />{{ card.title[1] }}</h3>
                  <p>{{ card.text }}</p>
                </div>
                <div class="bom-box-cont">
                  <img :src="card.image" alt="" />
                </div>
                <div class="bom-box-cont-fixed">
                  <img :src="card.image" alt="" />
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.pages-about-content {
  background: rgba(250, 250, 250, 0.5);
  padding-bottom: 80px;
}
.top-image-cont {
  width: 100%;
}
.top-image-cont img {
  width: 100%;
  height: auto;
  display: block;
}
.pages-about-cont {
  width: 1200px;
  margin: 0 auto;
}
.top-card-cont {
  text-align: center;
  margin-top: -95px;
}
.top-card-box {
  display: inline-block;
  vertical-align: top;
  margin: 0 15px 20px;
  width: 391px;
  height: 190px;
  overflow: hidden;
  background: #ffffff;
  box-shadow: 0px 13px 19px 0px rgba(0, 0, 0, 0.1);
  box-sizing: border-box;
  padding: 35px 40px;
  text-align: left;
}
.top-card-box .icon {
  width: 100%;
  text-align: left;
}
.icon svg {
  width: 48px;
  height: 48px;
  display: inline-block;
  color: var(--theme-green);
  transition: all ease-out 0.3s;
}
.top-card-box h3 {
  margin: 10px 0 0;
  font-weight: 900;
  font-size: 24px;
  color: #252b42;
  line-height: 1.34;
  text-align: left;
  text-transform: capitalize;
}
.top-card-box p {
  margin: 10px 0 0;
  font-weight: 500;
  font-size: 20px;
  color: #737373;
  line-height: 1.1;
  text-align: left;
  text-transform: capitalize;
}
.center-cont {
  padding: 80px 0;
}
.center-cont > h3 {
  margin: 0 0 12px;
  font-weight: 900;
  font-size: 36px;
  color: #252b42;
  line-height: 1.58;
  text-align: center;
}
.center-cont > h5 {
  width: 83%;
  margin: 0 auto 37px;
  font-weight: 500;
  font-size: 14px;
  color: #737373;
  line-height: 1.72;
  text-align: center;
}
.center-stats {
  text-align: center;
}
.center-box {
  display: inline-block;
  vertical-align: top;
  margin: 20px 18px 0;
  box-sizing: border-box;
  padding: 30px 10px;
  width: 331px;
  height: 209px;
  overflow: hidden;
  background: #ffffff;
  box-shadow: 0px 5px 10px rgba(0, 0, 0, 0.05);
}
.center-box .icon {
  width: 100%;
  text-align: center;
}
.center-box h3 {
  margin: 10px 0 0;
  font-weight: 900;
  font-size: 40px;
  color: #252b42;
  line-height: 1.43;
  text-align: center;
}
.center-box p {
  margin: 10px 0 0;
  font-weight: bold;
  font-size: 16px;
  color: #737373;
  line-height: 1.5;
  text-align: center;
}
.bottom-cont {
  padding: 28px 0 52px;
}
.bottom-cont > h3 {
  margin: 0 0 4px;
  font-weight: 900;
  font-size: 36px;
  color: #252b42;
  line-height: 1.58;
  text-align: center;
}
.values-grid {
  text-align: center;
}
.com-column-box {
  display: inline-block;
  vertical-align: top;
}
.bottom-box {
  display: inline-block;
  vertical-align: top;
  margin: 20px 22.5px 0;
  width: 232px;
  height: auto;
  overflow: hidden;
  background: #ffffff;
  box-shadow: 0px 5px 10px rgba(0, 0, 0, 0.05);
  text-align: left;
}
.top-box-cont {
  width: 100%;
  height: 290px;
  overflow: hidden;
  box-sizing: border-box;
  padding: 30px 16px 0;
}
.top-box-cont h3 {
  margin: 0 0 15px;
  font-weight: bold;
  font-size: 16px;
  color: #252b42;
  line-height: 1.5;
  text-align: left;
}
.top-box-cont p {
  margin: 0;
  font-weight: 400;
  font-size: 12px;
  color: #737373;
  line-height: 1.3;
  text-align: left;
}
.bom-box-cont,
.bom-box-cont-fixed {
  background-color: #dbe2d0;
  width: 100%;
  height: 138px;
  overflow: hidden;
}
.bom-box-cont img,
.bom-box-cont-fixed img {
  width: 100%;
  height: auto;
  display: block;
}
.bom-box-cont-fixed {
  display: none;
}

@media (max-width: 1200px) {
  .pages-about-content {
    padding-bottom: 50px;
  }
  .pages-about-cont {
    width: 100%;
  }
}
@media (max-width: 1120px) {
  .bottom-cont {
    padding-left: 22.5px;
    padding-right: 22.5px;
  }
  .com-column-box {
    display: flex;
  }
  .bottom-box {
    flex: 1;
    width: 100%;
    position: relative;
  }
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
@media (max-width: 850px) {
  .top-card-cont {
    margin-top: 60px;
  }
  .top-card-box {
    width: calc(100% - 96px);
  }
  .center-cont > h5 {
    width: 90%;
  }
}
@media (max-width: 750px) {
  .top-image-cont {
    display: none !important;
  }
  .center-box {
    width: calc(100% - 64px);
    margin-left: 15px;
    margin-right: 15px;
  }
  .top-card-cont {
    margin-top: 0;
    padding-top: 2.8rem;
    padding-bottom: 0.3rem;
    background-image: var(--about-wrap-url);
    background-position: top center;
    background-size: 100% auto;
    background-repeat: no-repeat;
  }
  .top-card-box {
    padding: 26px 20px;
    height: auto;
  }
  .top-card-box h3 {
    font-size: 22px;
  }
  .top-card-box p {
    font-size: 16px;
  }
  .center-cont {
    padding: 40px 0;
  }
  .center-cont h3 {
    font-size: 22px;
  }
  .center-cont p {
    font-size: 14px;
  }
  .center-cont > h5 {
    margin-bottom: 10px;
  }
  .bottom-cont {
    padding-top: 10px;
    padding-bottom: 40px;
  }
  .bottom-cont h3 {
    font-size: 22px;
  }
}
@media (max-width: 600px) {
  .bottom-cont {
    padding-left: 0;
    padding-right: 0;
  }
  .com-column-box {
    display: block;
  }
  .bottom-box {
    width: calc(100% - 64px);
    margin-left: 15px;
    margin-right: 15px;
  }
}
</style>
